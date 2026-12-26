import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export interface ConflictRetryOptions {
  maxRetries?: number;
  conflictMessage?: string;
}

/** serialization_failure and deadlock_detected: the transaction was rolled back and can be retried. */
const RETRYABLE_SQLSTATES = new Set(['40001', '40P01']);

const DEFAULT_CONFLICT_MESSAGE = 'Esta cancha ya esta reservada para ese horario.';

export function isExclusionConstraintError(error: any): boolean {
  if (!error) return false;
  if (
    error?.code === '23P01' ||
    error?.meta?.code === '23P01' ||
    error?.cause?.code === '23P01' ||
    error?.meta?.driverAdapterError?.cause?.originalCode === '23P01'
  ) {
    return true;
  }

  const message = typeof error?.message === 'string' ? error.message : '';
  return /23P01|booking_no_overlapping_active_slots|exclusion constraint/i.test(message);
}

export function isSerializationConflictError(error: any): boolean {
  if (!error) return false;
  if (
    error?.code === 'P2034' ||
    RETRYABLE_SQLSTATES.has(error?.meta?.code) ||
    RETRYABLE_SQLSTATES.has(error?.cause?.code) ||
    RETRYABLE_SQLSTATES.has(error?.meta?.driverAdapterError?.cause?.originalCode)
  ) {
    return true;
  }

  const message = typeof error?.message === 'string' ? error.message : '';
  return /\b(40001|40P01)\b|could not serialize access|deadlock detected/i.test(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** True when no connection was available in time or the transaction outlived its budget. */
export function isDatabaseBusyError(error: any): boolean {
  return error?.code === 'P2024' || error?.code === 'P2028';
}

async function lockKey(tx: Prisma.TransactionClient, key: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

/** Serializes the bookings counted against a limit, so parallel requests cannot exceed it. */
export async function lockBookingQuota(
  tx: Prisma.TransactionClient,
  quota: string,
): Promise<void> {
  await lockKey(tx, `booking-quota:${quota}`);
}

/** Locks a booking row so concurrent edits read each other's committed values. */
export async function lockBookingRow(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${id} FOR UPDATE`;
}

/**
 * Serializes schedule writes of one field until the transaction ends. Without it, concurrent
 * inserts wait on each other through the exclusion constraint and Postgres aborts them as deadlocks.
 */
export async function lockFieldSchedule(
  tx: Prisma.TransactionClient,
  fieldId: string,
): Promise<void> {
  await lockKey(tx, fieldId);
}

/**
 * Runs a schedule write. READ COMMITTED is required: after waiting for `lockFieldSchedule`, the
 * overlap check must see what the previous lock holder committed.
 */
export async function runScheduleWriteWithRetry<T>(
  prisma: { $transaction: (...args: any[]) => Promise<any> },
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: ConflictRetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 3;
  const conflictMessage = options?.conflictMessage ?? DEFAULT_CONFLICT_MESSAGE;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5_000,
        timeout: 10_000,
      });
    } catch (error: any) {
      if (isExclusionConstraintError(error)) {
        throw new ConflictException(conflictMessage);
      }

      if (isSerializationConflictError(error)) {
        if (attempt > maxRetries) {
          throw new ConflictException(conflictMessage);
        }
        const delayMs = 20 * attempt + Math.floor(Math.random() * 26);
        await sleep(delayMs);
        continue;
      }

      throw error;
    }
  }

  throw new ConflictException(conflictMessage);
}
