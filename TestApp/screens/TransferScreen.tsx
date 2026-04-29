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
import { convertCurrency, getPairRate } from '../services/rates';
import { useRates } from '../hooks/useRates';

type TransferType = 'internal' | 'crypto' | 'self';

const transferTypes: Array<{ id: TransferType; title: string; icon: string }> = [
  { id: 'internal', title: 'Пользователю', icon: 'person-outline' },
  { id: 'crypto', title: 'Внешний кошелёк', icon: 'wallet-outline' },
  { id: 'self', title: 'Между счетами', icon: 'swap-horizontal-outline' },
];

const SUPPORTED_CURRENCIES = [
  'RUB', 'USD', 'EUR', 'TJS', 'KZT',
  'USDT', 'USDC', 'BTC', 'ETH', 'TON', 'BNB', 'SOL', 'TRX', 'XRP',
];

const CRYPTO_CURRENCIES = new Set([
  'USDT', 'USDC', 'BTC', 'ETH', 'TON', 'BNB', 'SOL', 'TRX', 'XRP',
]);

export default function TransferScreen() {
  const [transferType, setTransferType] = usePersistedState<TransferType>('transfer.type', 'internal');
  const [amount, setAmount] = usePersistedState('transfer.amount', '');
  const [recipient, setRecipient] = usePersistedState('transfer.recipient', '');
  const [cryptoAddress, setCryptoAddress] = usePersistedState('transfer.cryptoAddress', '');
  const [selectedCurrency, setSelectedCurrency] = usePersistedState<string>('transfer.currency', 'USDT');
  const [selfTargetCurrency, setSelfTargetCurrency] = usePersistedState<string>('transfer.selfTarget', 'RUB');
  const [submitting, setSubmitting] = useState(false);
  const [availableBalance, setAvailableBalance] = useState(0);
  const { rates } = useRates();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const balances = await getBalances();
      if (!cancelled) setAvailableBalance(balances[selectedCurrency] ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedCurrency]);

  useEffect(() => {
    if (transferType === 'crypto' && !CRYPTO_CURRENCIES.has(selectedCurrency)) {
      setSelectedCurrency('USDT');
    }
  }, [transferType, selectedCurrency, setSelectedCurrency]);

  useEffect(() => {
    if (selfTargetCurrency === selectedCurrency) {
      const fallback = SUPPORTED_CURRENCIES.find(c => c !== selectedCurrency) ?? 'RUB';
      setSelfTargetCurrency(fallback);
    }
  }, [selectedCurrency, selfTargetCurrency, setSelfTargetCurrency]);

  const parsedAmount = useMemo(
    () => Number(amount.replace(/\s/g, '').replace(',', '.')),
    [amount]
  );

  const visibleCurrencies = transferType === 'crypto'
    ? SUPPORTED_CURRENCIES.filter(c => CRYPTO_CURRENCIES.has(c))
    : SUPPORTED_CURRENCIES;

  const selfTargetAmount = convertCurrency(parsedAmount || 0, selectedCurrency, selfTargetCurrency, rates);
  const selfRate = getPairRate(selectedCurrency, selfTargetCurrency, rates);

  const validate = () => {
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return 'Введите сумму перевода.';
    }
    if (transferType === 'internal' && recipient.trim().length < 3) {
      return 'Укажите получателя.';
    }
    if (transferType === 'crypto' && cryptoAddress.trim().length < 20) {
      return 'Введите адрес внешнего кошелька.';
    }
    if (transferType === 'self' && (!Number.isFinite(selfTargetAmount) || selfTargetAmount <= 0)) {
      return 'Не удалось рассчитать перевод между счетами.';
    }
    return null;
  };

  const handleTransfer = async () => {
    const error = validate();
    if (error) {
      Alert.alert('Ошибка', error);
      return;
    }

    setSubmitting(true);
    try {
      const balance = await getBalance(selectedCurrency);
      if (balance < parsedAmount) {
        Alert.alert('Недостаточно средств', `На балансе ${balance.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${selectedCurrency}`);
        return;
      }

      await addToBalance(selectedCurrency, -parsedAmount);

      if (transferType === 'self') {
        await addToBalance(selfTargetCurrency, selfTargetAmount);
        await createTransaction({
          type: 'transfer',
          title: 'Перевод между счетами',
          amount: parsedAmount,
          currency: selectedCurrency,
          fromCurrency: selectedCurrency,
          toCurrency: selfTargetCurrency,
          fromAmount: parsedAmount,
          toAmount: selfTargetAmount,
          rate: selfRate,
          details: `${parsedAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${selectedCurrency} -> ${selfTargetAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${selfTargetCurrency}`,
        });
      } else {
        await createTransaction({
          type: 'transfer',
          title: transferType === 'internal' ? 'Перевод пользователю' : 'Внешний перевод',
          amount: parsedAmount,
          currency: selectedCurrency,
          status: 'pending',
          details: transferType === 'internal'
            ? `${parsedAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${selectedCurrency} для ${recipient.trim()}`
            : `${parsedAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${selectedCurrency} на ${cryptoAddress.trim()}`,
        });
      }

      setAmount('');
      Alert.alert(
        'Перевод создан',
        transferType === 'self'
          ? 'Перевод между счетами выполнен.'
          : 'Заявка на перевод отправлена в обработку. Средства зарезервированы.'
      );
    } catch (err: any) {
      Alert.alert('Ошибка', err?.message ?? 'Не удалось выполнить перевод.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.header}>
          <Text style={styles.title}>Перевод средств</Text>
          <Text style={styles.subtitle}>Внутри приложения, наружу или между счетами</Text>
        </View>

        <View style={styles.typesContainer}>
          {transferTypes.map((type) => (
            <TouchableOpacity
              key={type.id}
              style={[styles.typeBtn, transferType === type.id && styles.typeActive]}
              onPress={() => setTransferType(type.id)}
            >
              <Ionicons name={type.icon as any} size={26} color={transferType === type.id ? '#fff' : '#3b82f6'} />
              <Text style={[styles.typeText, transferType === type.id && styles.typeTextActive]}>{type.title}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Валюта</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.currencyRow}>
            {visibleCurrencies.map(code => (
              <TouchableOpacity
                key={code}
                style={[styles.currencyChip, selectedCurrency === code && styles.currencyChipActive]}
                onPress={() => setSelectedCurrency(code)}
              >
                <Text style={[styles.currencyChipText, selectedCurrency === code && styles.currencyChipTextActive]}>{code}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.balanceHint}>
            Доступно: {availableBalance.toLocaleString('ru-RU', { maximumFractionDigits: 8 })} {selectedCurrency}
          </Text>

          <Text style={styles.label}>Сумма перевода</Text>
          <View style={styles.amountContainer}>
            <TextInput
              style={styles.amountInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor="#64748b"
              value={amount}
              onChangeText={setAmount}
            />
            <Text style={styles.currency}>{selectedCurrency}</Text>
          </View>

          {transferType === 'internal' && (
            <>
              <Text style={styles.label}>Получатель</Text>
              <TextInput
                style={styles.input}
                placeholder="@username или телефон"
                placeholderTextColor="#64748b"
                value={recipient}
                onChangeText={setRecipient}
              />
            </>
          )}

          {transferType === 'crypto' && (
            <>
              <Text style={styles.label}>Адрес кошелька</Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                placeholder="Введите внешний адрес"
                placeholderTextColor="#64748b"
                multiline
                value={cryptoAddress}
                onChangeText={setCryptoAddress}
                autoCapitalize="none"
              />
            </>
          )}

          {transferType === 'self' && (
            <>
              <Text style={styles.label}>В какую валюту</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.currencyRow}>
                {SUPPORTED_CURRENCIES.filter(c => c !== selectedCurrency).map(code => (
                  <TouchableOpacity
                    key={code}
                    style={[styles.currencyChip, selfTargetCurrency === code && styles.currencyChipActive]}
                    onPress={() => setSelfTargetCurrency(code)}
                  >
                    <Text style={[styles.currencyChipText, selfTargetCurrency === code && styles.currencyChipTextActive]}>{code}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.infoBox}>
                <Text style={styles.infoText}>
                  {selectedCurrency} {'->'} {selfTargetCurrency}: {Number.isFinite(selfTargetAmount) ? selfTargetAmount.toLocaleString('ru-RU', { maximumFractionDigits: 6 }) : '0'} {selfTargetCurrency}
                </Text>
                <Text style={[styles.infoText, { color: '#94a3b8', fontSize: 13, marginTop: 6 }]}>
                  Курс: 1 {selectedCurrency} ≈ {selfRate.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {selfTargetCurrency}
                </Text>
              </View>
            </>
          )}

          <TouchableOpacity
            style={[styles.transferBtn, submitting && styles.btnDisabled]}
            onPress={handleTransfer}
            disabled={submitting}
          >
            <Text style={styles.transferText}>
              {submitting ? 'Выполняем...' : `Перевести ${Number.isFinite(parsedAmount) ? parsedAmount.toLocaleString('ru-RU') : '0'} ${selectedCurrency}`}
            </Text>
          </TouchableOpacity>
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
  typesContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, marginBottom: 26 },
  typeBtn: { flex: 1, minWidth: '46%', backgroundColor: '#1e293b', paddingVertical: 18, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', gap: 8 },
  typeActive: { backgroundColor: '#7c3aed' },
  typeText: { color: '#94a3b8', fontWeight: '600', textAlign: 'center' },
  typeTextActive: { color: '#fff' },
  form: { paddingHorizontal: 20 },
  label: { color: '#94a3b8', fontSize: 15, marginBottom: 8, fontWeight: '500' },
  currencySwitch: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  currencyOption: { flex: 1, backgroundColor: '#1e293b', paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  currencyOptionActive: { backgroundColor: '#334155', borderWidth: 1, borderColor: '#7c3aed' },
  currencyOptionText: { color: '#94a3b8', fontWeight: '700' },
  currencyOptionTextActive: { color: '#fff' },
  currencyRow: { gap: 10, paddingBottom: 14 },
  currencyChip: { backgroundColor: '#1e293b', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#1e293b' },
  currencyChipActive: { backgroundColor: '#5b21b6', borderColor: '#7c3aed' },
  currencyChipText: { color: '#94a3b8', fontWeight: '700', fontSize: 14 },
  currencyChipTextActive: { color: '#fff' },
  balanceHint: { color: '#64748b', fontSize: 13, marginBottom: 16 },
  amountContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 16, paddingHorizontal: 16, marginBottom: 24 },
  amountInput: { flex: 1, color: '#fff', fontSize: 32, fontWeight: 'bold', paddingVertical: 16 },
  currency: { fontSize: 22, color: '#4ade80', fontWeight: '700' },
  input: { backgroundColor: '#1e293b', color: '#fff', fontSize: 18, padding: 16, borderRadius: 16, marginBottom: 22 },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  infoBox: { backgroundColor: '#1e293b', padding: 16, borderRadius: 16, marginBottom: 22 },
  infoText: { color: '#cbd5e1', fontSize: 16 },
  transferBtn: { backgroundColor: '#7c3aed', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginTop: 8 },
  btnDisabled: { opacity: 0.65 },
  transferText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
});
