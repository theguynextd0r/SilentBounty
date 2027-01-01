# Unauthorised attempts on BSC testnet (2027-01-01T23:24:00.281Z)

**13/13 blocked.** Contract calls were simulated against the live contract (no gas spent); decryption attempts went to Zama's relayer. The stranger is a fresh random wallet.

SilentBounty: `0x604da29974Efdaa75e136cB36fA8916c2F318693`

| Attempt | By | Expected | Blocked | Detail |
|---|---|---|---|---|
| Stranger accepts a report as CRITICAL | stranger | NotCompany | yes | NotCompany |
| Researcher rejects a report | researcher | NotCompany | yes | NotCompany |
| Company claims the researcher's reward | company | NotResearcher | yes | NotResearcher |
| Stranger claims a reward | stranger | NotResearcher | yes | NotResearcher |
| Researcher claims the same reward twice | researcher | BadStatus | yes | BadStatus |
| Researcher claims before the company accepts | researcher | BadStatus | yes | BadStatus |
| Researcher uses "silence pays" before the window ends | researcher | TooEarly | yes | TooEarly |
| Company withdraws the pool without closing | company | NotClosing | yes | NotClosing |
| Researcher submits the same report twice | researcher | DuplicateReport | yes | DuplicateReport |
| Stranger shares the reward with itself | stranger | NotResearcher | yes | NotResearcher |
| Stranger decrypts the paid reward | stranger | decryption refused | yes | User 0x6ABc2Bc2A6115f89171373F528Cf91F5cB113638 is not authorized to decrypt han |
| Researcher decrypts the company's pool | researcher | decryption refused | yes | User 0x72807ad29b0B1F0dcD72D02E478dAE3f5ed066E2 is not authorized to decrypt han |
| Company decrypts the researcher's wallet balance | company | decryption refused | yes | User 0x40Bf471eB7C6adE90A2d58e546Abb7fdCD060bFB is not authorized to decrypt han |

## Setup transactions

| Step | Proof |
|---|---|
| Company approves SilentBounty as operator | [tx](https://testnet.bscscan.com/tx/0x94775d20bc7591e0bc80ad1d86842fef67d40ca9ee3d60928452da20d2753434) |
| Company creates a program (5,000 locked) | [tx](https://testnet.bscscan.com/tx/0x0358a0d9ea2d1f421b0bb47a555f3aaa0282c6114af16ccd34fd745d7b47337f) |
| Researcher submits report A (left open) | [tx](https://testnet.bscscan.com/tx/0x8f39216810a6afbf7012d38202919f3cf13ebfd985b048360689049abcfbd9ba) |
| Researcher submits report B | [tx](https://testnet.bscscan.com/tx/0x6379527487127b9f5cab93489589d816e91e92976f6a13f27ffe16f3582d45f2) |
| Company accepts report B (encrypted severity) | [tx](https://testnet.bscscan.com/tx/0x3a2559a3cab39ce03a5d35e2062c293dc1e8ff1ce51e616206f7b09add72b6c2) |
| Researcher claims report B | [tx](https://testnet.bscscan.com/tx/0xab33c2115ec572b7e43134ec06d5daa85e1909d5833f3f62c227dd63476a68c1) |
