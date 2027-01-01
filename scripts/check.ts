// Quick health check before deploying: balances, gas price, and a dry-run of a deploy.
//   npm run check:bsc
import { network } from 'hardhat';
import { formatEther, formatGwei } from 'viem';

const conn = await network.create();
const [company, researcher] = await conn.viem.getWalletClients();
const pc = await conn.viem.getPublicClient();

console.log('Chain id     ', await pc.getChainId());
for (const [label, w] of [
  ['Company   ', company],
  ['Researcher', researcher],
] as const) {
  const addr = w.account.address;
  console.log(
    label,
    addr,
    formatEther(await pc.getBalance({ address: addr })),
    'tBNB, nonce',
    await pc.getTransactionCount({ address: addr }),
  );
}
console.log('Node gas price', formatGwei(await pc.getGasPrice()), 'gwei');
try {
  console.log('Node tip      ', formatGwei(await pc.estimateMaxPriorityFeePerGas()), 'gwei');
} catch (e) {
  console.log('Node tip       (not supported)', String(e).slice(0, 120));
}
try {
  const gas = await pc.estimateGas({
    account: company.account,
    data: '0x6080604052348015600e575f5ffd5b50603e80601a5f395ff3fe60806040525f5ffdfea2646970667358221220',
  });
  console.log('Dry run OK, gas', gas);
} catch (e: any) {
  console.log('Dry run FAILED:', e.shortMessage ?? e.message);
}
