# Testnet run (2027-01-02T00:20:17.096Z)

Token: `0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432`  
SilentBounty: `0x604da29974Efdaa75e136cB36fA8916c2F318693`

| Step | Who | OK | Time (ms) | Gas | Proof |
|---|---|---|---|---|---|
| 1. Company takes 10,000 cTUSD from the faucet | company | yes | 1738 | 213691 | [tx](https://testnet.bscscan.com/tx/0x24a51448d40d30b679e94811a55c6f6afdf50f9f8cde335890e0573753002837) |
| 2. Company approves SilentBounty as operator | company | yes | 1553 | 29033 | [tx](https://testnet.bscscan.com/tx/0x0cf5e22b060669a9f3e4e81a3e1e205b5c39ead4a4db26b5804e355795923632) |
| 3a. Encrypt reward table + deposit in the client | company | yes | 9290 | - | 5 ciphertext handles |
| 3b. Company creates program and locks the deposit | company | yes | 2029 | 1127031 | [tx](https://testnet.bscscan.com/tx/0x3c249e3eb600de09b66027ec83c384fbd8f74717016d8ca729b1c4cfbbaa9859) |
| 3c. Company decrypts its pool | company | yes | 7517 | - | 10000 cTUSD |
| 4. Researcher submits report hash | researcher | yes | 1879 | 148372 | [tx](https://testnet.bscscan.com/tx/0x9016e28e1fc4ceea969beced01679adf9f9520bdd005570f5a32f4b3badf0aee) |
| 5a. Encrypt severity HIGH in the client | company | yes | 7555 | - | 1 ciphertext handle |
| 5b. Company accepts report, severity encrypted (HIGH) | company | yes | 1839 | 618031 | [tx](https://testnet.bscscan.com/tx/0x5c03f8469a7604eb69476e384a219ddadf4f6f49e5fc65b2ad8f3a14bbc916c3) |
| 6a. Researcher decrypts offered reward | researcher | yes | 8556 | - | 2000 cTUSD |
| 6b. Researcher confirms and claims | researcher | yes | 2318 | 402352 | [tx](https://testnet.bscscan.com/tx/0xb08e335fa764d946ed194959e2a6ef435a664afe654475036481439d0b6bb85b) |
| 7. Researcher decrypts wallet balance | researcher | yes | 7343 | - | 3100 cTUSD |
| 8. Company decrypts remaining pool | company | yes | 3141 | - | 8000 cTUSD |
