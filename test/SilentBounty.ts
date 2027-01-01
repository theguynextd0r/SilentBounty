import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';
import { keccak256, toHex, zeroHash } from 'viem';

const USD = (n: number) => BigInt(n) * 1_000_000n; // 6 decimals
const TIERS = { low: USD(100), medium: USD(500), high: USD(2_000), critical: USD(10_000) };
const SEV = { low: 0, medium: 1, high: 2, critical: 3 };
const WEEK = 7n * 24n * 3600n;
const RESPONSE = 14n * 24n * 3600n; // company has 14 days to answer

void describe('SilentBounty', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [company, researcher, stranger, accountant] = await viem.getWalletClients();
  const testClient = await viem.getTestClient();

  async function deploy() {
    const token = await viem.deployContract('ConfidentialTestUSD');
    const bounty = await viem.deployContract('SilentBounty', [token.address, WEEK, RESPONSE]);
    return { token, bounty };
  }

  async function balanceOf(token: any, who: any) {
    const h = await token.read.confidentialBalanceOf([who.account.address]);
    if (h === zeroHash) return 0n;
    return fhevm.helpers.decryptUint64({
      euint64: h,
      contractAddress: token.address,
      userAddress: who.account.address,
    });
  }

  /** company gets faucet money, approves bounty as operator, creates program with deposit */
  async function setupProgram(deposit = USD(10_000), faucets = 1) {
    const { token, bounty } = await deploy();
    for (let i = 0; i < faucets; i++) {
      if (i > 0) {
        await testClient.increaseTime({ seconds: 3601 });
        await testClient.mine({ blocks: 1 });
      }
      await token.write.faucet({ account: company.account });
    }
    await token.write.setOperator([bounty.address, 2 ** 47], { account: company.account });
    // Five values under ONE input proof (the contract takes five encrypted arguments).
    const enc = await fhevm.client.encryptValues({
      values: [TIERS.low, TIERS.medium, TIERS.high, TIERS.critical, deposit].map((value) => ({
        type: 'euint64',
        value,
      })),
      contractAddress: bounty.address,
      userAddress: company.account.address,
    });
    await bounty.write.createProgram(['Acme Wallet', ...enc.encryptedValues, enc.inputProof] as any, {
      account: company.account,
    });
    return { token, bounty };
  }

  async function submit(bounty: any, text = 'reentrancy in withdraw()') {
    await bounty.write.submitReport([0n, keccak256(toHex(text))], { account: researcher.account });
    return (await bounty.read.reportCount()) - 1n;
  }

  async function accept(bounty: any, reportId: bigint, severity: number) {
    const enc = await fhevm.helpers.encryptUint8({
      value: severity,
      contractAddress: bounty.address,
      userAddress: company.account.address,
    });
    await bounty.write.acceptReport([reportId, enc.externalEuint8, enc.inputProof], { account: company.account });
  }

  async function poolOf(bounty: any) {
    const [pool] = await bounty.read.getProgramSecrets([0n]);
    return fhevm.helpers.decryptUint64({
      euint64: pool,
      contractAddress: bounty.address,
      userAddress: company.account.address,
    });
  }

  async function rewardOf(bounty: any, reportId: bigint, who: any) {
    const r = await bounty.read.getReport([reportId]);
    return fhevm.helpers.decryptUint64({
      euint64: r[5],
      contractAddress: bounty.address,
      userAddress: who.account.address,
    });
  }

  // ---------------------------------------------------------------- happy path

  void it('locks the deposit in the pool (company sees 10,000; company wallet drops to 0)', async () => {
    const { token, bounty } = await setupProgram();
    assert.equal(await poolOf(bounty), USD(10_000));
    assert.equal(await balanceOf(token, company), 0n);
  });

  void it('full flow: submit -> accept HIGH (encrypted) -> researcher claims 2,000', async () => {
    const { token, bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.high);
    assert.equal(await rewardOf(bounty, id, researcher), TIERS.high);
    assert.equal(await poolOf(bounty), USD(10_000) - TIERS.high);
    await bounty.write.claim([id], { account: researcher.account });
    assert.equal(await balanceOf(token, researcher), TIERS.high);
    const r = await bounty.read.getReport([id]);
    assert.equal(r[3], 4); // Paid
  });

  void it('each severity maps to its encrypted tier', async () => {
    const { bounty } = await setupProgram(USD(20_000), 2);
    for (const [name, sev] of Object.entries(SEV)) {
      const id = await submit(bounty, name);
      await accept(bounty, id, sev);
      assert.equal(await rewardOf(bounty, id, researcher), TIERS[name as keyof typeof TIERS]);
    }
  });

  // ------------------------------------------------------------- fail closed

  void it('fail closed: reward bigger than the pool becomes 0 (no overdraft, no revert)', async () => {
    const { bounty } = await setupProgram(USD(1_000)); // pool smaller than CRITICAL
    const id = await submit(bounty);
    await accept(bounty, id, SEV.critical);
    assert.equal(await rewardOf(bounty, id, researcher), 0n);
    assert.equal(await poolOf(bounty), USD(1_000));
  });

  void it('fail closed: depositing more than the company owns moves 0', async () => {
    const { token, bounty } = await setupProgram(USD(50_000)); // faucet gave only 10,000
    assert.equal(await poolOf(bounty), 0n);
    assert.equal(await balanceOf(token, company), USD(10_000));
  });

  void it('only the researcher can claim; nothing moves until they do', async () => {
    const { token, bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.low);
    await assert.rejects(bounty.write.claim([id], { account: stranger.account }));
    await assert.rejects(bounty.write.claim([id], { account: company.account }));
    assert.equal(await balanceOf(token, researcher), 0n);
  });

  void it('cannot claim twice', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.low);
    await bounty.write.claim([id], { account: researcher.account });
    await assert.rejects(bounty.write.claim([id], { account: researcher.account }));
  });

  void it('only the company can accept or reject', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    const enc = await fhevm.helpers.encryptUint8({
      value: 3,
      contractAddress: bounty.address,
      userAddress: stranger.account.address,
    });
    await assert.rejects(
      bounty.write.acceptReport([id, enc.externalEuint8, enc.inputProof], { account: stranger.account }),
    );
    await assert.rejects(bounty.write.rejectReport([id, zeroHash], { account: researcher.account }));
  });

  void it('company cannot withdraw while a report is open, or before the notice period', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    await assert.rejects(bounty.write.withdraw([0n], { account: company.account })); // not closing
    await bounty.write.closeProgram([0n], { account: company.account });
    await testClient.increaseTime({ seconds: Number(WEEK) + 1 });
    await testClient.mine({ blocks: 1 });
    await assert.rejects(bounty.write.withdraw([0n], { account: company.account })); // report still open
    await bounty.write.rejectReport([id, zeroHash], { account: company.account });
    await bounty.write.withdraw([0n], { account: company.account });
  });

  void it('withdraw too early fails; after the delay the company gets the rest back', async () => {
    const { token, bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.medium);
    await bounty.write.claim([id], { account: researcher.account });
    await bounty.write.closeProgram([0n], { account: company.account });
    await assert.rejects(bounty.write.withdraw([0n], { account: company.account }));
    await testClient.increaseTime({ seconds: Number(WEEK) + 1 });
    await testClient.mine({ blocks: 1 });
    await bounty.write.withdraw([0n], { account: company.account });
    assert.equal(await balanceOf(token, company), USD(10_000) - TIERS.medium);
  });

  void it('closed program accepts no new reports', async () => {
    const { bounty } = await setupProgram();
    await bounty.write.closeProgram([0n], { account: company.account });
    await assert.rejects(submit(bounty));
  });

  void it('faucet has a 1-hour cooldown', async () => {
    const { token } = await deploy();
    await token.write.faucet({ account: stranger.account });
    await assert.rejects(token.write.faucet({ account: stranger.account }));
  });

  void it('rejects an empty report hash', async () => {
    const { bounty } = await setupProgram();
    await assert.rejects(bounty.write.submitReport([0n, zeroHash], { account: researcher.account }));
  });

  // ----------------------------------------------------------- silence pays

  void it('silence pays: after the response window the researcher claims the LOW tier', async () => {
    const { token, bounty } = await setupProgram();
    const id = await submit(bounty);
    await assert.rejects(bounty.write.claimUnanswered([id], { account: researcher.account })); // too early
    await testClient.increaseTime({ seconds: Number(RESPONSE) + 1 });
    await testClient.mine({ blocks: 1 });
    await assert.rejects(bounty.write.claimUnanswered([id], { account: stranger.account })); // not the researcher
    await bounty.write.claimUnanswered([id], { account: researcher.account });
    assert.equal(await balanceOf(token, researcher), TIERS.low);
    assert.equal(await poolOf(bounty), USD(10_000) - TIERS.low);
    const r = await bounty.read.getReport([id]);
    assert.equal(r[3], 4); // Paid
    await assert.rejects(bounty.write.claimUnanswered([id], { account: researcher.account })); // only once
  });

  void it('silence pays is off once the company answers', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    await bounty.write.rejectReport([id, zeroHash], { account: company.account });
    await testClient.increaseTime({ seconds: Number(RESPONSE) + 1 });
    await testClient.mine({ blocks: 1 });
    await assert.rejects(bounty.write.claimUnanswered([id], { account: researcher.account }));
  });

  void it('silence pays fails closed: an empty pool pays 0 and settles the report', async () => {
    const { token, bounty } = await setupProgram(USD(50_000)); // deposit fails closed -> pool 0
    const id = await submit(bounty);
    await testClient.increaseTime({ seconds: Number(RESPONSE) + 1 });
    await testClient.mine({ blocks: 1 });
    await bounty.write.claimUnanswered([id], { account: researcher.account });
    assert.equal(await balanceOf(token, researcher), 0n);
    const [, , , openReports] = await bounty.read.getProgram([0n]);
    assert.equal(openReports, 0);
  });

  void it('rejects the same report hash twice on one program', async () => {
    const { bounty } = await setupProgram();
    await submit(bounty, 'same text');
    await assert.rejects(submit(bounty, 'same text'));
  });

  // ----------------------------------------------------------------- privacy

  void it('privacy: a stranger cannot decrypt the reward, pool or tiers', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.critical);
    await assert.rejects(rewardOf(bounty, id, stranger));
    const [pool, low] = await bounty.read.getProgramSecrets([0n]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: pool,
        contractAddress: bounty.address,
        userAddress: stranger.account.address,
      }),
    );
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: low,
        contractAddress: bounty.address,
        userAddress: researcher.account.address,
      }),
    );
  });

  void it('privacy: researcher can share ONE reward with an accountant; nobody else gains access', async () => {
    const { bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.high);
    await assert.rejects(rewardOf(bounty, id, accountant));
    await assert.rejects(bounty.write.shareReward([id, accountant.account.address], { account: stranger.account }));
    await bounty.write.shareReward([id, accountant.account.address], { account: researcher.account });
    assert.equal(await rewardOf(bounty, id, accountant), TIERS.high);
    await assert.rejects(rewardOf(bounty, id, stranger));
  });

  void it('privacy: the token transfer event carries only an encrypted handle', async () => {
    const { token, bounty } = await setupProgram();
    const id = await submit(bounty);
    await accept(bounty, id, SEV.high);
    const hash = await bounty.write.claim([id], { account: researcher.account });
    const pc = await viem.getPublicClient();
    const receipt = await pc.getTransactionReceipt({ hash });
    const fromToken = receipt.logs.filter((l) => l.address.toLowerCase() === token.address.toLowerCase());
    assert.ok(fromToken.length > 0);
    for (const log of fromToken) {
      // The data and topics never contain the plain number 2,000,000,000 (2,000 cTUSD).
      const plain = TIERS.high.toString(16).padStart(64, '0');
      assert.ok(!log.data.includes(plain));
      for (const t of log.topics) assert.ok(!t.includes(plain));
    }
  });
});
