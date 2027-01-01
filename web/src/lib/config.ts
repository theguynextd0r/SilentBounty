export const CHAIN_ID = 97;
export const RPC_URL = 'https://bsc-testnet-rpc.publicnode.com';
export const SEPOLIA_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
export const EXPLORER = 'https://testnet.bscscan.com';

export const TOKEN = '0xA1dFCefd0B9c7A45F55e04B01013C5cf413d9eEB' as const;
export const BOUNTY = '0x14391995f06FF1824cC9400DeD11840efd29aF90' as const;

export const GITHUB = 'https://github.com/theguynextd0r/SilentBounty';

export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const STATUS = ['None', 'Submitted', 'Accepted', 'Rejected', 'Paid'] as const;

/** First full run on BSC testnet (Jan 1, 2027), recorded by scripts/demo-flow.ts -> proof/RUN.md */
export const PROOF_RUN = [
  { step: 'Company approves SilentBounty as operator', gas: 29_033, ms: 2049, tx: '0xbda4b7ccc12a494b267afe8e154a168205673d56b1cee42467f4b4fdf3a35f40' },
  { step: 'Encrypt reward table + deposit (5 values, 1 proof)', ms: 12_597, note: 'client side' },
  { step: 'Company creates program, locks 10,000 cTUSD', gas: 1_169_756, ms: 1667, tx: '0xf582461fcd924ab0cca932700393672f72c1438bf4c86227fcdf9ad08e26e9c2' },
  { step: 'Company decrypts its pool', ms: 9026, note: '10,000 cTUSD' },
  { step: 'Researcher submits report hash', gas: 123_037, ms: 2247, tx: '0x2a40b0497e2936eff1e06c19f4af06b82d7a2ac6c4b65a1164aed947898fd22c' },
  { step: 'Encrypt severity (HIGH)', ms: 10_609, note: 'client side' },
  { step: 'Company accepts report with encrypted severity', gas: 618_079, ms: 2198, tx: '0x336358919e6d52b7805d02f9f394af1948293a13f3026f8c16ebd3f39ad595f6' },
  { step: 'Researcher decrypts offered reward', ms: 8861, note: '2,000 cTUSD' },
  { step: 'Researcher confirms and claims', gas: 427_763, ms: 2491, tx: '0xc97041e70d3ddd843d5fcda28ac37b6c37119d4a886f0c26230ed1a89e1c5646' },
  { step: 'Researcher decrypts wallet balance', ms: 7571, note: '2,000 cTUSD' },
  { step: 'Company decrypts remaining pool', ms: 3356, note: '8,000 cTUSD' },
] as const;

export const CLAIM_TX = '0xc97041e70d3ddd843d5fcda28ac37b6c37119d4a886f0c26230ed1a89e1c5646';

export const fmtUsd = (v: bigint) => (Number(v) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const toUnits = (usd: string) => BigInt(Math.round(Number(usd) * 1e6));
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
