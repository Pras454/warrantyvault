# HackQuest submission draft — Arbitrum Open House São Paulo

Submit only inside the window: **8 Feb 2027 03:01 – 1 Mar 2027 02:59**
(page timezone; = 1 Mar 2027 09:59 WIB). Reward announcement 8 Mar 2027.
Before submitting: deploy to Arbitrum Sepolia, paste contract addresses +
demo tx hashes below, upload the English demo video, re-verify rules live.

- **Project name:** WarrantyVault
- **Tagline:** Warranty passports with SLA-backed USDG claim escrow on Arbitrum
- **Track:** Promising Products (also eligible for Overall)
- **Repo:** (GitHub Pras454 — fill after push)
- **Demo:** index.html (GitHub Pages — fill after push)
- **Video:** docs/demo.mp4 (English narration)
- **Contracts (Arbitrum Sepolia 421614):** MockUSDG `TBD`, WarrantyVault `TBD`
- **Deployer:** 0x475179ead37938c0b3201FB7399cd39ad761Fbf9 (agent testnet wallet)

## Description (paste-ready)

Small repair shops sell warranties as promises. Customers can't verify
coverage, and when a claim is ignored there is no remedy. WarrantyVault
locks USDG behind every warranty at issuance: coverage is publicly
verifiable by serial hash, claims start the shop's own SLA clock, and if
the shop stays silent past that SLA the customer is paid automatically.
Rejections go to a named neutral arbiter; unclaimed deposits return to the
shop after expiry. On-chain shop stats (issued/approved/timeouts) turn
warranties into verifiable reputation. Built with Solidity on Arbitrum
Sepolia with a USDG-denominated escrow; 17 automated tests cover every
payout path and revert condition.

## Judging-criteria mapping

- Smart contract quality: CEI + reentrancy guard, balance-delta deposit
  check, pause that can never trap funds, bounded SLA, distinct arbiter.
- Product-market fit: repair/retail shops in LatAm already sell warranties;
  escrow makes the promise credible and differentiates honest shops.
- Innovation: SLA-timeout auto-payout — silence itself settles the claim.
- Real problem: unverifiable warranties and ignored claims.
- USDG integration: claim escrow denominated in USDG by design.

## Prize terms (from official T&C, read before accepting)

Overall 55,000 USDG (30k/15k/10k), Promising Products 15,000 USDG
(7k/5k/3k), milestone grants up to 30,000 USDG. At least 1 of 3 prizes
reserved for Robinhood Chain and 1 for Arbitrum. Prizes are subject to a
grant agreement with development milestones and Arbitrum exclusivity;
50% on winning + agreement. Paid in USDG on Arbitrum One to the wallet
given at registration — confirm that wallet is Bagus's own before winning,
never the agent testnet wallet.
