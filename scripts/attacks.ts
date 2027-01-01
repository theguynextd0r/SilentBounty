// Tries unauthorised actions against the LIVE BSC testnet contracts and records that each one is blocked.
//   npm run attacks:bsc
// Contract calls are simulated (eth_call), so blocked attempts cost no gas. Decryption attempts go to
// Zama's relayer, which must refuse them. A fresh random wallet plays the outsider ("stranger").
// Writes proof/ATTACKS.md and proof/attacks.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { network } from 'hardhat';
import { keccak256, toHex, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { createZama } from './zama.js';

const addresses = JSON.parse(readFileSync('ignition/deployments/chain-97/deployed_addresses.json', 'utf8')) as Record<
  string,
  `0x${string}`
>;
const TOKEN = addresses['SilentBountyModule#ConfidentialTestUSD'];
const BOUNTY = addresses['SilentBountyModule#SilentBounty'];
const EXPLORER = 'https://testnet.bscscan.com/tx/';

const conn = await network.create();
const { viem } = conn;
const [company, researcher] = await viem.getWalletClients();
const pc = await viem.getPublicClient();
const bounty = await viem.getContractAt('SilentBounty', BOUNTY);
const token = await viem.getContractAt('ConfidentialTestUSD', TOKEN);
const zama = await createZama(pc);

const strangerAccount = privateKeyToAccount(generatePrivateKey());
// The SDK passes the signer address as plain text, which makes viem ask the RPC node to sign. A fresh local
// wallet has no node behind it, so sign the decryption permit locally: the request then reaches Zama,
// and Zama itself has to refuse it.
const stranger = {
  account: strangerAccount,
  signTypedData: (p: any) =>
    strangerAccount.signTypedData({ domain: p.domain, types: p.types, primaryType: p.primaryType, message: p.message }),
};

type Row = { attack: string; who: string; expected: string; blocked: boolean; detail: string };
const rows: Row[] = [];
const setup: { step: string; tx: string }[] = [];

async function tx(step: string, send: () => Promise<Hex>) {
  const hash = await send();
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error(`${step} reverted`);
  setup.push({ step, tx: hash });
  console.log(`setup  ${step}\n       ${EXPLORER}${hash}`);
}

/** Simulate a contract call; it must revert with `expected`. */
async function mustRevert(
  attack: string,
  who: string,
  expected: string,
  account: `0x${string}`,
  functionName: string,
  args: readonly unknown[],
) {
  try {
    await pc.simulateContract({ address: BOUNTY, abi: bounty.abi as any, functionName, args, account } as any);
    rows.push({ attack, who, expected, blocked: false, detail: 'call would SUCCEED' });
  } catch (e: any) {
    const name: string = e?.cause?.data?.errorName ?? e?.cause?.reason ?? e?.shortMessage ?? String(e);
    // Count it as blocked only when the contract refused for the expected reason.
    const ok = name.includes(expected);
    rows.push({
      attack,
      who,
      expected,
      blocked: ok,
      detail: ok ? name.slice(0, 80) : `INCONCLUSIVE: ${name.slice(0, 70)}`,
    });
  }
  const r = rows[rows.length - 1];
  console.log(`${r.blocked ? 'BLOCKED' : 'NOT BLOCKED'}  ${attack}  -> ${r.detail}`);
}

/** Try to decrypt a handle as someone without ACL access; the relayer/KMS must refuse. */
async function mustNotDecrypt(attack: string, who: string, handle: Hex, contract: `0x${string}`, signer: any) {
  try {
    const v = await zama.decrypt(handle, contract, signer);
    rows.push({ attack, who, expected: 'decryption refused', blocked: false, detail: `decrypted ${v}` });
  } catch (e: any) {
    const text = String(e?.shortMessage ?? e?.message ?? e);
    // Count it as blocked only when Zama itself refused (ACL), not when something else failed first.
    const ok = /not authorized|not allowed|unauthori[sz]ed|acl/i.test(text);
    rows.push({
      attack,
      who,
      expected: 'decryption refused',
      blocked: ok,
      detail: ok ? text.slice(0, 80) : `INCONCLUSIVE: ${text.slice(0, 70)}`,
    });
  }
  const r = rows[rows.length - 1];
  console.log(`${r.blocked ? 'BLOCKED' : 'NOT BLOCKED'}  ${attack}  -> ${r.detail}`);
}

console.log(`Bounty ${BOUNTY}\nStranger (fresh random wallet) ${strangerAccount.address}\n`);

// ---- Setup: a fresh program with one open report and one accepted report ------------------------
const last = await token.read.lastFaucetAt([company.account.address]);
if (last === 0n || BigInt(Math.floor(Date.now() / 1000)) > last + 3600n) {
  await tx('Company takes test cUSD from the faucet', () => token.write.faucet({ account: company.account }));
}
await tx('Company approves SilentBounty as operator', () =>
  token.write.setOperator([BOUNTY, Math.floor(Date.now() / 1000) + 86_400], { account: company.account }),
);
const USD = (n: number) => BigInt(n) * 1_000_000n;
const enc = await zama.encrypt(
  [USD(100), USD(500), USD(2_000), USD(10_000), USD(5_000)].map((value) => ({ type: 'euint64' as const, value })),
  BOUNTY,
  company.account.address,
);
const programId = await bounty.read.programCount();
await tx('Company creates a program (5,000 locked)', () =>
  bounty.write.createProgram(['Attack test', ...enc.handles, enc.inputProof] as any, { account: company.account }),
);
const openHash = keccak256(toHex(`open report ${Date.now()}`));
const openId = await bounty.read.reportCount();
await tx('Researcher submits report A (left open)', () =>
  bounty.write.submitReport([programId, openHash], { account: researcher.account }),
);
const paidId = await bounty.read.reportCount();
await tx('Researcher submits report B', () =>
  bounty.write.submitReport([programId, keccak256(toHex(`paid report ${Date.now()}`))], {
    account: researcher.account,
  }),
);
const sev = await zama.encrypt([{ type: 'euint8', value: 1 }], BOUNTY, company.account.address);
await tx('Company accepts report B (encrypted severity)', () =>
  bounty.write.acceptReport([paidId, sev.handles[0], sev.inputProof], { account: company.account }),
);
await tx('Researcher claims report B', () => bounty.write.claim([paidId], { account: researcher.account }));

// ---- Attacks ------------------------------------------------------------------------------------
const C = company.account.address;
const R = researcher.account.address;
const S = strangerAccount.address;
const enc2 = await zama.encrypt([{ type: 'euint8', value: 3 }], BOUNTY, S);

await mustRevert('Stranger accepts a report as CRITICAL', 'stranger', 'NotCompany', S, 'acceptReport', [
  openId,
  enc2.handles[0],
  enc2.inputProof,
]);
await mustRevert('Researcher rejects a report', 'researcher', 'NotCompany', R, 'rejectReport', [
  openId,
  keccak256(toHex('x')),
]);
await mustRevert("Company claims the researcher's reward", 'company', 'NotResearcher', C, 'claim', [paidId]);
await mustRevert('Stranger claims a reward', 'stranger', 'NotResearcher', S, 'claim', [paidId]);
await mustRevert('Researcher claims the same reward twice', 'researcher', 'BadStatus', R, 'claim', [paidId]);
await mustRevert('Researcher claims before the company accepts', 'researcher', 'BadStatus', R, 'claim', [openId]);
await mustRevert(
  'Researcher uses "silence pays" before the window ends',
  'researcher',
  'TooEarly',
  R,
  'claimUnanswered',
  [openId],
);
await mustRevert('Company withdraws the pool without closing', 'company', 'NotClosing', C, 'withdraw', [programId]);
await mustRevert('Researcher submits the same report twice', 'researcher', 'DuplicateReport', R, 'submitReport', [
  programId,
  openHash,
]);
await mustRevert('Stranger shares the reward with itself', 'stranger', 'NotResearcher', S, 'shareReward', [paidId, S]);

const [pool] = await bounty.read.getProgramSecrets([programId]);
const report = await bounty.read.getReport([paidId]);
const reward = report[5];
await mustNotDecrypt('Stranger decrypts the paid reward', 'stranger', reward, BOUNTY, stranger);
await mustNotDecrypt("Researcher decrypts the company's pool", 'researcher', pool, BOUNTY, researcher);
const balHandle = await token.read.confidentialBalanceOf([R]);
await mustNotDecrypt("Company decrypts the researcher's wallet balance", 'company', balHandle, TOKEN, company);

const blocked = rows.filter((r) => r.blocked).length;
console.log(`\n${blocked}/${rows.length} unauthorised attempts blocked`);

mkdirSync('proof', { recursive: true });
writeFileSync(
  'proof/attacks.json',
  JSON.stringify({ ranAt: new Date().toISOString(), bounty: BOUNTY, token: TOKEN, stranger: S, setup, rows }, null, 2),
);
writeFileSync(
  'proof/ATTACKS.md',
  `# Unauthorised attempts on BSC testnet (${new Date().toISOString()})\n\n` +
    `**${blocked}/${rows.length} blocked.** Contract calls were simulated against the live contract (no gas spent); ` +
    `decryption attempts went to Zama's relayer. The stranger is a fresh random wallet.\n\n` +
    `SilentBounty: \`${BOUNTY}\`\n\n` +
    `| Attempt | By | Expected | Blocked | Detail |\n|---|---|---|---|---|\n` +
    rows
      .map(
        (r) =>
          `| ${r.attack} | ${r.who} | ${r.expected} | ${r.blocked ? 'yes' : '**NO**'} | ${r.detail.replace(/\|/g, '/')} |`,
      )
      .join('\n') +
    `\n\n## Setup transactions\n\n| Step | Proof |\n|---|---|\n` +
    setup.map((s) => `| ${s.step} | [tx](${EXPLORER}${s.tx}) |`).join('\n') +
    '\n',
);
console.log('Saved proof/ATTACKS.md');
