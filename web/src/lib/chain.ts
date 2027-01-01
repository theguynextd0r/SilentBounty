import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  http,
  type Address,
  type Hash,
  type PublicClient,
  type WalletClient,
} from 'viem';

import { bountyAbi, tokenAbi } from './abi';
import { BOUNTY, CHAIN_ID, EXPLORER, RPC_URL, TOKEN } from './config';

export const bscTestnet = defineChain({
  id: CHAIN_ID,
  name: 'BNB Smart Chain Testnet',
  nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: 'BscScan', url: EXPLORER } },
  testnet: true,
});

export const publicClient: PublicClient = createPublicClient({ chain: bscTestnet, transport: http(RPC_URL) });

declare global {
  interface Window {
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown>; on?: (e: string, cb: (x: unknown) => void) => void };
  }
}

export type Wallet = { address: Address; client: WalletClient };

export async function connectWallet(): Promise<Wallet> {
  const eth = window.ethereum;
  if (!eth) throw new Error('No browser wallet found. Install Rabby or MetaMask and reload.');
  const [address] = (await eth.request({ method: 'eth_requestAccounts' })) as Address[];
  await switchToBscTestnet();
  const client = createWalletClient({ account: address, chain: bscTestnet, transport: custom(eth) });
  return { address, client };
}

async function switchToBscTestnet() {
  const eth = window.ethereum!;
  const hex = `0x${CHAIN_ID.toString(16)}`;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] });
  } catch {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: hex,
          chainName: 'BNB Smart Chain Testnet',
          nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
          rpcUrls: [RPC_URL],
          blockExplorerUrls: [EXPLORER],
        },
      ],
    });
  }
}

/** Send a contract write and wait for it to be mined. BSC needs a real tip, so we set 1 gwei. */
export async function send(
  w: Wallet,
  target: 'bounty' | 'token',
  functionName: string,
  args: readonly unknown[],
): Promise<Hash> {
  const hash = await w.client.writeContract({
    address: target === 'bounty' ? BOUNTY : TOKEN,
    abi: (target === 'bounty' ? bountyAbi : tokenAbi) as any,
    functionName,
    args,
    account: w.address,
    chain: bscTestnet,
    gasPrice: 1_000_000_000n,
  } as any);
  const r = await publicClient.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error(`Transaction reverted: ${hash}`);
  return hash;
}

export const readBounty = (functionName: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: BOUNTY, abi: bountyAbi as any, functionName, args }) as Promise<any>;

export const readToken = (functionName: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: TOKEN, abi: tokenAbi as any, functionName, args }) as Promise<any>;

export type Program = { id: bigint; company: Address; name: string; active: boolean; openReports: number; closesAt: bigint };
export type Report = {
  id: bigint;
  programId: bigint;
  researcher: Address;
  reportHash: Hash;
  status: number;
  submittedAt: bigint;
  reward: Hash;
};

export async function loadPrograms(): Promise<Program[]> {
  const n = (await readBounty('programCount')) as bigint;
  const ids = Array.from({ length: Number(n) }, (_, i) => BigInt(i));
  return Promise.all(
    ids.map(async (id) => {
      const [company, name, active, openReports, closesAt] = await readBounty('getProgram', [id]);
      return { id, company, name, active, openReports: Number(openReports), closesAt };
    }),
  );
}

export async function loadReports(): Promise<Report[]> {
  const n = (await readBounty('reportCount')) as bigint;
  const ids = Array.from({ length: Number(n) }, (_, i) => BigInt(i));
  return Promise.all(
    ids.map(async (id) => {
      const [programId, researcher, reportHash, status, submittedAt, reward] = await readBounty('getReport', [id]);
      return { id, programId, researcher, reportHash, status: Number(status), submittedAt, reward };
    }),
  );
}
