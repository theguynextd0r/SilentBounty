// Sends 0.02 test BNB from the company wallet to the researcher wallet, so only one
// wallet needs a faucet. Run:  npm run fund:researcher
import { network } from 'hardhat';
import { formatEther, parseEther } from 'viem';

const conn = await network.create();
const [company, researcher] = await conn.viem.getWalletClients();
const pc = await conn.viem.getPublicClient();

const show = async (label: string, addr: `0x${string}`) => {
  console.log(`${label} ${addr}  ${formatEther(await pc.getBalance({ address: addr }))} tBNB`);
};

await show('Company   ', company.account.address);
await show('Researcher', researcher.account.address);

const hash = await company.sendTransaction({ to: researcher.account.address, value: parseEther('0.02') });
await pc.waitForTransactionReceipt({ hash });
console.log(`Sent 0.02 tBNB: https://testnet.bscscan.com/tx/${hash}`);
await show('Researcher', researcher.account.address);
