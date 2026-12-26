// Runs the full SilentBounty flow on BSC testnet with two wallets and records proof:
// every transaction hash, gas used and time taken goes to proof/testnet-run.json and proof/RUN.md.
//
//   npm run demo:bsc
//
// Wallet 1 (COMPANY_PRIVATE_KEY) = the company. Wallet 2 (RESEARCHER_PRIVATE_KEY) = the researcher.
// Both need a little test BNB for gas. Contracts must be deployed first: npm run deploy:bsc
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { network } from 'hardhat';
import { keccak256, toHex, zeroHash, type Hash } from 'viem';

const EXPLORER = 'https://testnet.bscscan.com/tx/';
const USD = (n: number) => BigInt(n) * 1_000_000n;
const TIERS = [USD(100), USD(500), USD(2_000), USD(10_000)]; // low, medium, high, critical
const DEPOSIT = USD(10_000);
const SEVERITY_HIGH = 2;

const addresses = JSON.parse(readFileSync('ignition/deployments/chain-97/deployed_addresses.json', 'utf8')) as Record<
  string,
  `0x${string}`
>;
const TOKEN = addresses['SilentBountyModule#ConfidentialTestUSD'];
const BOUNTY = addresses['SilentBountyModule#SilentBounty'];

const conn = await network.create();
const { viem, fhevm } = conn;
const [company, researcher] = await viem.getWalletClients();
const pc = await viem.getPublicClient();
const token = await viem.getContractAt('ConfidentialTestUSD', TOKEN);
const bounty = await viem.getContractAt('SilentBounty', BOUNTY);

type Step = {
  step: string;
  who: string;
  tx?: Hash;
  link?: string;
  gasUsed?: string;
  ms: number;
  ok: boolean;
  note?: string;
};
const steps: Step[] = [];

async function run(step: string, who: string, send: () => Promise<Hash>, note?: string) {
  const t0 = Date.now();
  try {
    const tx = await send();
    const r = await pc.waitForTransactionReceipt({ hash: tx });
    const s: Step = {
      step,
      who,
      tx,
      link: EXPLORER + tx,
      gasUsed: r.gasUsed.toString(),
      ms: Date.now() - t0,
      ok: r.status === 'success',
      note,
    };
    steps.push(s);
    console.log(`${s.ok ? 'OK ' : 'FAIL'} ${step}  (${s.ms} ms, gas ${s.gasUsed})\n     ${s.link}`);
    if (!s.ok) throw new Error(`${step} reverted`);
  } catch (e) {
    if (!steps.find((s) => s.step === step)) steps.push({ step, who, ms: Date.now() - t0, ok: false, note: String(e) });
    save();
    throw e;
  }
}

async function measure<T>(step: string, who: string, fn: () => Promise<T>, show: (v: T) => string) {
  const t0 = Date.now();
  const v = await fn();
  const s: Step = { step, who, ms: Date.now() - t0, ok: true, note: show(v) };
  steps.push(s);
  console.log(`OK  ${step}  (${s.ms} ms) -> ${s.note}`);
  return v;
}

function save() {
  mkdirSync('proof', { recursive: true });
  const data = {
    network: 'BSC testnet (97)',
    ranAt: new Date().toISOString(),
    token: TOKEN,
    bounty: BOUNTY,
    company: company.account.address,
    researcher: researcher.account.address,
    steps,
  };
  writeFileSync('proof/testnet-run.json', JSON.stringify(data, null, 2));
  const rows = steps
    .map(
      (s) =>
        `| ${s.step} | ${s.who} | ${s.ok ? 'yes' : 'NO'} | ${s.ms} | ${s.gasUsed ?? '-'} | ${s.link ? `[tx](${s.link})` : (s.note ?? '-')} |`,
    )
    .join('\n');
  writeFileSync(
    'proof/RUN.md',
    `# Testnet run (${data.ranAt})\n\nToken: \`${TOKEN}\`  \nSilentBounty: \`${BOUNTY}\`\n\n| Step | Who | OK | Time (ms) | Gas | Proof |\n|---|---|---|---|---|---|\n${rows}\n`,
  );
}

const decrypt64 = (handle: `0x${string}`, contract: `0x${string}`, who: typeof company) =>
  handle === zeroHash
    ? Promise.resolve(0n)
    : fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: contract, userAddress: who.account.address });

console.log(`Company    ${company.account.address}\nResearcher ${researcher.account.address}\nBounty     ${BOUNTY}\n`);

// 1. Company gets test money (skipped if still in the 1-hour cooldown).
const last = await token.read.lastFaucetAt([company.account.address]);
if (last === 0n || BigInt(Math.floor(Date.now() / 1000)) > last + 3600n) {
  await run('1. Company takes 10,000 cTUSD from the faucet', 'company', () =>
    token.write.faucet({ account: company.account }),
  );
}

// 2. Company lets the bounty contract pull its deposit (operator for 1 day).
const until = Math.floor(Date.now() / 1000) + 86_400;
await run('2. Company approves SilentBounty as operator', 'company', () =>
  token.write.setOperator([BOUNTY, until], { account: company.account }),
);

// 3. Company creates a program: 4 encrypted reward tiers + encrypted 10,000 deposit, one proof.
const enc = (await measure(
  '3a. Encrypt reward table + deposit in the client',
  'company',
  () =>
    fhevm.client.encryptValues({
      values: [...TIERS, DEPOSIT].map((value) => ({ type: 'euint64', value })),
      contractAddress: BOUNTY,
      userAddress: company.account.address,
    } as any),
  (v: any) => `${v.encryptedValues.length} ciphertext handles`,
)) as any;
const programId = await bounty.read.programCount();
await run('3b. Company creates program and locks the deposit', 'company', () =>
  bounty.write.createProgram(
    [`Demo Wallet ${new Date().toISOString().slice(0, 16)}`, ...enc.encryptedValues, enc.inputProof] as any,
    { account: company.account },
  ),
);
const [pool0] = await bounty.read.getProgramSecrets([programId]);
await measure(
  '3c. Company decrypts its pool',
  'company',
  () => decrypt64(pool0, BOUNTY, company),
  (v) => `${Number(v) / 1e6} cTUSD`,
);

// 4. Researcher submits a report by hash.
const reportId = await bounty.read.reportCount();
await run('4. Researcher submits report hash', 'researcher', () =>
  bounty.write.submitReport([programId, keccak256(toHex(`demo report ${Date.now()}`))], {
    account: researcher.account,
  }),
);

// 5. Company accepts with ENCRYPTED severity = HIGH.
const sev = await fhevm.helpers.encryptUint8({
  value: SEVERITY_HIGH,
  contractAddress: BOUNTY,
  userAddress: company.account.address,
});
await run('5. Company accepts report, severity encrypted (HIGH)', 'company', () =>
  bounty.write.acceptReport([reportId, sev.externalEuint8, sev.inputProof], { account: company.account }),
);

// 6. Researcher privately reads the reward, then confirms and claims.
const rep = await bounty.read.getReport([reportId]);
await measure(
  '6a. Researcher decrypts offered reward',
  'researcher',
  () => decrypt64(rep[5], BOUNTY, researcher),
  (v) => `${Number(v) / 1e6} cTUSD`,
);
await run('6b. Researcher confirms and claims', 'researcher', () =>
  bounty.write.claim([reportId], { account: researcher.account }),
);

// 7. Balances after.
const rb = await token.read.confidentialBalanceOf([researcher.account.address]);
await measure(
  '7. Researcher decrypts wallet balance',
  'researcher',
  () => decrypt64(rb, TOKEN, researcher),
  (v) => `${Number(v) / 1e6} cTUSD`,
);
const [pool1] = await bounty.read.getProgramSecrets([programId]);
await measure(
  '8. Company decrypts remaining pool',
  'company',
  () => decrypt64(pool1, BOUNTY, company),
  (v) => `${Number(v) / 1e6} cTUSD`,
);

save();
console.log('\nSaved proof/testnet-run.json and proof/RUN.md');
