# SilentBounty

**Bug bounties where the reward is locked up front and every amount stays encrypted.**
Built with Zama FHE on BNB Smart Chain testnet.

> Work in progress for the BNB Privacy Hackathon (Zama track). Full write-up, live demo and
> threat model are coming. This README currently covers how to run the code.

## The problem

- Companies can promise a bug bounty and then not pay. Researchers have no guarantee the money exists.
- When bounties _are_ paid on a public chain, the amount is visible to everyone. A big payout tells
  attackers a serious bug existed, sometimes before every user has upgraded.

## What SilentBounty does

1. A company creates a program with an **encrypted reward table** (low / medium / high / critical)
   and **locks an encrypted deposit** in the contract.
2. A researcher submits a report **by hash** (the report itself is sent privately, never on chain).
3. The company accepts it with an **encrypted severity**. The contract picks the matching reward
   from the encrypted table and reserves it from the encrypted pool.
4. The researcher privately reads the reward and **confirms by claiming** it.
5. The researcher can **share one reward** with one extra address (for example an accountant).

## What is private, and who can decrypt it

| Data                                                     | Visible to                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| Reward table per severity                                | Company only                                                       |
| Pool balance                                             | Company only                                                       |
| Severity assigned to a report                            | Company (it encrypts it); nobody can read it on chain              |
| Reward for a report                                      | Company, that researcher, and anyone the researcher shares it with |
| Token balances and transfer amounts                      | Each holder only                                                   |
| Addresses, program name, report hash, status, timestamps | **Public**                                                         |

## Safety rules (fail closed)

- A reward larger than the pool becomes **0** instead of overdrawing. Nothing reverts, so nothing leaks.
- A deposit larger than the company's balance moves **0**.
- Money reaches a researcher **only when the researcher calls `claim()`**.
- The company **cannot withdraw** while any report is open, and only after a public notice period.

## Run it (Windows, macOS or Linux)

Needs Node.js 22.23 or newer.

```
npm install
npx hardhat test
```

## Deploy to BSC testnet

Store two test-wallet keys in Hardhat's encrypted keystore (they never go in a file or in git):

```
npx hardhat keystore set COMPANY_PRIVATE_KEY
npx hardhat keystore set RESEARCHER_PRIVATE_KEY
```

Then:

```
npm run deploy:bsc
npm run demo:bsc
```

`demo:bsc` runs the full flow and writes every transaction link, gas used and timing to
`proof/RUN.md` and `proof/testnet-run.json`.

## Contracts

- `contracts/SilentBounty.sol`: the bounty escrow.
- `contracts/ConfidentialTestUSD.sol`: a minimal ERC-7984-style confidential test token with a faucet
  (testnet only; mainnet would use an official confidential stablecoin such as cUSDT).

## License

BSD-3-Clause-Clear (inherited from the Zama FHEVM Hardhat template).
