import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePersistedState } from '../hooks/usePersistedState';
import { addToBalance, getBalance, getBalances } from '../database/balanceService';
import { createTransaction } from '../database/transactionService';

type WithdrawMethod = 'card' | 'sbp' | 'cash' | 'crypto';

const methods: Array<{ id: WithdrawMethod; title: string; icon: string; currencies: string[] }> = [
  { id: 'card', title: 'На карту', icon: 'card-outline', currencies: ['RUB'] },
  { id: 'sbp', title: 'СБП', icon: 'phone-portrait-outline', currencies: ['RUB'] },
  { id: 'cash', title: 'Наличные', icon: 'cash-outline', currencies: ['RUB', 'USD', 'EUR', 'TJS'] },
  { id: 'crypto', title: 'Крипто-кошелёк', icon: 'wallet-outline', currencies: ['USDT', 'USDC', 'BTC', 'ETH', 'TON', 'BNB', 'SOL', 'TRX', 'XRP'] },
];

const MIN_WITHDRAW: Record<string, number> = {
  RUB: 500,
  USD: 10,
  EUR: 10,
  TJS: 100,
  USDT: 5,
  USDC: 5,
  BTC: 0.0001,
  ETH: 0.005,
  TON: 1,
  BNB: 0.01,
  SOL: 0.05,
  TRX: 20,
  XRP: 5,
};

export default function WithdrawScreen() {
  const [method, setMethod] = usePersistedState<WithdrawMethod>('withdraw.method', 'card');
  const [currency, setCurrency] = usePersistedState<string>('withdraw.currency', 'RUB');
  const [amount, setAmount] = usePersistedState('withdraw.amount', '');
  const [cardNumber, setCardNumber] = usePersistedState('withdraw.cardNumber', '');
  const [phone, setPhone] = usePersistedState('withdraw.phone', '');
  const [cryptoAddress, setCryptoAddress] = usePersistedState('withdraw.cryptoAddress', '');
  const [submitting, setSubmitting] = useState(false);
  const [availableBalance, setAvailableBalance] = useState(0);

  const activeMethod = methods.find(m => m.id === method) ?? methods[0];
  const supportedCurrencies = activeMethod.currencies;

  useEffect(() => {
    if (activeMethod.id !== method) {
      setMethod(activeMethod.id);
      return;
    }

    if (!supportedCurrencies.includes(currency)) {
      setCurrency(supportedCurrencies[0]);
    }
  }, [activeMethod, method, supportedCurrencies, currency, setCurrency, setMethod]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const balances = await getBalances();
      if (!cancelled) setAvailableBalance(balances[currency] ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [currency]);

  const parsedAmount = useMemo(
    () => Number(amount.replace(/\s/g, '').replace(',', '.')),
    [amount]
  );

  const getMethodName = () => {
    switch (method) {
      case 'card': return 'банковскую карту';
      case 'sbp': return 'СБП';
      case 'cash': return 'наличные';
      case 'crypto': return `${currency}-кошелёк`;
    }
  };

  const validateDestination = () => {
    if (method === 'card' && cardNumber.replace(/\D/g, '').length < 16) {
      return 'Введите корректный номер карты.';
    }
    if (method === 'sbp' && phone.replace(/\D/g, '').length < 10) {
      return 'Введите корректный номер телефона.';
    }
    if (method === 'crypto' && cryptoAddress.trim().length < 20) {
      return `Введите корректный адрес ${currency}.`;
    }
    return null;
  };

  const handleWithdraw = async () => {
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Ошибка', 'Введите сумму вывода.');
      return;
    }

    const minAmount = MIN_WITHDRAW[currency];
    if (minAmount && parsedAmount < minAmount) {
      Alert.alert('Ошибка', `Минимальная сумма вывода: ${minAmount} ${currency}.`);
      return;
    }

    const destinationError = validateDestination();
    if (destinationError) {
      Alert.alert('Ошибка', destinationError);
      return;
    }

    setSubmitting(true);
    try {
      const balance = await getBalance(currency);
      if (balance < parsedAmount) {
        Alert.alert('Недостаточно средств', `На балансе ${balance.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${currency}`);
        return;
      }

      await addToBalance(currency, -parsedAmount);
      await createTransaction({
        type: 'withdraw',
        title: 'Вывод средств',
        amount: parsedAmount,
        currency,
        status: 'pending',
        details: `${parsedAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${currency} через ${getMethodName()}`,
      });

      setAmount('');
      Alert.alert('Заявка создана', 'Средства списаны с баланса. Статус вывода: в обработке.');
    } catch (error: any) {
      Alert.alert('Ошибка', error?.message ?? 'Не удалось создать вывод.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.header}>
          <Text style={styles.title}>Вывод средств</Text>
          <Text style={styles.subtitle}>Выберите способ и укажите реквизиты</Text>
        </View>

        <View style={styles.methods}>
          {methods.map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[styles.methodBtn, method === m.id && styles.methodActive]}
              onPress={() => setMethod(m.id)}
            >
              <Ionicons name={m.icon as any} size={26} color={method === m.id ? '#fff' : '#3b82f6'} />
              <Text style={[styles.methodText, method === m.id && styles.methodTextActive]}>{m.title}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Валюта</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.currencyRow}
          >
            {supportedCurrencies.map(code => (
              <TouchableOpacity
                key={code}
                style={[styles.currencyChip, currency === code && styles.currencyChipActive]}
                onPress={() => setCurrency(code)}
              >
                <Text style={[styles.currencyChipText, currency === code && styles.currencyChipTextActive]}>
                  {code}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.balanceHint}>
            Доступно: {availableBalance.toLocaleString('ru-RU', { maximumFractionDigits: 8 })} {currency}
          </Text>

          <Text style={styles.label}>Сумма вывода</Text>
          <View style={styles.amountContainer}>
            <TextInput
              style={styles.amountInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor="#64748b"
              value={amount}
              onChangeText={setAmount}
            />
            <Text style={styles.currency}>{currency}</Text>
          </View>

          {method === 'card' && (
            <>
              <Text style={styles.label}>Номер карты</Text>
              <TextInput
                style={styles.input}
                placeholder="0000 0000 0000 0000"
                placeholderTextColor="#64748b"
                keyboardType="numeric"
                value={cardNumber}
                onChangeText={setCardNumber}
                maxLength={19}
              />
            </>
          )}

          {method === 'sbp' && (
            <>
              <Text style={styles.label}>Номер телефона</Text>
              <TextInput
                style={styles.input}
                placeholder="+7 (___) ___-__-__"
                placeholderTextColor="#64748b"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
            </>
          )}

          {method === 'crypto' && (
            <>
              <Text style={styles.label}>Адрес кошелька {currency}</Text>
              <TextInput
                style={styles.input}
                placeholder={currency === 'USDT' ? 'TR...' : `Введите адрес ${currency}`}
                placeholderTextColor="#64748b"
                value={cryptoAddress}
                onChangeText={setCryptoAddress}
                autoCapitalize="none"
              />
            </>
          )}

          {method === 'cash' && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>Получение наличных доступно в офисе после создания заявки.</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.withdrawBtn, submitting && styles.btnDisabled]}
            onPress={handleWithdraw}
            disabled={submitting}
          >
            <Text style={styles.withdrawText}>
              {submitting ? 'Создаём заявку...' : `Вывести ${Number.isFinite(parsedAmount) ? parsedAmount.toLocaleString('ru-RU') : '0'} ${currency}`}
            </Text>
          </TouchableOpacity>

          <Text style={styles.warning}>
            Комиссия и лимиты рассчитываются по выбранному способу. Внешние выводы создаются со статусом "в обработке".
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingTop: 60, paddingHorizontal: 20, marginBottom: 30 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#94a3b8' },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, marginBottom: 30 },
  methodBtn: { flex: 1, minWidth: '46%', backgroundColor: '#1e293b', paddingVertical: 18, paddingHorizontal: 16, borderRadius: 16, alignItems: 'center', gap: 8 },
  methodActive: { backgroundColor: '#3b82f6' },
  methodText: { color: '#94a3b8', fontWeight: '600', textAlign: 'center' },
  methodTextActive: { color: '#fff' },
  form: { paddingHorizontal: 20 },
  label: { color: '#94a3b8', fontSize: 15, marginBottom: 8, fontWeight: '500' },
  currencyRow: { gap: 10, paddingBottom: 14 },
  currencyChip: { backgroundColor: '#1e293b', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#1e293b' },
  currencyChipActive: { backgroundColor: '#1d4ed8', borderColor: '#3b82f6' },
  currencyChipText: { color: '#94a3b8', fontWeight: '700', fontSize: 14 },
  currencyChipTextActive: { color: '#fff' },
  balanceHint: { color: '#64748b', fontSize: 13, marginBottom: 16 },
  amountContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 16, paddingHorizontal: 16, marginBottom: 24 },
  amountInput: { flex: 1, color: '#fff', fontSize: 32, fontWeight: 'bold', paddingVertical: 16 },
  currency: { fontSize: 22, color: '#4ade80', fontWeight: '700' },
  input: { backgroundColor: '#1e293b', color: '#fff', fontSize: 18, padding: 16, borderRadius: 16, marginBottom: 24 },
  infoBox: { backgroundColor: '#1e293b', padding: 16, borderRadius: 16, marginBottom: 24 },
  infoText: { color: '#cbd5e1', lineHeight: 22 },
  withdrawBtn: { backgroundColor: '#ef4444', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginTop: 10 },
  btnDisabled: { opacity: 0.65 },
  withdrawText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  warning: { marginTop: 24, color: '#64748b', fontSize: 13, lineHeight: 20, textAlign: 'center' },
});
