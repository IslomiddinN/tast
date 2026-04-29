import db from './db';
import { addNotification } from './notificationService';

export type TransactionType = 'deposit' | 'exchange' | 'withdraw' | 'transfer';

export type Transaction = {
  id: number;
  type: TransactionType;
  title: string;
  amount: number;
  currency: string;
  from_currency?: string | null;
  to_currency?: string | null;
  from_amount?: number | null;
  to_amount?: number | null;
  rate?: number | null;
  status: 'completed' | 'pending' | 'failed';
  details?: string | null;
  synced?: number;
  created_at: string;
};

type CreateTransactionInput = {
  type: TransactionType;
  title: string;
  amount: number;
  currency: string;
  fromCurrency?: string | null;
  toCurrency?: string | null;
  fromAmount?: number | null;
  toAmount?: number | null;
  rate?: number | null;
  status?: 'completed' | 'pending' | 'failed';
  details?: string | null;
};

export async function createTransaction(input: CreateTransactionInput): Promise<void> {
  const status = input.status ?? 'completed';
  const createdAt = new Date().toLocaleString('ru-RU');

  await db.runAsync(
    `INSERT INTO transactions (
      type, title, amount, currency, from_currency, to_currency,
      from_amount, to_amount, rate, status, details, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.type,
      input.title,
      input.amount,
      input.currency,
      input.fromCurrency ?? null,
      input.toCurrency ?? null,
      input.fromAmount ?? null,
      input.toAmount ?? null,
      input.rate ?? null,
      status,
      input.details ?? null,
      createdAt,
    ]
  );

  await addNotification(input.title, input.details || formatTransactionMessage(input), createdAt);
}

export async function getTransactions(limit = 50): Promise<Transaction[]> {
  return await db.getAllAsync<Transaction>(
    `SELECT * FROM transactions ORDER BY id DESC LIMIT ?`,
    [limit]
  );
}

export async function clearTransactions(): Promise<void> {
  await db.runAsync(`DELETE FROM transactions`);
}

export async function getUnsyncedTransactions(): Promise<Transaction[]> {
  return await db.getAllAsync<Transaction>(
    `SELECT * FROM transactions WHERE synced = 0 ORDER BY id ASC`
  );
}

export async function markTransactionSynced(id: number): Promise<void> {
  await db.runAsync(`UPDATE transactions SET synced = 1 WHERE id = ?`, [id]);
}

function formatTransactionMessage(input: CreateTransactionInput) {
  if (input.type === 'exchange' && input.fromCurrency && input.toCurrency) {
    return `${input.fromAmount} ${input.fromCurrency} -> ${input.toAmount} ${input.toCurrency}`;
  }

  return `${input.amount} ${input.currency}`;
}
