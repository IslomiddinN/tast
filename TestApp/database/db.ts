// database/db.ts
import * as SQLite from 'expo-sqlite';

const db = SQLite.openDatabaseSync('app.db');

export async function initDatabase() {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE,
      email TEXT NOT NULL,
      token TEXT,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS balances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      currency TEXT NOT NULL UNIQUE,
      amount REAL DEFAULT 0,
      synced INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      date TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      from_currency TEXT,
      to_currency TEXT,
      from_amount REAL,
      to_amount REAL,
      rate REAL,
      status TEXT DEFAULT 'completed',
      details TEXT,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      avatar TEXT,
      referrals INTEGER DEFAULT 0,
      total_earned REAL DEFAULT 0,
      kyc_status TEXT DEFAULT 'not_submitted',
      kyc_doc TEXT,
      synced INTEGER DEFAULT 0
    );
  `);

  await migrateProfileSchema();
  await migrateTransactionsSchema();
}

async function migrateProfileSchema() {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(profile)`
  );
  const existing = new Set(columns.map(c => c.name));

  if (!existing.has('kyc_status')) {
    await db.execAsync(
      `ALTER TABLE profile ADD COLUMN kyc_status TEXT DEFAULT 'not_submitted'`
    );
  }
  if (!existing.has('kyc_doc')) {
    await db.execAsync(`ALTER TABLE profile ADD COLUMN kyc_doc TEXT`);
  }
  if (!existing.has('synced')) {
    await db.execAsync(`ALTER TABLE profile ADD COLUMN synced INTEGER DEFAULT 0`);
  }
}

async function migrateTransactionsSchema() {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(transactions)`
  );
  const existing = new Set(columns.map(c => c.name));

  if (!existing.has('synced')) {
    await db.execAsync(
      `ALTER TABLE transactions ADD COLUMN synced INTEGER DEFAULT 0`
    );
  }
}

export async function resetDatabase() {
  await db.execAsync(`
    DROP TABLE IF EXISTS balances;
    DROP TABLE IF EXISTS notifications;
    DROP TABLE IF EXISTS transactions;
    DROP TABLE IF EXISTS users;
    DROP TABLE IF EXISTS profile;
  `);
  await initDatabase();
}

export default db;
