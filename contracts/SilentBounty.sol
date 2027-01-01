// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint8, euint64, externalEuint8, externalEuint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IConfidentialToken {
    function confidentialTransfer(address to, euint64 amount) external returns (euint64);
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64);
}

/// @title SilentBounty
/// @notice Bug bounties where the reward money is locked up front and every amount stays encrypted.
///
/// What stays ENCRYPTED (FHE):
///   - reward table per severity        -> only the company can decrypt
///   - pool balance                     -> only the company can decrypt
///   - severity the company assigns     -> company + researcher
///   - reward paid for each report      -> company + researcher (+ anyone the researcher shares with)
/// What stays PUBLIC:
///   - company and researcher addresses, program name, report hashes, report status, timestamps.
///
/// Safety rules (fail closed):
///   - A reward larger than the pool becomes 0 instead of overdrawing (no revert, so nothing leaks).
///   - Money only moves to a researcher when the researcher calls claim() themselves.
///   - The company cannot withdraw while any report is open, and only after a public notice delay.
///   - Silence pays: if the company does not answer a report within `responseWindow`, the researcher can
///     claim the Low tier themselves. A company cannot dodge paying by ignoring a valid report.
///   - The same report hash cannot be submitted twice to one program.
contract SilentBounty is ZamaMultiChainConfig {
    enum Status {
        None,
        Submitted,
        Accepted,
        Rejected,
        Paid
    }

    struct Program {
        address company;
        string name;
        bool active;
        uint32 openReports;
        uint64 closesAt; // 0 = not closing; otherwise withdraw allowed after this time
        euint64 pool;
        euint64 low;
        euint64 medium;
        euint64 high;
        euint64 critical;
    }

    struct Report {
        uint256 programId;
        address researcher;
        bytes32 reportHash; // hash of the off-chain report; the report itself never goes on chain
        Status status;
        uint64 submittedAt;
        euint64 reward;
    }

    IConfidentialToken public immutable token;
    uint64 public immutable withdrawDelay;
    uint64 public immutable responseWindow;

    mapping(uint256 programId => mapping(bytes32 reportHash => bool)) public reportSeen;

    Program[] private _programs;
    Report[] private _reports;

    event ProgramCreated(uint256 indexed programId, address indexed company, string name);
    event ProgramFunded(uint256 indexed programId);
    event ProgramClosing(uint256 indexed programId, uint64 closesAt);
    event ProgramWithdrawn(uint256 indexed programId);
    event ReportSubmitted(uint256 indexed reportId, uint256 indexed programId, address indexed researcher, bytes32 reportHash);
    event ReportAccepted(uint256 indexed reportId);
    event ReportRejected(uint256 indexed reportId, bytes32 reasonHash);
    event RewardClaimed(uint256 indexed reportId, address indexed researcher);
    event RewardShared(uint256 indexed reportId, address indexed viewer);
    event UnansweredClaimed(uint256 indexed reportId, address indexed researcher);

    error NotCompany();
    error NotResearcher();
    error BadStatus(Status current);
    error ProgramInactive();
    error ReportsStillOpen(uint32 open);
    error NotClosing();
    error TooEarly(uint64 allowedAt);
    error UnknownProgram();
    error UnknownReport();
    error EmptyHash();
    error ZeroAddress();
    error DuplicateReport();

    constructor(IConfidentialToken token_, uint64 withdrawDelay_, uint64 responseWindow_) {
        token = token_;
        withdrawDelay = withdrawDelay_;
        responseWindow = responseWindow_;
    }

    // ============================================================ company

    /// @notice Create a program: encrypted reward table + an encrypted deposit pulled from the company.
    /// @dev The company must first call token.setOperator(address(this), until).
    function createProgram(
        string calldata name,
        externalEuint64 encLow,
        externalEuint64 encMedium,
        externalEuint64 encHigh,
        externalEuint64 encCritical,
        externalEuint64 encDeposit,
        bytes calldata inputProof
    ) external returns (uint256 programId) {
        programId = _programs.length;
        _programs.push();
        Program storage p = _programs[programId];
        p.company = msg.sender;
        p.name = name;
        p.active = true;

        p.low = _keep(FHE.fromExternal(encLow, inputProof), msg.sender);
        p.medium = _keep(FHE.fromExternal(encMedium, inputProof), msg.sender);
        p.high = _keep(FHE.fromExternal(encHigh, inputProof), msg.sender);
        p.critical = _keep(FHE.fromExternal(encCritical, inputProof), msg.sender);

        euint64 received = _pull(msg.sender, FHE.fromExternal(encDeposit, inputProof));
        p.pool = _keep(received, msg.sender);

        emit ProgramCreated(programId, msg.sender, name);
        emit ProgramFunded(programId);
    }

    /// @notice Add more (encrypted) money to the pool.
    function fund(uint256 programId, externalEuint64 encAmount, bytes calldata inputProof) external {
        Program storage p = _program(programId);
        if (msg.sender != p.company) revert NotCompany();
        if (!p.active) revert ProgramInactive();
        euint64 received = _pull(msg.sender, FHE.fromExternal(encAmount, inputProof));
        p.pool = _keep(FHE.add(p.pool, received), msg.sender);
        emit ProgramFunded(programId);
    }

    /// @notice Accept a report with an ENCRYPTED severity (0 low, 1 medium, 2 high, 3 critical).
    /// The matching reward is reserved from the pool. If the pool is too small the reward is 0.
    function acceptReport(uint256 reportId, externalEuint8 encSeverity, bytes calldata inputProof) external {
        Report storage r = _report(reportId);
        Program storage p = _programs[r.programId];
        if (msg.sender != p.company) revert NotCompany();
        if (r.status != Status.Submitted) revert BadStatus(r.status);

        euint8 sev = FHE.fromExternal(encSeverity, inputProof);
        euint64 tier = FHE.select(
            FHE.eq(sev, uint8(3)),
            p.critical,
            FHE.select(FHE.eq(sev, uint8(2)), p.high, FHE.select(FHE.eq(sev, uint8(1)), p.medium, p.low))
        );

        ebool enough = FHE.le(tier, p.pool);
        euint64 reward = FHE.select(enough, tier, FHE.asEuint64(0));
        p.pool = _keep(FHE.sub(p.pool, reward), p.company);

        r.reward = _keep(reward, p.company);
        FHE.allow(r.reward, r.researcher);
        r.status = Status.Accepted;
        emit ReportAccepted(reportId);
    }

    /// @notice Reject a report (e.g. duplicate or out of scope). `reasonHash` points to an off-chain note.
    function rejectReport(uint256 reportId, bytes32 reasonHash) external {
        Report storage r = _report(reportId);
        Program storage p = _programs[r.programId];
        if (msg.sender != p.company) revert NotCompany();
        if (r.status != Status.Submitted) revert BadStatus(r.status);
        r.status = Status.Rejected;
        p.openReports -= 1;
        emit ReportRejected(reportId, reasonHash);
    }

    /// @notice Start closing: no new reports; withdraw possible after `withdrawDelay` if nothing is open.
    function closeProgram(uint256 programId) external {
        Program storage p = _program(programId);
        if (msg.sender != p.company) revert NotCompany();
        if (!p.active) revert ProgramInactive();
        p.active = false;
        p.closesAt = uint64(block.timestamp) + withdrawDelay;
        emit ProgramClosing(programId, p.closesAt);
    }

    /// @notice Withdraw what is left in the pool after the notice period, once every report is settled.
    function withdraw(uint256 programId) external {
        Program storage p = _program(programId);
        if (msg.sender != p.company) revert NotCompany();
        if (p.closesAt == 0) revert NotClosing();
        if (block.timestamp < p.closesAt) revert TooEarly(p.closesAt);
        if (p.openReports != 0) revert ReportsStillOpen(p.openReports);

        euint64 amount = p.pool;
        p.pool = _keep(FHE.asEuint64(0), p.company);
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(p.company, amount);
        emit ProgramWithdrawn(programId);
    }

    // ========================================================= researcher

    /// @notice Submit a report by its hash (e.g. keccak256 of the PDF/markdown you send privately).
    function submitReport(uint256 programId, bytes32 reportHash) external returns (uint256 reportId) {
        Program storage p = _program(programId);
        if (!p.active) revert ProgramInactive();
        if (reportHash == bytes32(0)) revert EmptyHash();
        if (reportSeen[programId][reportHash]) revert DuplicateReport();
        reportSeen[programId][reportHash] = true;
        reportId = _reports.length;
        _reports.push();
        Report storage r = _reports[reportId];
        r.programId = programId;
        r.researcher = msg.sender;
        r.reportHash = reportHash;
        r.status = Status.Submitted;
        r.submittedAt = uint64(block.timestamp);
        p.openReports += 1;
        emit ReportSubmitted(reportId, programId, msg.sender, reportHash);
    }

    /// @notice The researcher confirms and receives the (encrypted) reward.
    function claim(uint256 reportId) external {
        Report storage r = _report(reportId);
        if (msg.sender != r.researcher) revert NotResearcher();
        if (r.status != Status.Accepted) revert BadStatus(r.status);
        r.status = Status.Paid;
        _programs[r.programId].openReports -= 1;
        FHE.allowTransient(r.reward, address(token));
        token.confidentialTransfer(r.researcher, r.reward);
        emit RewardClaimed(reportId, r.researcher);
    }

    /// @notice Silence pays: after `responseWindow` with no answer, the researcher claims the Low tier.
    /// Fail closed: if the pool cannot cover it, 0 is paid (encrypted), and the report is settled.
    function claimUnanswered(uint256 reportId) external {
        Report storage r = _report(reportId);
        if (msg.sender != r.researcher) revert NotResearcher();
        if (r.status != Status.Submitted) revert BadStatus(r.status);
        uint64 allowedAt = r.submittedAt + responseWindow;
        if (block.timestamp < allowedAt) revert TooEarly(allowedAt);

        Program storage p = _programs[r.programId];
        ebool enough = FHE.le(p.low, p.pool);
        euint64 reward = FHE.select(enough, p.low, FHE.asEuint64(0));
        p.pool = _keep(FHE.sub(p.pool, reward), p.company);
        r.reward = _keep(reward, p.company);
        FHE.allow(r.reward, r.researcher);

        r.status = Status.Paid;
        p.openReports -= 1;
        FHE.allowTransient(r.reward, address(token));
        token.confidentialTransfer(r.researcher, r.reward);
        emit UnansweredClaimed(reportId, r.researcher);
        emit RewardClaimed(reportId, r.researcher);
    }

    /// @notice Let one extra address (e.g. an accountant or tax office) decrypt this reward. Nobody else can.
    function shareReward(uint256 reportId, address viewer) external {
        Report storage r = _report(reportId);
        if (msg.sender != r.researcher) revert NotResearcher();
        if (r.status != Status.Accepted && r.status != Status.Paid) revert BadStatus(r.status);
        if (viewer == address(0)) revert ZeroAddress();
        FHE.allow(r.reward, viewer);
        emit RewardShared(reportId, viewer);
    }

    // ============================================================== views

    function programCount() external view returns (uint256) {
        return _programs.length;
    }

    function reportCount() external view returns (uint256) {
        return _reports.length;
    }

    function getProgram(
        uint256 programId
    ) external view returns (address company, string memory name, bool active, uint32 openReports, uint64 closesAt) {
        Program storage p = _program(programId);
        return (p.company, p.name, p.active, p.openReports, p.closesAt);
    }

    /// @notice Encrypted handles. Only addresses with FHE access can decrypt them.
    function getProgramSecrets(
        uint256 programId
    ) external view returns (euint64 pool, euint64 low, euint64 medium, euint64 high, euint64 critical) {
        Program storage p = _program(programId);
        return (p.pool, p.low, p.medium, p.high, p.critical);
    }

    function getReport(
        uint256 reportId
    )
        external
        view
        returns (uint256 programId, address researcher, bytes32 reportHash, Status status, uint64 submittedAt, euint64 reward)
    {
        Report storage r = _report(reportId);
        return (r.programId, r.researcher, r.reportHash, r.status, r.submittedAt, r.reward);
    }

    // =========================================================== internal

    function _pull(address from, euint64 amount) internal returns (euint64 received) {
        FHE.allowTransient(amount, address(token));
        received = token.confidentialTransferFrom(from, address(this), amount);
    }

    function _keep(euint64 v, address viewer) internal returns (euint64) {
        FHE.allowThis(v);
        FHE.allow(v, viewer);
        return v;
    }

    function _program(uint256 id) internal view returns (Program storage) {
        if (id >= _programs.length) revert UnknownProgram();
        return _programs[id];
    }

    function _report(uint256 id) internal view returns (Report storage) {
        if (id >= _reports.length) revert UnknownReport();
        return _reports[id];
    }
}
