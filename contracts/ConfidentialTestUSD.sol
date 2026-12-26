// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Confidential Test USD (cTUSD)
/// @notice Minimal ERC-7984-style confidential token for TESTNET demos only.
/// Balances and transfer amounts are encrypted with FHE. Anyone can claim test
/// tokens from the faucet. On mainnet SilentBounty would use an official
/// confidential stablecoin (e.g. cUSDT) instead of this contract.
contract ConfidentialTestUSD is ZamaMultiChainConfig {
    string public constant name = "Confidential Test USD";
    string public constant symbol = "cTUSD";
    uint8 public constant decimals = 6;

    uint64 public constant FAUCET_AMOUNT = 10_000 * 1e6; // 10,000 cTUSD
    uint256 public constant FAUCET_COOLDOWN = 1 hours;

    mapping(address holder => euint64) private _balances;
    mapping(address holder => mapping(address operator => uint48 until)) private _operators;
    mapping(address => uint256) public lastFaucetAt;

    /// @dev The amount is an encrypted handle: observers learn nothing about its value.
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    error FaucetCooldown(uint256 nextAt);
    error NotOperator(address holder, address spender);
    error AmountNotAllowed();
    error ZeroAddress();

    // ---------------------------------------------------------------- faucet

    function faucet() external {
        uint256 last = lastFaucetAt[msg.sender];
        if (last != 0 && block.timestamp < last + FAUCET_COOLDOWN) revert FaucetCooldown(last + FAUCET_COOLDOWN);
        lastFaucetAt[msg.sender] = block.timestamp;
        euint64 amount = FHE.asEuint64(FAUCET_AMOUNT);
        euint64 newBal = FHE.add(_balanceOrZero(msg.sender), amount);
        _setBalance(msg.sender, newBal);
        FHE.allowThis(amount);
        FHE.allow(amount, msg.sender);
        emit ConfidentialTransfer(address(0), msg.sender, amount);
    }

    // ----------------------------------------------------------------- views

    function confidentialBalanceOf(address holder) external view returns (euint64) {
        return _balances[holder];
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operators[holder][spender];
    }

    // ------------------------------------------------------------- operators

    /// @notice Let `operator` move your tokens until `until` (unix time). Use 0 to revoke.
    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    // ------------------------------------------------------------- transfers

    /// @notice Transfer an amount encrypted in the browser.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfer an amount the caller already has FHE access to (used by contracts).
    function confidentialTransfer(address to, euint64 amount) external returns (euint64) {
        if (!FHE.isSenderAllowed(amount)) revert AmountNotAllowed();
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Operator transfer of an amount the operator has FHE access to.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64) {
        if (!isOperator(from, msg.sender)) revert NotOperator(from, msg.sender);
        if (!FHE.isSenderAllowed(amount)) revert AmountNotAllowed();
        return _transfer(from, to, amount);
    }

    // -------------------------------------------------------------- internal

    /// @dev Fail closed: if `from` has too little, the transfer moves 0 instead of reverting
    /// (a revert would leak the balance). Returns the amount actually moved (encrypted).
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 sent) {
        if (to == address(0)) revert ZeroAddress();
        euint64 fromBal = _balanceOrZero(from);
        ebool enough = FHE.le(amount, fromBal);
        sent = FHE.select(enough, amount, FHE.asEuint64(0));

        _setBalance(from, FHE.sub(fromBal, sent));
        _setBalance(to, FHE.add(_balanceOrZero(to), sent));

        FHE.allowThis(sent);
        FHE.allow(sent, from);
        FHE.allow(sent, to);
        FHE.allowTransient(sent, msg.sender);
        emit ConfidentialTransfer(from, to, sent);
    }

    function _balanceOrZero(address holder) internal returns (euint64) {
        euint64 b = _balances[holder];
        return FHE.isInitialized(b) ? b : FHE.asEuint64(0);
    }

    function _setBalance(address holder, euint64 value) internal {
        _balances[holder] = value;
        FHE.allowThis(value);
        FHE.allow(value, holder);
    }
}
