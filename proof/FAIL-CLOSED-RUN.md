# Fail-closed run: company wallet empty, deposit locks 0, reward pays 0 (2027-01-01T23:37:45.245Z)

Token: `0xe84Fa4724624a7Daa8dF23Df3b1D8720ceaf8432`  
SilentBounty: `0x604da29974Efdaa75e136cB36fA8916c2F318693`

| Step | Who | OK | Time (ms) | Gas | Proof |
|---|---|---|---|---|---|
| 2. Company approves SilentBounty as operator | company | yes | 1917 | 29033 | [tx](https://testnet.bscscan.com/tx/0x99f6fb786bcde599154adeea03cd49816d952517c3265a2d8fcc3a3adbfdfadf) |
| 3a. Encrypt reward table + deposit in the client | company | yes | 9596 | - | 5 ciphertext handles |
| 3b. Company creates program and locks the deposit | company | yes | 1813 | 1127043 | [tx](https://testnet.bscscan.com/tx/0xd189ddd2e78ca6c5a68787228f81477c6b6bf4296c4d309d38ca174f6b6ef1c4) |
| 3c. Company decrypts its pool | company | yes | 6662 | - | 0 cTUSD |
| 4. Researcher submits report hash | researcher | yes | 2146 | 148372 | [tx](https://testnet.bscscan.com/tx/0x4f3ed41fcc41a1512b4758cc6372e0104f316ecf7a08cb033790f118aacfd66b) |
| 5a. Encrypt severity HIGH in the client | company | yes | 7547 | - | 1 ciphertext handle |
| 5b. Company accepts report, severity encrypted (HIGH) | company | yes | 2258 | 618031 | [tx](https://testnet.bscscan.com/tx/0x774c4d5bd3295908c11b3845a89e1415bba041522c283e0f45610c468f5ddc0b) |
| 6a. Researcher decrypts offered reward | researcher | yes | 6455 | - | 0 cTUSD |
| 6b. Researcher confirms and claims | researcher | yes | 2559 | 402352 | [tx](https://testnet.bscscan.com/tx/0xe8e932a4410032551cf99c32161a9b9e5ac52ff3c8ae8366f793a0c59e0c79ee) |
| 7. Researcher decrypts wallet balance | researcher | yes | 7261 | - | 1100 cTUSD |
| 8. Company decrypts remaining pool | company | yes | 3867 | - | 0 cTUSD |
