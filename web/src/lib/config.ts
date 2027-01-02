export const CHAIN_ID = 97;
export const RPC_URL = 'https://bsc-testnet-rpc.publicnode.com';
export const SEPOLIA_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
export const EXPLORER = 'https://testnet.bscscan.com';

export const TOKEN = '0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432' as const;
export const BOUNTY = '0x604da29974Efdaa75e136cB36fA8916c2F318693' as const;

export const GITHUB = 'https://github.com/theguynextd0r/SilentBounty';

export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const STATUS = ['None', 'Submitted', 'Accepted', 'Rejected', 'Paid'] as const;

/** Full run on the current contract (Jan 2, 2027), recorded by scripts/demo-flow.ts -> proof/RUN.md */
export const PROOF_RUN = [
  { step: 'Company takes 10,000 cTUSD from the faucet', gas: 213_691, ms: 1738, tx: '0x24a51448d40d30b679e94811a55c6f6afdf50f9f8cde335890e0573753002837' },
  { step: 'Company approves SilentBounty as operator', gas: 29_033, ms: 1553, tx: '0x0cf5e22b060669a9f3e4e81a3e1e205b5c39ead4a4db26b5804e355795923632' },
  { step: 'Encrypt reward table + deposit (5 values, 1 proof)', ms: 9290, note: 'client side' },
  { step: 'Company creates program, locks 10,000 cTUSD', gas: 1_127_031, ms: 2029, tx: '0x3c249e3eb600de09b66027ec83c384fbd8f74717016d8ca729b1c4cfbbaa9859' },
  { step: 'Company decrypts its pool', ms: 7517, note: '10,000 cTUSD' },
  { step: 'Researcher submits report hash', gas: 148_372, ms: 1879, tx: '0x9016e28e1fc4ceea969beced01679adf9f9520bdd005570f5a32f4b3badf0aee' },
  { step: 'Encrypt severity (HIGH)', ms: 7555, note: 'client side' },
  { step: 'Company accepts report with encrypted severity', gas: 618_031, ms: 1839, tx: '0x5c03f8469a7604eb69476e384a219ddadf4f6f49e5fc65b2ad8f3a14bbc916c3' },
  { step: 'Researcher decrypts offered reward', ms: 8556, note: '2,000 cTUSD' },
  { step: 'Researcher confirms and claims', gas: 402_352, ms: 2318, tx: '0xb08e335fa764d946ed194959e2a6ef435a664afe654475036481439d0b6bb85b' },
  { step: 'Company decrypts remaining pool', ms: 3141, note: '8,000 cTUSD' },
] as const;

// A real HIGH-tier claim on the current contract (proof/RUN.md, step 6b).
export const CLAIM_TX = '0xb08e335fa764d946ed194959e2a6ef435a664afe654475036481439d0b6bb85b';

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
