// Deploy MockUSDG + WarrantyVault to Arbitrum Sepolia (chain 421614).
// Key is read from a local file (never printed, never committed).
// Usage: KEY_FILE=~/workspace/agent-wallet-testnet/key.txt node scripts/deploy.js
const fs = require("fs"), os = require("os"), path = require("path");
const { ethers } = require("ethers");
const { compile } = require("./compile");

(async () => {
  const rpc = process.env.RPC || "https://sepolia-rollup.arbitrum.io/rpc";
  const keyFile = (process.env.KEY_FILE || "~/workspace/agent-wallet-testnet/key.txt")
    .replace(/^~/, os.homedir());
  const provider = new ethers.JsonRpcProvider(rpc);
  const net = await provider.getNetwork();
  if (net.chainId !== 421614n) throw new Error("expected Arbitrum Sepolia 421614, got " + net.chainId);
  const wallet = new ethers.Wallet(fs.readFileSync(keyFile, "utf8").trim(), provider);
  const balance = await provider.getBalance(wallet.address);
  console.log("deployer", wallet.address, "balance ETH", ethers.formatEther(balance));
  if (balance === 0n) throw new Error("deployer has 0 Arbitrum Sepolia ETH — claim a free faucet first");

  const art = compile();
  const usdg = await new ethers.ContractFactory(art.MockUSDG.abi, art.MockUSDG.bytecode, wallet).deploy();
  await usdg.waitForDeployment();
  const vault = await new ethers.ContractFactory(art.WarrantyVault.abi, art.WarrantyVault.bytecode, wallet)
    .deploy(await usdg.getAddress());
  await vault.waitForDeployment();
  const out = { chainId: 421614, mockUSDG: await usdg.getAddress(),
    warrantyVault: await vault.getAddress(), deployer: wallet.address,
    deployedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(__dirname, "..", "deployment.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})().catch(e => { console.error(e.message); process.exit(1); });
