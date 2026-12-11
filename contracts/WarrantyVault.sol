// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Minimal ERC-20 interface (USDG on Arbitrum; MockUSDG on testnet).
interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title WarrantyVault — warranty passports with SLA-backed claim escrow
/// @notice A repair shop locks stablecoins (USDG) behind every warranty it
///         issues. The customer can verify the warranty by serial hash with
///         no account. If a claim is filed and the shop ignores it past its
///         own SLA deadline, the locked claim amount is paid to the customer
///         automatically — no support ticket, no trust in the shop's goodwill.
/// @dev    One vault per stablecoin. Deposits are checked by balance delta so
///         fee-on-transfer tokens cannot under-collateralise a warranty.
///         The owner can pause *new* registrations only; claims, payouts and
///         reclaims can never be paused, so funds are never hostage.
contract WarrantyVault {
    enum Status { None, Active, Claimed, Disputed, Paid, Refunded, Reclaimed }

    struct Warranty {
        address shop;
        address customer;
        address arbiter;
        bytes32 serialHash;
        uint256 claimAmount;   // locked in the vault at registration
        uint64  expiresAt;
        uint32  slaSeconds;    // shop response window after a claim
        uint64  claimDeadline; // set when a claim is filed
        bytes32 evidenceHash;  // hash of claim evidence (photo/receipt), off-chain data
        Status  status;
    }

    struct ShopStats {
        uint64 issued;
        uint64 claims;
        uint64 approved;
        uint64 timeouts;  // claims the shop let expire past SLA
        uint64 disputes;
    }

    IERC20 public immutable token;
    address public owner;
    bool public registrationsPaused;
    uint256 public nextId = 1;
    mapping(uint256 => Warranty) public warranties;
    mapping(bytes32 => uint256) public idBySerialHash; // latest warranty for a serial
    mapping(address => ShopStats) public shopStats;

    uint32 public constant MIN_SLA = 1 hours;
    uint32 public constant MAX_SLA = 30 days;
    uint64 public constant RECLAIM_GRACE = 7 days; // after expiry before shop reclaims

    uint256 private _lock = 1;
    modifier nonReentrant() {
        require(_lock == 1, "reentrant");
        _lock = 2; _; _lock = 1;
    }
    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    event WarrantyIssued(uint256 indexed id, address indexed shop, address indexed customer,
        bytes32 serialHash, uint256 claimAmount, uint64 expiresAt, uint32 slaSeconds);
    event ClaimFiled(uint256 indexed id, bytes32 evidenceHash, uint64 claimDeadline);
    event ClaimApproved(uint256 indexed id, uint256 amount);
    event ClaimRejected(uint256 indexed id);
    event ClaimTimedOut(uint256 indexed id, uint256 amount);
    event DisputeResolved(uint256 indexed id, bool paidCustomer, uint256 amount);
    event DepositReclaimed(uint256 indexed id, uint256 amount);
    event RegistrationsPaused(bool paused);

    constructor(address token_) {
        require(token_ != address(0), "token=0");
        token = IERC20(token_);
        owner = msg.sender;
    }

    function setRegistrationsPaused(bool paused) external onlyOwner {
        registrationsPaused = paused;
        emit RegistrationsPaused(paused);
    }

    /// @notice Shop issues a warranty and locks `claimAmount` of USDG.
    /// @param serialHash keccak256 of the device serial (raw serial stays off-chain)
    function issueWarranty(
        address customer, address arbiter, bytes32 serialHash,
        uint256 claimAmount, uint64 expiresAt, uint32 slaSeconds
    ) external nonReentrant returns (uint256 id) {
        require(!registrationsPaused, "paused");
        require(customer != address(0) && customer != msg.sender, "bad customer");
        require(arbiter != address(0) && arbiter != msg.sender && arbiter != customer, "bad arbiter");
        require(serialHash != bytes32(0), "serial=0");
        require(claimAmount > 0, "amount=0");
        require(expiresAt > block.timestamp, "expiry past");
        require(slaSeconds >= MIN_SLA && slaSeconds <= MAX_SLA, "bad sla");
        uint256 existing = idBySerialHash[serialHash];
        if (existing != 0) {
            Status s = warranties[existing].status;
            require(s == Status.Paid || s == Status.Refunded || s == Status.Reclaimed,
                "serial already covered");
        }
        uint256 before = token.balanceOf(address(this));
        require(token.transferFrom(msg.sender, address(this), claimAmount), "transfer failed");
        require(token.balanceOf(address(this)) - before == claimAmount, "fee-on-transfer unsupported");

        id = nextId++;
        warranties[id] = Warranty(msg.sender, customer, arbiter, serialHash,
            claimAmount, expiresAt, slaSeconds, 0, bytes32(0), Status.Active);
        idBySerialHash[serialHash] = id;
        shopStats[msg.sender].issued++;
        emit WarrantyIssued(id, msg.sender, customer, serialHash, claimAmount, expiresAt, slaSeconds);
    }

    /// @notice Customer files a claim before expiry. Starts the shop's SLA clock.
    function fileClaim(uint256 id, bytes32 evidenceHash) external {
        Warranty storage w = warranties[id];
        require(w.status == Status.Active, "not active");
        require(msg.sender == w.customer, "not customer");
        require(block.timestamp <= w.expiresAt, "warranty expired");
        require(evidenceHash != bytes32(0), "evidence=0");
        w.status = Status.Claimed;
        w.evidenceHash = evidenceHash;
        w.claimDeadline = uint64(block.timestamp) + w.slaSeconds;
        shopStats[w.shop].claims++;
        emit ClaimFiled(id, evidenceHash, w.claimDeadline);
    }

    /// @notice Shop approves within SLA: customer is paid the locked amount.
    function approveClaim(uint256 id) external nonReentrant {
        Warranty storage w = warranties[id];
        require(w.status == Status.Claimed, "not claimed");
        require(msg.sender == w.shop, "not shop");
        require(block.timestamp <= w.claimDeadline, "sla passed");
        w.status = Status.Paid;
        shopStats[w.shop].approved++;
        _pay(w.customer, w.claimAmount);
        emit ClaimApproved(id, w.claimAmount);
    }

    /// @notice Shop rejects within SLA: moves to dispute for the named arbiter.
    function rejectClaim(uint256 id) external {
        Warranty storage w = warranties[id];
        require(w.status == Status.Claimed, "not claimed");
        require(msg.sender == w.shop, "not shop");
        require(block.timestamp <= w.claimDeadline, "sla passed");
        w.status = Status.Disputed;
        shopStats[w.shop].disputes++;
        emit ClaimRejected(id);
    }

    /// @notice Shop stayed silent past its SLA: anyone can trigger auto-payout.
    function claimTimeout(uint256 id) external nonReentrant {
        Warranty storage w = warranties[id];
        require(w.status == Status.Claimed, "not claimed");
        require(block.timestamp > w.claimDeadline, "sla not passed");
        w.status = Status.Paid;
        shopStats[w.shop].timeouts++;
        _pay(w.customer, w.claimAmount);
        emit ClaimTimedOut(id, w.claimAmount);
    }

    /// @notice Arbiter settles a disputed claim: pay customer or refund shop.
    function resolveDispute(uint256 id, bool payCustomer) external nonReentrant {
        Warranty storage w = warranties[id];
        require(w.status == Status.Disputed, "not disputed");
        require(msg.sender == w.arbiter, "not arbiter");
        if (payCustomer) {
            w.status = Status.Paid;
            _pay(w.customer, w.claimAmount);
        } else {
            w.status = Status.Refunded;
            _pay(w.shop, w.claimAmount);
        }
        emit DisputeResolved(id, payCustomer, w.claimAmount);
    }

    /// @notice No claim by expiry + grace: shop reclaims its locked deposit.
    function reclaimDeposit(uint256 id) external nonReentrant {
        Warranty storage w = warranties[id];
        require(w.status == Status.Active, "not active");
        require(msg.sender == w.shop, "not shop");
        require(block.timestamp > uint256(w.expiresAt) + RECLAIM_GRACE, "too early");
        w.status = Status.Reclaimed;
        _pay(w.shop, w.claimAmount);
        emit DepositReclaimed(id, w.claimAmount);
    }

    /// @notice Public verification: is this serial covered, by whom, until when?
    function verifySerial(bytes32 serialHash) external view returns (
        uint256 id, address shop, uint256 claimAmount, uint64 expiresAt, Status status
    ) {
        id = idBySerialHash[serialHash];
        if (id == 0) return (0, address(0), 0, 0, Status.None);
        Warranty storage w = warranties[id];
        return (id, w.shop, w.claimAmount, w.expiresAt, w.status);
    }

    function _pay(address to, uint256 amount) internal {
        require(token.transfer(to, amount), "payout failed");
    }
}
