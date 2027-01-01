import fhevmPlugin from '@fhevm/hardhat-plugin-v3';
import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { configVariable, defineConfig } from 'hardhat/config';

import templateTasks from './tasks/index.js';

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin, templateTasks],
  solidity: {
    profiles: {
      default: {
        version: '0.8.27',
      },
      production: {
        version: '0.8.27',
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: 'edr-simulated',
      chainType: 'l1',
    },
    localhost: {
      type: 'http',
      chainType: 'l1',
      chainId: 31337,
      url: 'http://127.0.0.1:8545',
    },
    // BNB Smart Chain testnet (chain id 97). Zama's coprocessor is live here.
    // Keys are read from Hardhat's encrypted keystore or environment variables, never from this file.
    bscTestnet: {
      type: 'http',
      chainType: 'l1',
      chainId: 97,
      url: 'https://bsc-testnet-rpc.publicnode.com',
      accounts: [configVariable('COMPANY_PRIVATE_KEY'), configVariable('RESEARCHER_PRIVATE_KEY')],
      // BSC needs a real tip; some public nodes suggest ~0 and the tx is rejected as underpriced.
      gasPrice: 1_000_000_000, // 1 gwei
      ignition: { maxFeePerGas: 1_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n },
    },
    sepolia: {
      type: 'http',
      chainType: 'l1',
      chainId: 11155111,
      url: configVariable('SEPOLIA_RPC_URL'),
      accounts: [configVariable('SEPOLIA_PRIVATE_KEY')],
    },
  },
  verify: {
    etherscan: {
      apiKey: configVariable('ETHERSCAN_API_KEY'),
    },
  },
});
