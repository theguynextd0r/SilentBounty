// Zama FHE in the browser: encrypt inputs for the contract, and decrypt handles the user is allowed to see.
import { bscTestnet, sepolia } from '@fhevm/sdk/chains';
import { createFhevmClient, hasFhevmRuntimeConfig, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { createPublicClient, http, zeroHash, type Address, type Hex } from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';

import { publicClient, type Wallet } from './chain';
import { SEPOLIA_RPC_URL } from './config';

let clientPromise: Promise<any> | undefined;

function getClient() {
  clientPromise ??= (async () => {
    // Single-threaded WASM, embedded in the bundle: works on any static host, no special headers.
    if (!hasFhevmRuntimeConfig()) setFhevmRuntimeConfig({ singleThread: true, wasmAssetLoadMode: 'embedded-base64' });
    const sepoliaClient = createPublicClient({ chain: viemSepolia, transport: http(SEPOLIA_RPC_URL) });
    const client: any = createFhevmClient({
      publicClient: publicClient as any,
      chain: bscTestnet,
      // BSC testnet shares Zama's testnet gateway with Sepolia; the FHE public key is verified there (read-only).
      options: { keyVerification: { chain: sepolia, client: sepoliaClient } },
    });
    await client.ready;
    return client;
  })();
  clientPromise.catch(() => (clientPromise = undefined));
  return clientPromise;
}

/** Warm up the WASM and fetch the FHE public key in the background. */
export const warmUp = () => getClient().catch(() => undefined);

export async function encrypt(
  values: { type: 'euint8' | 'euint64'; value: bigint | number }[],
  contractAddress: Address,
  userAddress: Address,
): Promise<{ handles: Hex[]; inputProof: Hex }> {
  const client = await getClient();
  const res = await client.encryptValues({
    values: values.map((v) => ({ type: v.type, value: BigInt(v.value) })),
    contractAddress,
    userAddress,
  });
  return { handles: res.encryptedValues, inputProof: res.inputProof };
}

/** Decrypt one handle as the connected wallet. The wallet signs a decryption permit (no gas). */
export async function decrypt(handle: Hex, contractAddress: Address, w: Wallet, stage?: (s: string) => void): Promise<bigint> {
  if (handle === zeroHash) return 0n;
  stage?.('loading Zama encryption');
  const client = await getClient();
  const transportKeyPair = await client.generateTransportKeyPair();
  stage?.('sign the free decryption permit in your wallet');
  const signedPermit = await client.signLegacyDecryptionPermit({
    contractAddresses: [contractAddress],
    startTimestamp: Math.floor(Date.now() / 1000) - 60,
    durationSeconds: 24 * 3600,
    signerAddress: w.address,
    signer: w.client,
    transportKeyPair,
  });
  stage?.('decrypting through Zama (a few seconds)');
  const values = await client.decryptValues({ encryptedValues: [handle], contractAddress, transportKeyPair, signedPermit });
  const v = values[0]?.value;
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return BigInt(v);
  throw new Error('Decryption returned no value. You may not have access to this value.');
}
