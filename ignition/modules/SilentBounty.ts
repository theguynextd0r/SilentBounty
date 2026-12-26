import { buildModule } from '@nomicfoundation/hardhat-ignition/modules';

// withdrawDelay: public notice period before a company can take unused money back.
// 600 s (10 min) on testnet so the demo can show it; use days or weeks on mainnet.
export default buildModule('SilentBountyModule', (m) => {
  const withdrawDelay = m.getParameter('withdrawDelay', 600n);
  const token = m.contract('ConfidentialTestUSD');
  const bounty = m.contract('SilentBounty', [token, withdrawDelay]);
  return { token, bounty };
});
