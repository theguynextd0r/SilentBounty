<p align="center"><img src="assets/logo.svg" width="96" alt="SilentBounty logo"></p>

# SilentBounty

**Confidential bug bounties on BNB Chain.** The reward is locked up front, a company that ignores a report still
pays, and every amount stays encrypted with Zama FHE: the reward table, the pool, the severity and the payout.

Built for the BNB Privacy Hackathon, Zama track (Confidential Onchain Finance).

**13/13** unauthorised attempts blocked on the live contract · **20** tests passing · **~87%** contract line coverage · full flow live on BSC testnet

---

## Judges: try it in 2 minutes

**Live app:** https://silent-bounty.vercel.app

- **No wallet?** Open **Live chain** to see exactly what the public can read from the contract right now (amounts
  appear only as encrypted handles), and **Proof** for the recorded runs with every transaction.
- **With a wallet** (Rabby or MetaMask, a little test BNB for gas from the
  [BNB Chain faucet](https://www.bnbchain.org/en/testnet-faucet)). **One wallet can play both roles.** The app adds BSC
  testnet for you.
  1. **I'm a company** → Connect → **Get 10,000 test cUSD** → **Encrypt & create program**.
  2. **I'm a researcher** → pick the program → **Submit report hash**.
  3. **I'm a company** → **Reports inbox** → pick a severity → **Accept 🔒**.
  4. **I'm a researcher** → **Reveal my reward 🔓** → **Confirm & claim** → **Reveal my cUSD balance**.
  5. Optional: submit another report and don't answer it. After 5 minutes the researcher gets **Claim Low reward (no
     answer)**.

Encryption and decryption go through Zama's testnet relayer and take about 3–15 seconds each; the app shows each step.

| Contract                    | BSC testnet address                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| SilentBounty                | [`0x604da29974Efdaa75e136cB36fA8916c2F318693`](https://testnet.bscscan.com/address/0x604da29974Efdaa75e136cB36fA8916c2F318693#code) |
| ConfidentialTestUSD (cTUSD) | [`0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432`](https://testnet.bscscan.com/address/0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432#code) |

Both contracts are **verified on BscScan**: the source code is readable on each contract's _Contract_ tab and matches the
deployed bytecode (solc 0.8.27, optimizer 200 runs).

Testnet settings: response window 5 minutes, withdraw notice 10 minutes (so the demo can show them). On mainnet these
would be days.

---

## Inspiration

Security researchers find bugs that could drain millions, and bug bounties are how they get paid for reporting
instead of exploiting. Two things go wrong:

1. **Bounties go unpaid.** A company can promise a reward and then stall or refuse. Nothing guarantees the money
   exists when the researcher starts working.
2. **Public payouts leak.** Bounties paid on a public chain show the amount to everyone. A large payout tells
   attackers "a critical bug existed here", sometimes before every user or fork has upgraded.

An escrow fixes the first problem but makes the second one worse, because the locked amount and the payout are
public. FHE gives us both: money locked on chain, and amounts nobody else can read.

## What it does

1. **Company** creates a program with an **encrypted reward table** (low / medium / high / critical) and **locks an
   encrypted deposit** from its confidential balance.
2. **Researcher** submits a report **by hash**. The report goes to the company privately; the hash proves what was sent
   and when. The same hash can't be submitted twice.
3. **Company** accepts with an **encrypted severity**. The contract selects the matching tier under FHE and reserves it
   from the encrypted pool.
4. **Researcher** privately decrypts the reward and **confirms by calling `claim()`**. Only then does money move.
5. **Silence pays:** if the company doesn't answer within the response window, the researcher calls
   `claimUnanswered()` and receives the Low tier. Ignoring a report no longer avoids paying.
6. **Researcher** can **share one reward** with one extra address, such as an accountant or tax office.
7. **Company** can close a program and withdraw what's left only after a public notice period, and only when no report
   is open.

## Architecture

```mermaid
sequenceDiagram
    autonumber
    participant C as Company (browser)
    participant R as Researcher (browser)
    participant SB as SilentBounty (BSC testnet)
    participant T as cTUSD (ERC-7984-style)
    participant Z as Zama (coprocessors + KMS)

    C->>C: encrypt 4 tiers + deposit (one input proof)
    C->>SB: createProgram(handles, proof)
    SB->>T: confidentialTransferFrom(company to SB, encrypted deposit)
    Note over SB: pool = received (0 if balance too low)
    R->>SB: submitReport(hash)
    C->>C: encrypt severity
    C->>SB: acceptReport(id, encrypted severity)
    Note over SB,Z: FHE.select picks the tier, FHE.le checks the pool<br/>reward = tier or 0, pool minus reward
    SB-->>R: FHE.allow(reward, researcher)
    R->>Z: user decryption (signed permit)
    Z-->>R: reward in clear, only for R
    R->>SB: claim(id)
    SB->>T: confidentialTransfer(SB to researcher, encrypted reward)
    Note over R,SB: No answer before the window ends?<br/>R calls claimUnanswered(id) and gets the Low tier
```

## Privacy & threat model

### What is private, and who can decrypt it

| Data                                                     | Stored as                    | Who can decrypt                                                         |
| -------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| Reward table per severity                                | `euint64` ×4                 | Company                                                                 |
| Pool balance                                             | `euint64`                    | Company                                                                 |
| Severity assigned to a report                            | `euint8` input, never stored | Nobody (used only inside the computation)                               |
| Reward for a report                                      | `euint64`                    | Company, that researcher, and any address the researcher shares it with |
| Token balances and transfer amounts                      | `euint64`                    | Each holder                                                             |
| Addresses, program name, report hash, status, timestamps | plaintext                    | **Public**                                                              |

### Who we protect against

| Adversary                  | What they want                                      | What stops them                                                                                                                 |
| -------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Public observer / attacker | Learn how serious a bug was from the payout size    | Rewards, pool, severity and transfer amounts are FHE ciphertexts. Events carry only handles.                                    |
| Company                    | Avoid paying by ignoring a valid report             | **Silence pays:** after the response window the researcher claims the Low tier without the company.                             |
| Company                    | Take the money back                                 | Withdraw is blocked while any report is open and needs a public notice period.                                                  |
| Company                    | Overdraw or fake a deposit                          | Fail closed: a deposit larger than the balance moves 0; a reward larger than the pool becomes 0. No revert, so no balance leak. |
| Researcher                 | Claim twice, claim early, or spam duplicate reports | `claim()` is researcher-only and settles once; `claimUnanswered()` checks the window; duplicate hashes revert.                  |
| Stranger                   | Decrypt someone's reward, pool or balance           | Zama ACL: decryption needs `FHE.allow` for that address plus a signed permit. Tested live: refused by Zama.                     |
| Competitor                 | Learn a company's bounty budget                     | Pool and tiers are decryptable by the company only.                                                                             |

### What still leaks (honestly)

- **Who is involved:** company and researcher addresses, program names and timestamps are public.
- **That a bug was valid:** accept vs reject is public status, so observers learn that _a_ report was accepted, not how
  serious it was.
- **Activity patterns:** the number of reports per program and when they were submitted.
- **Unwrapping:** if rewards were later converted to a public token, that unwrap amount would be public.
- **Sharing is permanent:** `shareReward` grants decryption for good; it can't be revoked.

### Trust assumptions and misuse risks

- Zama's protocol (coprocessors and threshold KMS) computes and decrypts correctly and doesn't collude.
- The company triages honestly. It **can still reject a valid report** (silence pays only covers ignoring one).
  Rejections are public, with a reason hash. Next: an arbiter for disputes.
- Report content is off chain; the hash only proves what was sent. A short, guessable report should be salted.
- Spam reports cost gas only. Next: a small refundable stake per report.
- This is a testnet prototype with a test token; it isn't audited.

## How we built it

- **Contracts (Solidity 0.8.27, Zama FHEVM 0.14):**
  - `SilentBounty.sol`: escrow, encrypted tier selection with `FHE.select`, fail-closed pool accounting with `FHE.le`,
    researcher-only claim, silence pays with a response window, duplicate-report guard, selective disclosure with
    `FHE.allow`.
  - `ConfidentialTestUSD.sol`: a minimal ERC-7984-style confidential token with a faucet (testnet only).
- **Tests:** Hardhat 3 + `@fhevm/hardhat-plugin-v3` mock FHE, 20 tests, about 87% line coverage on both contracts (`npm run test:coverage`). CI runs lint, build, tests and coverage on every push.
- **Live scripts** (BSC testnet, through `@fhevm/sdk` in `scripts/zama.ts`):
  - `demo-flow.ts`: the full flow with two wallets → `proof/RUN.md`
  - `attacks.ts`: 13 unauthorised attempts → `proof/ATTACKS.md`
  - `silence-pays.ts`: an unanswered report claimed after the window → `proof/SILENCE.md`
- **Web app (`web/`):** React + Vite + viem + `@fhevm/sdk` in the browser (single-threaded WASM, embedded), deployed on
  Vercel.

### Run it yourself

```
npm install
npm test                               # compiles, then runs 20 tests

npx hardhat keystore set COMPANY_PRIVATE_KEY
npx hardhat keystore set RESEARCHER_PRIVATE_KEY
npm run check:bsc                      # balances, gas price, dry run
npm run deploy:bsc                     # deploy both contracts
npm run demo:bsc                       # full flow           -> proof/RUN.md
npm run attacks:bsc                    # 13 attack attempts  -> proof/ATTACKS.md
npm run silence:bsc                    # silence pays (~5 min) -> proof/SILENCE.md

cd web && npm install && npm run dev   # web app on http://localhost:5173
```

## How we measured it

### Claims and their proof

| Claim                                                 | Proof                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unauthorised actions are refused on the live contract | [`proof/ATTACKS.md`](proof/ATTACKS.md): 13/13 refused for the expected reason (10 by the contract, 3 by Zama's ACL)                                                                                                                                                                      |
| Payout amounts never appear in plaintext on chain     | [Claim on the current contract](https://testnet.bscscan.com/tx/0xb08e335fa764d946ed194959e2a6ef435a664afe654475036481439d0b6bb85b) carries only an encrypted handle; test _"the token transfer event carries only an encrypted handle"_                                                  |
| Silence pays                                          | [`proof/SILENCE.md`](proof/SILENCE.md): early claim refused; after 300 s the researcher claimed 100 cTUSD with no company action; 3 tests                                                                                                                                                |
| Fail closed on over-deposit and over-reward           | [`proof/FAIL-CLOSED-RUN.md`](proof/FAIL-CLOSED-RUN.md): empty wallet → 10,000 deposit locked 0, HIGH reward paid 0; tests _"depositing more than the company owns moves 0"_, _"reward bigger than the pool becomes 0"_                                                                   |
| Encrypted severity picks the right tier               | Live: HIGH → 2,000 cTUSD decrypted by the researcher and claimed ([`proof/RUN.md`](proof/RUN.md), [claim tx](https://testnet.bscscan.com/tx/0xb08e335fa764d946ed194959e2a6ef435a664afe654475036481439d0b6bb85b)); pool 10,000 → 8,000; test _"each severity maps to its encrypted tier"_ |
| Only the researcher can claim, once                   | Live attacks 3–6; tests _"only the researcher can claim"_, _"cannot claim twice"_                                                                                                                                                                                                        |
| Strangers can't decrypt                               | Live attack 11 (fresh wallet refused by Zama); test _"a stranger cannot decrypt the reward, pool or tiers"_                                                                                                                                                                              |
| Selective disclosure works for one address only       | Test _"researcher can share ONE reward with an accountant"_                                                                                                                                                                                                                              |
| Company can't withdraw with open reports or early     | Live attack 8; tests _"company cannot withdraw while a report is open…"_, _"withdraw too early fails…"_                                                                                                                                                                                  |
| 20 tests pass                                         | `npm test`                                                                                                                                                                                                                                                                               |

### Numbers from the live runs (BSC testnet, current contract, [`proof/RUN.md`](proof/RUN.md))

| Step                                                   | Gas       | Time          |
| ------------------------------------------------------ | --------- | ------------- |
| Create program (4 tiers + deposit, 5 encrypted inputs) | 1,127,031 | 2.0 s         |
| Submit report hash                                     | 148,372   | 1.9 s         |
| Accept with encrypted severity                         | 618,031   | 1.8 s         |
| Claim                                                  | 402,352   | 2.3 s         |
| Silence pays claim (`claimUnanswered`)                 | 643,048   | –             |
| Client-side encryption (5 values / 1 value)            | –         | 9.3 s / 7.6 s |
| User decryption via relayer                            | –         | 3.1–8.6 s     |

At 1 gwei, one full bounty (create + report + accept + claim) costs about 0.0023 tBNB in gas.

## Path to mainnet

1. **Real money:** point `SilentBounty` at Zama's official confidential stablecoin (cUSDT) on BSC mainnet instead of
   the test token; the contract only needs `confidentialTransfer` and `confidentialTransferFrom`.
2. **Real windows:** deploy with a 14-day response window and a 30-day withdraw notice.
3. **Disputes:** add an arbiter (or a DAO vote) that can force payment of a chosen tier when a company rejects a report
   the researcher contests.
4. **Report stake:** a small refundable stake per report against spam.
5. **Audit:** an external audit of the contract and the ACL flows, plus verified source on BscScan.
6. **Fees and latency:** Zama protocol fees for inputs and decryptions on mainnet, and the relayer round trip (3–15 s
   today), are fine for bounties, which settle over days.

## Challenges

- **Most testnet faucets now require real BNB.** The official, QuickNode and Bitbond faucets all refused a new wallet.
  We funded one wallet once and split it between the roles.
- **Deploys were rejected with RPC error -32003.** We set an explicit 1 gwei fee and added `npm run check:bsc` to catch
  it before deploying.
- **The FHEVM Hardhat plugin only encrypts on local networks**, so the live scripts call `@fhevm/sdk` directly.
- **The SDK needs an Ethereum client to verify the FHE key on BSC.** BSC testnet shares Zama's testnet gateway with
  Sepolia, so the key is checked there (read-only).
- **Our first attack run overcounted.** One "blocked" decryption had actually failed because the throwaway wallet
  couldn't sign, not because Zama refused. We fixed the signer and made the script strict: an attempt only counts as
  blocked if it fails for the expected reason. The rerun shows Zama refusing it.
- **Two attack runs emptied the company wallet**, so the next demo locked 0. We kept that run as live proof of the
  fail-closed rule.
- **Double clicks sent duplicate transactions** in the first web version. The app now runs one action at a time, and
  the contract rejects a duplicate report hash.

## Limitations

- Testnet only, with a test token; not audited.
- The company decides severity and can still reject a valid report (no dispute process yet).
- Silence pays the Low tier only.
- Participation, timing and accept/reject status are public.
- Shared access to a reward can't be revoked.
- Decryption takes several seconds because it goes through Zama's relayer and KMS.

## What's next

- Dispute resolution, a report stake, and cUSDT on mainnet (see Path to mainnet).
- Encrypted partial payouts and multi-researcher splits.
- Private proof of total earnings for tax or visa purposes, without revealing individual bounties.

## License

BSD-3-Clause-Clear (inherited from the Zama FHEVM Hardhat template).
