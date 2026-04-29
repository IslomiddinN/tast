import db from './db';
import { updateBalance } from './balanceService';
import { addNotification } from './notificationService';
import { getUnsyncedTransactions, markTransactionSynced } from './transactionService';
import { getProfile, saveProfile, Profile } from './profileService';

const API_URL = process.env.EXPO_PUBLIC_API_URL;
let hasWarnedMissingApiUrl = false;

function getApiUrl() {
  if (!API_URL) {
    if (!hasWarnedMissingApiUrl) {
      console.warn('EXPO_PUBLIC_API_URL is not configured. Server sync is skipped.');
      hasWarnedMissingApiUrl = true;
    }

    return null;
  }

  return API_URL;
}

// ─── Отправить на сервер ───────────────────────────────────────────────────

export async function syncBalancesToServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  const rows = await db.getAllAsync<{ currency: string; amount: number }>(
    `SELECT currency, amount FROM balances WHERE synced = 0`
  );

  for (const row of rows) {
    try {
      await fetch(`${apiUrl}/balances`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currency: row.currency, amount: row.amount }),
      });

      await db.runAsync(
        `UPDATE balances SET synced = 1 WHERE currency = ?`,
        [row.currency]
      );
    } catch (e) {
      console.warn('Не удалось синхронизировать баланс:', row.currency);
    }
  }
}

export async function syncNotificationsToServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  const rows = await db.getAllAsync<{
    id: number; title: string; message: string; date: string;
  }>(`SELECT * FROM notifications WHERE synced = 0`);

  for (const row of rows) {
    try {
      await fetch(`${apiUrl}/notifications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title: row.title, message: row.message, date: row.date }),
      });

      await db.runAsync(
        `UPDATE notifications SET synced = 1 WHERE id = ?`,
        [row.id]
      );
    } catch (e) {
      console.warn('Не удалось синхронизировать уведомление:', row.id);
    }
  }
}

// ─── Получить с сервера ────────────────────────────────────────────────────

export async function syncBalancesFromServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  try {
    const res = await fetch(`${apiUrl}/balances`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const items: { currency: string; amount: number }[] = await res.json();

    for (const item of items) {
      await updateBalance(item.currency, item.amount);
      await db.runAsync(
        `UPDATE balances SET synced = 1 WHERE currency = ?`,
        [item.currency]
      );
    }
  } catch (e) {
    console.warn('Не удалось загрузить балансы с сервера:', e);
  }
}

export async function syncNotificationsFromServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  try {
    const res = await fetch(`${apiUrl}/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const items: { title: string; message: string; date: string }[] = await res.json();

    for (const item of items) {
      await addNotification(item.title, item.message, item.date);
      // addNotification использует INSERT OR IGNORE — дублей не будет
    }
  } catch (e) {
    console.warn('Не удалось загрузить уведомления с сервера:', e);
  }
}

// ─── Транзакции ────────────────────────────────────────────────────────────

export async function syncTransactionsToServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  const rows = await getUnsyncedTransactions();

  for (const row of rows) {
    try {
      const res = await fetch(`${apiUrl}/transactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(row),
      });

      if (res.ok) {
        await markTransactionSynced(row.id);
      }
    } catch (e) {
      console.warn('Не удалось синхронизировать транзакцию:', row.id);
    }
  }
}

// ─── Профиль ───────────────────────────────────────────────────────────────

export async function syncProfileToServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  const profile = await getProfile();
  if (!profile || profile.synced === 1) return;

  try {
    const res = await fetch(`${apiUrl}/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: profile.name,
        phone: profile.phone,
        avatar: profile.avatar,
        referrals: profile.referrals,
        total_earned: profile.total_earned,
        kyc_status: profile.kyc_status,
      }),
    });

    if (res.ok) {
      await db.runAsync(`UPDATE profile SET synced = 1 WHERE id = ?`, [profile.id!]);
    }
  } catch (e) {
    console.warn('Не удалось синхронизировать профиль:', e);
  }
}

export async function syncProfileFromServer(token: string) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  try {
    const res = await fetch(`${apiUrl}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const remote = await res.json();
    if (!remote || typeof remote !== 'object') return;

    const local = await getProfile();
    const merged: Profile = {
      ...(local ?? { name: '', phone: '', avatar: '', referrals: 0, total_earned: 0 }),
      ...remote,
    };
    await saveProfile(merged);
    await db.runAsync(`UPDATE profile SET synced = 1`);
  } catch (e) {
    console.warn('Не удалось загрузить профиль с сервера:', e);
  }
}

// ─── Главная функция — синхронизировать всё ───────────────────────────────

export async function syncAll(token: string) {
  // Сначала тянем с сервера
  await syncBalancesFromServer(token);
  await syncNotificationsFromServer(token);
  await syncProfileFromServer(token);

  // Потом отправляем локальные изменения
  await syncBalancesToServer(token);
  await syncNotificationsToServer(token);
  await syncTransactionsToServer(token);
  await syncProfileToServer(token);
}
