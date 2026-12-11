# WarrantyVault

**Warranty passports with SLA-backed USDG claim escrow on Arbitrum.**

A warranty is only a promise — until the money is locked. Small electronics
repair shops issue warranties every day, but customers have no way to verify
coverage and no remedy when a shop ignores a claim. WarrantyVault fixes both:

1. **Issue** — the shop registers a warranty (keccak256 hash of the device
   serial, customer, expiry, response SLA) and locks the claim amount in
   USDG inside the vault.
2. **Verify** — anyone can check coverage by serial hash, no account needed.
   Raw serials never go on-chain.
3. **Claim** — the customer files a claim anchored by an evidence hash
   (photo/receipt stays off-chain). The shop's SLA clock starts.
4. **Resolve** — the shop approves (customer paid), rejects (a named neutral
   arbiter decides), or stays silent past its own SLA — in which case
   **anyone can trigger automatic payout** to the customer.
5. **Reclaim** — if no claim is filed by expiry + 7-day grace, the shop
   reclaims its deposit. Honest shops get their capital back.

Shop reputation (issued / claims / approved / SLA timeouts / disputes) is
tracked on-chain, so a shop's warranty becomes a verifiable track record,
not marketing copy.

## Why Arbitrum + USDG

- Sub-cent fees make per-warranty escrow viable for a $20–$100 claim.
- USDG (Paxos) gives shops and customers a stable unit they already price in.
- On Arbitrum One the vault deploys against real USDG unchanged; on
  Arbitrum Sepolia it uses `MockUSDG` (6 decimals, capped faucet).

## Safety design

- Deposits verified by balance delta — fee-on-transfer tokens cannot
  under-collateralise a warranty.
- Checks-effects-interactions + reentrancy guard on every payout path.
- The owner can pause **new registrations only**; claims, payouts and
  reclaims can never be paused, so locked funds are never hostage.
- Arbiter must differ from both shop and customer; SLA bounded 1h–30d;
  one live warranty per serial.

## Run it

```bash
npm install
npm test            # 17 checks: issue/verify/claim/approve/reject/dispute/
                    # timeout auto-payout/reclaim/pause + revert paths
npm run compile     # solc 0.8.28, optimizer 200 runs
KEY_FILE=/path/to/testnet-key.txt npm run deploy:sepolia   # Arbitrum Sepolia 421614
```

Open `index.html` for the interactive demo (simulates the exact contract
state machine locally; on-chain addresses are added after deployment).

## Status

- ✅ Contracts + 17 passing tests (local EVM)
- ✅ Interactive demo page
- ⏳ Arbitrum Sepolia deployment — deployer wallet needs free faucet ETH
  (script ready, one command)
- 🎯 Built for Arbitrum Open House São Paulo (HackQuest): Promising
  Products / Overall. Submission window 8 Feb – 1 Mar 2027.

## Roadmap

- Shop dashboard + QR warranty passport for customers
- Partial-claim amounts and repair-vs-replace options
- Arbiter marketplace with staked arbiters
- Mainnet USDG deployment with per-shop fee tiers
