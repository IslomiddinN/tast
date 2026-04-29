import db from './db';

export async function saveUser(email: string, token: string, serverId?: string) {
  await db.runAsync(
    `INSERT OR REPLACE INTO users (email, token, server_id, synced)
     VALUES (?, ?, ?, ?)`,
    [email, token, serverId ?? null, serverId ? 1 : 0]
  );
}

export async function getUser(email: string) {
  return await db.getFirstAsync<{ id: number; email: string; token: string }>(
    `SELECT * FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
}

export async function clearUsers() {
  await db.runAsync(`DELETE FROM users`);
}