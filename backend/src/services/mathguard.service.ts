// backend/src/services/mathguard.service.ts
/**
 * MathGuard Financial Engine
 * 
 * High-integrity financial computation engine enforcing:
 * 1. Strict integer paise precision (1 INR = 100 paise).
 * 2. Absolute zero floating-point arithmetic in balances and ledgers.
 * 3. Non-negative balance invariants.
 * 4. Deterministic idempotency key derivation.
 * 5. Safe debit / credit balance transitions.
 */

export class MathGuardError extends Error {
  constructor(message: string, public readonly code: string = 'MATHGUARD_ERROR') {
    super(message);
    this.name = 'MathGuardError';
  }
}

export interface WalletBalances {
  available: bigint;
  pending: bigint;
  locked: bigint;
}

export type BalanceTarget = 'available' | 'pending' | 'locked';
export type TransactionDirection = 'credit' | 'debit';

export class MathGuard {
  /**
   * Convert INR amount (number or string) to integer paise.
   * Uses safe decimal parsing to avoid floating-point representation drift.
   */
  public static toPaise(inr: number | string): bigint {
    if (typeof inr === 'number') {
      if (isNaN(inr) || !isFinite(inr)) {
        throw new MathGuardError('Invalid numeric amount for INR conversion', 'INVALID_INR_AMOUNT');
      }
      // Fixed to 2 decimal places to avoid IEEE 754 float drift
      const fixed = inr.toFixed(2);
      const [rupees, paise = '00'] = fixed.split('.');
      const paddedPaise = paise.padEnd(2, '0').slice(0, 2);
      return BigInt(rupees) * 100n + BigInt(paddedPaise);
    }

    if (typeof inr === 'string') {
      const trimmed = inr.trim().replace(/,/g, '').replace(/^₹/, '');
      if (!trimmed || isNaN(Number(trimmed))) {
        throw new MathGuardError(`Invalid string amount '${inr}' for INR conversion`, 'INVALID_INR_STRING');
      }
      const parts = trimmed.split('.');
      const rupees = parts[0] || '0';
      const paise = (parts[1] || '00').padEnd(2, '0').slice(0, 2);
      return BigInt(rupees) * 100n + BigInt(paise);
    }

    throw new MathGuardError('Amount must be a number or string', 'UNSUPPORTED_TYPE');
  }

  /**
   * Convert paise (bigint or number) to INR float for presentation only.
   */
  public static toINR(paise: bigint | number): number {
    const p = typeof paise === 'bigint' ? paise : BigInt(Math.round(paise));
    return Number(p) / 100;
  }

  /**
   * Format paise as an INR currency string (e.g. "₹1,250.50").
   */
  public static formatINR(paise: bigint | number): string {
    const inr = this.toINR(paise);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(inr);
  }

  /**
   * Validates that an amount is positive (> 0 paise).
   */
  public static validatePositivePaise(amount: bigint, fieldName = 'amount'): void {
    if (amount <= 0n) {
      throw new MathGuardError(
        `${fieldName} must be greater than zero paise (received ${amount}n)`,
        'AMOUNT_NOT_POSITIVE'
      );
    }
  }

  /**
   * Asserts that a balance is non-negative (>= 0 paise).
   */
  public static assertNonNegative(balance: bigint, label = 'balance'): void {
    if (balance < 0n) {
      throw new MathGuardError(
        `Negative balance protection triggered for ${label}: ${balance}n is less than 0`,
        'NEGATIVE_BALANCE_FORBIDDEN'
      );
    }
  }

  /**
   * Asserts that available balance is sufficient to cover a debit.
   */
  public static assertSufficientFunds(availableBalance: bigint, debitAmount: bigint): void {
    this.validatePositivePaise(debitAmount, 'debitAmount');
    if (availableBalance < debitAmount) {
      throw new MathGuardError(
        `Insufficient funds: available balance ${this.formatINR(availableBalance)} is less than required ${this.formatINR(debitAmount)}`,
        'INSUFFICIENT_FUNDS'
      );
    }
  }

  /**
   * Asserts all three balances obey non-negative invariant.
   */
  public static assertBalancesValid(balances: WalletBalances): void {
    this.assertNonNegative(balances.available, 'available balance');
    this.assertNonNegative(balances.pending, 'pending balance');
    this.assertNonNegative(balances.locked, 'locked balance');
  }

  /**
   * Calculates new balances after applying a credit or debit.
   * Ensures atomic transition and guarantees non-negative invariant.
   */
  public static calculateNewBalances(
    current: WalletBalances,
    direction: TransactionDirection,
    target: BalanceTarget,
    amount: bigint
  ): WalletBalances {
    this.validatePositivePaise(amount, 'amount');
    this.assertBalancesValid(current);

    const next: WalletBalances = {
      available: current.available,
      pending: current.pending,
      locked: current.locked,
    };

    if (direction === 'credit') {
      next[target] = next[target] + amount;
    } else if (direction === 'debit') {
      if (next[target] < amount) {
        throw new MathGuardError(
          `Cannot debit ${this.formatINR(amount)} from ${target} balance of ${this.formatINR(next[target])}`,
          'INSUFFICIENT_TARGET_BALANCE'
        );
      }
      next[target] = next[target] - amount;
    }

    this.assertBalancesValid(next);
    return next;
  }

  /**
   * Releases pending balance to available balance.
   */
  public static releasePendingToAvailable(
    current: WalletBalances,
    amount: bigint
  ): WalletBalances {
    this.validatePositivePaise(amount, 'release amount');
    if (current.pending < amount) {
      throw new MathGuardError(
        `Cannot release ${this.formatINR(amount)}: pending balance is only ${this.formatINR(current.pending)}`,
        'INSUFFICIENT_PENDING_BALANCE'
      );
    }

    const next: WalletBalances = {
      available: current.available + amount,
      pending: current.pending - amount,
      locked: current.locked,
    };

    this.assertBalancesValid(next);
    return next;
  }

  /**
   * Locks available balance (e.g. for pending disbursement or hold).
   */
  public static lockAvailableBalance(
    current: WalletBalances,
    amount: bigint
  ): WalletBalances {
    this.validatePositivePaise(amount, 'lock amount');
    this.assertSufficientFunds(current.available, amount);

    const next: WalletBalances = {
      available: current.available - amount,
      pending: current.pending,
      locked: current.locked + amount,
    };

    this.assertBalancesValid(next);
    return next;
  }

  /**
   * Unlocks locked balance back to available balance.
   */
  public static unlockToAvailable(
    current: WalletBalances,
    amount: bigint
  ): WalletBalances {
    this.validatePositivePaise(amount, 'unlock amount');
    if (current.locked < amount) {
      throw new MathGuardError(
        `Cannot unlock ${this.formatINR(amount)}: locked balance is only ${this.formatINR(current.locked)}`,
        'INSUFFICIENT_LOCKED_BALANCE'
      );
    }

    const next: WalletBalances = {
      available: current.available + amount,
      pending: current.pending,
      locked: current.locked - amount,
    };

    this.assertBalancesValid(next);
    return next;
  }

  /**
   * Deterministic Idempotency Key generator.
   */
  public static generateIdempotencyKey(domain: string, ...parts: (string | number)[]): string {
    const cleanParts = parts.map((p) => String(p).trim().replace(/[:/]/g, '_'));
    return `${domain.toLowerCase()}_${cleanParts.join('_')}`;
  }
}
