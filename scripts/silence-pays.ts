// "Silence pays" on the LIVE BSC testnet: the researcher submits a report, the company never answers,
// and after the response window the researcher claims the Low tier themselves.
//   npm run silence:bsc        (waits for the response window, 5 minutes on the testnet deployment)
// Writes proof/SILENCE.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { network } from 'hardhat';
import { keccak256, toHex } from 'viem';

import { createZama } from './zama.js';

const addresses = JSON.parse(readFileSync('ignition/deployments/chain-97/deployed_addresses.json', 'utf8')) as Record<
  string,
  `0x${string}`
>;
const BOUNTY = addresses['SilentBountyModule#SilentBounty'];
const EXPLORER = 'https://testnet.bscscan.com/tx/';

const conn = await network.create();
const [company, researcher] = await conn.viem.getWalletClients();
const pc = await conn.viem.getPublicClient();
const bounty = await conn.viem.getContractAt('SilentBounty', BOUNTY);
const zama = await createZama(pc);
const rows: string[] = [];

// Use the newest active program of this company that still has money; the demo/attack scripts create them.
const n = Number(await bounty.read.programCount());
let programId = -1n;
for (let i = n - 1; i >= 0; i--) {
  const [owner, , active] = await bounty.read.getProgram([BigInt(i)]);
  if (active && owner.toLowerCase() === company.account.address.toLowerCase()) {
    programId = BigInt(i);
    break;
  }
}
if (programId < 0n) throw new Error('No active program for the company wallet. Run npm run demo:bsc first.');

const window = Number(await bounty.read.responseWindow());
const id = await bounty.read.reportCount();
const h1 = await bounty.write.submitReport([programId, keccak256(toHex(`unanswered ${Date.now()}`))], {
  account: researcher.account,
});
await pc.waitForTransactionReceipt({ hash: h1 });
rows.push(`| Researcher submits a report to program #${programId} | [tx](${EXPLORER}${h1}) |`);
console.log(`Report #${id} submitted. The company does not answer. Waiting ${window} s for the response window…`);

const early = await pc
  .simulateContract({
    address: BOUNTY,
    abi: bounty.abi,
    functionName: 'claimUnanswered',
    args: [id],
    account: researcher.account.address,
  })
  .then(() => 'NOT blocked')
  .catch(() => 'blocked (TooEarly)');
rows.push(`| Claim right away | ${early} |`);

await new Promise((r) => setTimeout(r, (window + 15) * 1000));

const h2 = await bounty.write.claimUnanswered([id], { account: researcher.account });
const rc = await pc.waitForTransactionReceipt({ hash: h2 });
rows.push(
  `| After ${window} s with no answer, researcher claims the Low tier | [tx](${EXPLORER}${h2}) · gas ${rc.gasUsed} |`,
);
const r = await bounty.read.getReport([id]);
const amount = await zama.decrypt(r[5], BOUNTY, researcher);
rows.push(`| Researcher decrypts what was paid | ${Number(amount) / 1e6} cTUSD |`);
console.log(`Claimed: ${Number(amount) / 1e6} cTUSD  ${EXPLORER}${h2}`);

mkdirSync('proof', { recursive: true });
writeFileSync(
  'proof/SILENCE.md',
  `# Silence pays on BSC testnet (${new Date().toISOString()})\n\nSilentBounty: \`${BOUNTY}\` · response window ${window} s\n\n| Step | Result |\n|---|---|\n${rows.join('\n')}\n`,
);
console.log('Saved proof/SILENCE.md');
