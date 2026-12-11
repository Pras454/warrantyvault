const assert = require("assert");
const ganache = require("ganache");
const { ethers } = require("ethers");
const { compile } = require("../scripts/compile");

(async () => {
  const provider = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true } }));
  const [owner, shop, customer, arbiter, stranger] = await Promise.all(
    [0,1,2,3,4].map(i => provider.getSigner(i)));
  const art = compile();
  const usdg = await new ethers.ContractFactory(art.MockUSDG.abi, art.MockUSDG.bytecode, owner).deploy();
  const vault = await new ethers.ContractFactory(art.WarrantyVault.abi, art.WarrantyVault.bytecode, owner)
    .deploy(await usdg.getAddress());
  const DAY = 86400, now = async () => (await provider.getBlock("latest")).timestamp;
  const warp = async s => { await provider.send("evm_increaseTime", [s]); await provider.send("evm_mine", []); };
  const G = { gasLimit: 300000 }; // bypass estimateGas: ganache estimates at wall-clock time
  const serial = ethers.keccak256(ethers.toUtf8Bytes("SN-DEMO-001"));
  let passed = 0; const ok = (name, cond) => { assert(cond, name); console.log("PASS", name); passed++; };
  const reverts = async (name, p) => { try { const tx = await p; if (tx && tx.wait) await tx.wait(); } catch { return ok(name, true); } assert.fail(name + " should revert"); };

  await usdg.connect(shop).faucet(1000e6);
  await usdg.connect(shop).approve(await vault.getAddress(), 1000e6);

  // issue + verify
  const expiry = (await now()) + 180 * DAY;
  await vault.connect(shop).issueWarranty(customer.address, arbiter.address, serial, 50e6, expiry, 3 * DAY);
  let v = await vault.verifySerial(serial);
  ok("verifySerial finds active warranty", v[0] === 1n && v[1] === shop.address && v[2] === 50_000000n && Number(v[4]) === 1);
  ok("deposit locked in vault", (await usdg.balanceOf(await vault.getAddress())) === 50_000000n);
  await reverts("duplicate live serial rejected",
    vault.connect(shop).issueWarranty(customer.address, arbiter.address, serial, 10e6, expiry, 3 * DAY));
  await reverts("arbiter == shop rejected",
    vault.connect(shop).issueWarranty(customer.address, shop.address, ethers.keccak256(ethers.toUtf8Bytes("X")), 10e6, expiry, 3 * DAY));
  await reverts("SLA below minimum rejected",
    vault.connect(shop).issueWarranty(customer.address, arbiter.address, ethers.keccak256(ethers.toUtf8Bytes("Y")), 10e6, expiry, 60));

  // claim -> shop silent -> timeout auto-payout (triggered by a stranger)
  await reverts("stranger cannot file claim", vault.connect(stranger).fileClaim(1, ethers.keccak256(ethers.toUtf8Bytes("ev"))));
  await vault.connect(customer).fileClaim(1, ethers.keccak256(ethers.toUtf8Bytes("photo-of-broken-screen")));
  await reverts("timeout before SLA rejected", vault.connect(stranger).claimTimeout(1, G));
  await warp(3 * DAY + 10);
  await reverts("late approval rejected", vault.connect(shop).approveClaim(1, G));
  const balBefore = await usdg.balanceOf(customer.address);
  await vault.connect(stranger).claimTimeout(1, G);
  ok("SLA timeout pays customer exactly 50 USDG", (await usdg.balanceOf(customer.address)) - balBefore === 50_000000n);
  let stats = await vault.shopStats(shop.address);
  ok("shop stats record timeout", stats.issued === 1n && stats.claims === 1n && stats.timeouts === 1n);

  // claim -> approve in time
  const s2 = ethers.keccak256(ethers.toUtf8Bytes("SN-DEMO-002"));
  await vault.connect(shop).issueWarranty(customer.address, arbiter.address, s2, 30e6, (await now()) + 90 * DAY, DAY);
  await vault.connect(customer).fileClaim(2, ethers.keccak256(ethers.toUtf8Bytes("ev2")));
  await vault.connect(shop).approveClaim(2);
  ok("approved claim pays customer", (await usdg.balanceOf(customer.address)) === 80_000000n);

  // claim -> reject -> arbiter refunds shop
  const s3 = ethers.keccak256(ethers.toUtf8Bytes("SN-DEMO-003"));
  await vault.connect(shop).issueWarranty(customer.address, arbiter.address, s3, 20e6, (await now()) + 90 * DAY, DAY);
  await vault.connect(customer).fileClaim(3, ethers.keccak256(ethers.toUtf8Bytes("ev3")));
  await vault.connect(shop).rejectClaim(3);
  await reverts("non-arbiter cannot resolve", vault.connect(shop).resolveDispute(3, false));
  const shopBefore = await usdg.balanceOf(shop.address);
  await vault.connect(arbiter).resolveDispute(3, false);
  ok("arbiter refund returns deposit to shop", (await usdg.balanceOf(shop.address)) - shopBefore === 20_000000n);

  // no claim -> reclaim after expiry + grace; expired claim rejected
  const s4 = ethers.keccak256(ethers.toUtf8Bytes("SN-DEMO-004"));
  await vault.connect(shop).issueWarranty(customer.address, arbiter.address, s4, 10e6, (await now()) + 10 * DAY, DAY);
  await reverts("reclaim too early rejected", vault.connect(shop).reclaimDeposit(4, G));
  await warp(18 * DAY);
  await reverts("claim after expiry rejected", vault.connect(customer).fileClaim(4, ethers.keccak256(ethers.toUtf8Bytes("ev4")), G));
  await vault.connect(shop).reclaimDeposit(4, G);
  ok("deposit reclaimed after expiry+grace", (await usdg.balanceOf(await vault.getAddress())) === 0n);

  // pause blocks new registrations but never payouts
  await vault.connect(owner).setRegistrationsPaused(true);
  await reverts("paused registrations rejected",
    vault.connect(shop).issueWarranty(customer.address, arbiter.address, ethers.keccak256(ethers.toUtf8Bytes("Z")), 5e6, (await now()) + DAY, DAY));

  console.log(`\n${passed} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
