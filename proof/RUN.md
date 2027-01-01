# Testnet run (2027-01-01T18:39:56.854Z)

Token: `0xA1dFCefd0B9c7A45F55e04B01013C5cf413d9eEB`  
SilentBounty: `0x14391995f06FF1824cC9400DeD11840efd29aF90`

| Step | Who | OK | Time (ms) | Gas | Proof |
|---|---|---|---|---|---|
| 2. Company approves SilentBounty as operator | company | yes | 2049 | 29033 | [tx](https://testnet.bscscan.com/tx/0xbda4b7ccc12a494b267afe8e154a168205673d56b1cee42467f4b4fdf3a35f40) |
| 3a. Encrypt reward table + deposit in the client | company | yes | 12597 | - | 5 ciphertext handles |
| 3b. Company creates program and locks the deposit | company | yes | 1667 | 1169756 | [tx](https://testnet.bscscan.com/tx/0xf582461fcd924ab0cca932700393672f72c1438bf4c86227fcdf9ad08e26e9c2) |
| 3c. Company decrypts its pool | company | yes | 9026 | - | 10000 cTUSD |
| 4. Researcher submits report hash | researcher | yes | 2247 | 123037 | [tx](https://testnet.bscscan.com/tx/0x2a40b0497e2936eff1e06c19f4af06b82d7a2ac6c4b65a1164aed947898fd22c) |
| 5a. Encrypt severity HIGH in the client | company | yes | 10609 | - | 1 ciphertext handle |
| 5b. Company accepts report, severity encrypted (HIGH) | company | yes | 2198 | 618079 | [tx](https://testnet.bscscan.com/tx/0x336358919e6d52b7805d02f9f394af1948293a13f3026f8c16ebd3f39ad595f6) |
| 6a. Researcher decrypts offered reward | researcher | yes | 8861 | - | 2000 cTUSD |
| 6b. Researcher confirms and claims | researcher | yes | 2491 | 427763 | [tx](https://testnet.bscscan.com/tx/0xc97041e70d3ddd843d5fcda28ac37b6c37119d4a886f0c26230ed1a89e1c5646) |
| 7. Researcher decrypts wallet balance | researcher | yes | 7571 | - | 2000 cTUSD |
| 8. Company decrypts remaining pool | company | yes | 3356 | - | 8000 cTUSD |
