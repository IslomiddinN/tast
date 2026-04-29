// database/notificationService.ts
import db from './db';

export async function seedNotifications(): Promise<void> {
  const count = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM notifications`
  );
  if (count && count.cnt > 0) return;

  const initial = [
    { title: 'Добро пожаловать!', message: 'Ваш аккаунт успешно создан', date: 'Сегодня' },
    { title: 'Безопасность', message: 'Рекомендуем включить двухфакторную аутентификацию', date: 'Сегодня' },
  ];

  for (const n of initial) {
    await db.runAsync(
      `INSERT INTO notifications (title, message, date) VALUES (?, ?, ?)`,
      [n.title, n.message, n.date]
    );
  }
}

export async function getNotifications(): Promise<{
  id: number; title: string; message: string; date: string; is_read: number;
}[]> {
  return await db.getAllAsync(
    `SELECT * FROM notifications ORDER BY id DESC`
  );
}

export async function addNotification(title: string, message: string, date: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO notifications (title, message, date) VALUES (?, ?, ?)`,
    [title, message, date]
  );
}

export async function clearNotifications(): Promise<void> {
  await db.runAsync(`DELETE FROM notifications`);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM notifications WHERE is_read = 0`
  );
  return row?.cnt ?? 0;
}

export async function markAllNotificationsRead(): Promise<void> {
  await db.runAsync(`UPDATE notifications SET is_read = 1 WHERE is_read = 0`);
}
