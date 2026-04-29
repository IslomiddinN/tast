// database/balanceService.ts
import db from './db';

const DEFAULT_CURRENCIES = ['RUB', 'USD', 'USDT', 'TJS', 'BTC', 'ETH', 'XRP'];

export async function seedBalances(): Promise<void> {
  for (const currency of DEFAULT_CURRENCIES) {
    await db.runAsync(
      `INSERT OR IGNORE INTO balances (currency, amount) VALUES (?, ?)`,
      [currency, 0]
    );
  }
}

export async function getBalances(): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ currency: string; amount: number }>(
    `SELECT currency, amount FROM balances`
  );
  return Object.fromEntries(rows.map(r => [r.currency, r.amount]));
}

export async function updateBalance(currency: string, amount: number): Promise<void> {
  await db.runAsync(
    `UPDATE balances SET amount = ?, synced = 0, updated_at = datetime('now') WHERE currency = ?`,
    [amount, currency]
  );
}

export async function addToBalance(currency: string, amount: number): Promise<void> {
  await db.runAsync(
    `INSERT INTO balances (currency, amount, synced, updated_at)
     VALUES (?, ?, 0, datetime('now'))
     ON CONFLICT(currency) DO UPDATE SET
       amount = amount + excluded.amount,
       synced = 0,
       updated_at = datetime('now')`,
    [currency, amount]
  );
}

export async function getBalance(currency: string): Promise<number> {
  const row = await db.getFirstAsync<{ amount: number }>(
    `SELECT amount FROM balances WHERE currency = ?`,
    [currency]
  );
  return row?.amount ?? 0;
}

export async function resetBalances(): Promise<void> {
  await db.runAsync(`UPDATE balances SET amount = 0, synced = 0, updated_at = datetime('now')`);
  await seedBalances();
}
