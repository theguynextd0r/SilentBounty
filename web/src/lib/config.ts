export const CHAIN_ID = 97;
export const RPC_URL = 'https://bsc-testnet-rpc.publicnode.com';
export const SEPOLIA_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
export const EXPLORER = 'https://testnet.bscscan.com';

export const TOKEN = '0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432' as const;
export const BOUNTY = '0x604da29974Efdaa75e136cB36fA8916c2F318693' as const;

export const GITHUB = 'https://github.com/theguynextd0r/SilentBounty';

export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const STATUS = ['None', 'Submitted', 'Accepted', 'Rejected', 'Paid'] as const;

/** Full run on BSC testnet (Jan 1, 2027, first contract version), recorded by scripts/demo-flow.ts */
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

// A real claim on the current contract (attack-script setup, report B, Medium tier).
export const CLAIM_TX = '0xab33c2115ec572b7e43134ec06d5daa85e1909d5833f3f62c227dd63476a68c1';

/** scripts/attacks.ts on the current contract (Jan 2, 2027): every attempt refused for the expected reason. */
export const ATTACKS = [
  ['Stranger accepts a report as CRITICAL', 'NotCompany'],
  ['Researcher rejects a report', 'NotCompany'],
  ["Company claims the researcher's reward", 'NotResearcher'],
  ['Stranger claims a reward', 'NotResearcher'],
  ['Researcher claims the same reward twice', 'BadStatus'],
  ['Researcher claims before the company accepts', 'BadStatus'],
  ['Researcher uses "silence pays" before the window ends', 'TooEarly'],
  ['Company withdraws the pool without closing', 'NotClosing'],
  ['Researcher submits the same report twice', 'DuplicateReport'],
  ['Stranger shares the reward with itself', 'NotResearcher'],
  ['Stranger (fresh wallet) decrypts the paid reward', 'Zama: not authorized to decrypt'],
  ["Researcher decrypts the company's pool", 'Zama: not authorized to decrypt'],
  ["Company decrypts the researcher's wallet balance", 'Zama: not authorized to decrypt'],
] as const;

/** scripts/silence-pays.ts: company never answered; after the 300 s window the researcher claimed the Low tier. */
export const SILENCE = {
  submitTx: '0xa096e1359776652d159126fdc543d876348db2d41d2f63e07237654580dd88ef',
  claimTx: '0xaf7deb0a489dc905ded4a7b013f4e39249e7a918a5825800bd9ad864ea1f93fd',
  gas: 643_048,
  paid: '100 cTUSD',
};

/** scripts/demo-flow.ts with an empty company wallet: the deposit locked 0 and the HIGH reward paid 0. */
export const FAIL_CLOSED = {
  createTx: '0xd189ddd2e78ca6c5a68787228f81477c6b6bf4296c4d309d38ca174f6b6ef1c4',
  acceptTx: '0x774c4d5bd3295908c11b3845a89e1415bba041522c283e0f45610c468f5ddc0b',
};

export const fmtUsd = (v: bigint) => (Number(v) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const toUnits = (usd: string) => BigInt(Math.round(Number(usd) * 1e6));
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
