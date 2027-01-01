// Zama FHE on a LIVE network (BSC testnet), using @fhevm/sdk directly.
// The Hardhat plugin's fhevm.client/helpers only work on local dev networks, so scripts that
// talk to BSC testnet encrypt and decrypt through this file instead.
import { bscTestnet, sepolia } from '@fhevm/sdk/chains';
import { createFhevmClient, hasFhevmRuntimeConfig, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { createPublicClient, http, type PublicClient } from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';

// Zama checks its FHE public key against the KMS contract on Ethereum. BSC testnet shares Zama's
// testnet gateway with Sepolia, so the check reads Sepolia (read-only; no Sepolia ETH needed).
const SEPOLIA_RPC = process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com';

type Hex = `0x${string}`;

export async function createZama(publicClient: PublicClient) {
  if (!hasFhevmRuntimeConfig()) setFhevmRuntimeConfig({});
  const sepoliaClient = createPublicClient({ chain: viemSepolia, transport: http(SEPOLIA_RPC) });
  const client: any = createFhevmClient({
    publicClient,
    chain: bscTestnet,
    options: { keyVerification: { chain: sepolia, client: sepoliaClient } },
  });
  await client.ready;

  /** Encrypt several values under ONE input proof, bound to `contractAddress` and `userAddress`. */
  async function encrypt(
    values: { type: 'euint8' | 'euint64'; value: bigint | number }[],
    contractAddress: Hex,
    userAddress: Hex,
  ) {
    const res = await client.encryptValues({
      values: values.map((v) => ({ type: v.type, value: typeof v.value === 'number' ? BigInt(v.value) : v.value })),
      contractAddress,
      userAddress,
    });
    return { handles: res.encryptedValues as Hex[], inputProof: res.inputProof as Hex };
  }

  /** Decrypt one handle as `user` (who must have ACL access). `user` signs a decryption permit. */
  async function decrypt(handle: Hex, contractAddress: Hex, user: any): Promise<bigint> {
    const transportKeyPair = await client.generateTransportKeyPair();
    const signedPermit = await client.signLegacyDecryptionPermit({
      contractAddresses: [contractAddress],
      startTimestamp: Math.floor(Date.now() / 1000) - 60,
      durationSeconds: 24 * 3600,
      signerAddress: user.account.address,
      signer: user,
      transportKeyPair,
    });
    const values = await client.decryptValues({
      encryptedValues: [handle],
      contractAddress,
      transportKeyPair,
      signedPermit,
    });
    const v = values[0]?.value;
    if (typeof v === 'bigint') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return BigInt(v);
    throw new Error(`Could not decrypt ${handle}`);
  }

  return { encrypt, decrypt };
}
