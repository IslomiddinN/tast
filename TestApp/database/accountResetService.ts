import { resetBalances } from './balanceService';
import { clearNotifications } from './notificationService';
import { clearTransactions } from './transactionService';

export async function resetLocalAccountData(): Promise<void> {
  await resetBalances();
  await clearTransactions();
  await clearNotifications();
}
