import React, { useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePersistedState } from '../hooks/usePersistedState';
import { useRates } from '../hooks/useRates';
import { convertCurrency, getPairRate } from '../services/rates';
import { addToBalance, getBalance } from '../database/balanceService';
import { createTransaction } from '../database/transactionService';

type Currency =
  | 'RUB' | 'USD' | 'EUR' | 'KZT' | 'TRY' | 'AED' | 'CNY' | 'TJS'
  | 'USDT' | 'USDC' | 'BTC' | 'ETH' | 'TON' | 'BNB' | 'SOL' | 'XRP'
  | 'ADA' | 'DOGE' | 'TRX';

const currencies: Array<{ code: Currency; name: string; icon: string; color: string }> = [
  { code: 'RUB', name: 'Российский рубль', icon: '₽', color: '#22c55e' },
  { code: 'USD', name: 'Доллар США', icon: '$', color: '#3b82f6' },
  { code: 'EUR', name: 'Евро', icon: '€', color: '#2563eb' },
  { code: 'KZT', name: 'Казахстанский тенге', icon: '₸', color: '#f97316' },
  { code: 'TRY', name: 'Турецкая лира', icon: '₺', color: '#dc2626' },
  { code: 'AED', name: 'Дирхам ОАЭ', icon: 'د.إ', color: '#eab308' },
  { code: 'CNY', name: 'Китайский юань', icon: '¥', color: '#ea580c' },
  { code: 'TJS', name: 'Таджикский сомони', icon: 'TJS', color: '#f59e0b' },
  { code: 'USDT', name: 'Tether USDT', icon: '₮', color: '#26a17b' },
  { code: 'USDC', name: 'USD Coin', icon: 'USDC', color: '#1e40af' },
  { code: 'BTC', name: 'Bitcoin', icon: '₿', color: '#f59e0b' },
  { code: 'ETH', name: 'Ethereum', icon: 'Ξ', color: '#7c3aed' },
  { code: 'TON', name: 'Toncoin', icon: 'TON', color: '#0ea5e9' },
  { code: 'BNB', name: 'BNB', icon: 'BNB', color: '#eab308' },
  { code: 'SOL', name: 'Solana', icon: 'SOL', color: '#a855f7' },
  { code: 'XRP', name: 'XRP', icon: 'XRP', color: '#60a5fa' },
  { code: 'ADA', name: 'Cardano', icon: 'ADA', color: '#0284c7' },
  { code: 'DOGE', name: 'Dogecoin', icon: 'Ð', color: '#facc15' },
  { code: 'TRX', name: 'Tron', icon: 'TRX', color: '#dc2626' },
];

const popularPairs = [
  { from: 'USDT', to: 'RUB', hot: true },
  { from: 'RUB', to: 'USDT', hot: true },
  { from: 'USDT', to: 'KZT', hot: true },
  { from: 'KZT', to: 'RUB' },
  { from: 'EUR', to: 'RUB' },
  { from: 'TRY', to: 'RUB' },
  { from: 'BTC', to: 'RUB' },
] as const;

export default function ExchangeScreen() {
  const [fromCurrency, setFromCurrency] = usePersistedState<Currency>('exchange.fromCurrency', 'USDT');
  const [toCurrency, setToCurrency] = usePersistedState<Currency>('exchange.toCurrency', 'RUB');
  const [amount, setAmount] = usePersistedState('exchange.amount', '1000');
  const [modalVisible, setModalVisible] = useState(false);
  const [selectingFor, setSelectingFor] = useState<'from' | 'to'>('from');
  const [submitting, setSubmitting] = useState(false);
  const scaleAnim = useState(new Animated.Value(1))[0];
  const { rates, loading, source, refreshRates } = useRates();

  const parsedAmount = parseFloat(amount.replace(/\s/g, '').replace(/,/g, '.')) || 0;
  const pairRate = getPairRate(fromCurrency, toCurrency, rates);
  const result = convertCurrency(parsedAmount, fromCurrency, toCurrency, rates);

  const formatAmount = (value: number, currency: string) => {
    if (currency === 'BTC') return value.toFixed(8);
    if (currency === 'ETH') return value.toFixed(6);
    if (['RUB', 'KZT', 'TRY', 'AED', 'CNY', 'TJS'].includes(currency)) {
      return value.toLocaleString('ru-RU', { maximumFractionDigits: 0 });
    }
    return value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  };

  const swapCurrencies = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const openSelector = (type: 'from' | 'to') => {
    setSelectingFor(type);
    setModalVisible(true);
  };

  const selectCurrency = (code: Currency) => {
    if (selectingFor === 'from') {
      if (code === toCurrency) swapCurrencies();
      else setFromCurrency(code);
    } else {
      if (code === fromCurrency) swapCurrencies();
      else setToCurrency(code);
    }
    setModalVisible(false);
  };

  const handleExchange = async () => {
    if (loading) {
      Alert.alert('Курсы загружаются', 'Подождите несколько секунд и повторите обмен.');
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Ошибка', 'Введите сумму обмена.');
      return;
    }

    if (!Number.isFinite(result) || result <= 0 || !Number.isFinite(pairRate) || pairRate <= 0) {
      Alert.alert('Ошибка', 'Не удалось рассчитать курс. Обновите курсы и попробуйте снова.');
      return;
    }

    setSubmitting(true);
    try {
      const balance = await getBalance(fromCurrency);
      if (balance < parsedAmount) {
        Alert.alert(
          'Недостаточно средств',
          `На балансе ${balance.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${fromCurrency}`
        );
        return;
      }

      await addToBalance(fromCurrency, -parsedAmount);
      await addToBalance(toCurrency, result);
      await createTransaction({
        type: 'exchange',
        title: 'Обмен валют',
        amount: parsedAmount,
        currency: fromCurrency,
        fromCurrency,
        toCurrency,
        fromAmount: parsedAmount,
        toAmount: result,
        rate: pairRate,
        details: `${formatAmount(parsedAmount, fromCurrency)} ${fromCurrency} -> ${formatAmount(result, toCurrency)} ${toCurrency}`,
      });

      setAmount('');
      Alert.alert(
        'Обмен выполнен',
        `${formatAmount(parsedAmount, fromCurrency)} ${fromCurrency} -> ${formatAmount(result, toCurrency)} ${toCurrency}\n\nКурс: 1 ${fromCurrency} ≈ ${pairRate.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${toCurrency}`
      );
    } catch (error: any) {
      Alert.alert('Ошибка', error?.message ?? 'Не удалось выполнить обмен.');
    } finally {
      setSubmitting(false);
    }
  };

  const sourceText = source === 'live' ? 'Live API' : source === 'cache' ? 'Кэш' : 'Fallback';

  return (
    <>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Обмен валют</Text>
          <TouchableOpacity style={styles.refreshBtn} onPress={refreshRates}>
            <Ionicons name="refresh" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.calcCard}>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor="#555"
            />
            <TouchableOpacity style={styles.currencyBtn} onPress={() => openSelector('from')}>
              <Text style={styles.currencyIcon}>{currencies.find(c => c.code === fromCurrency)?.icon}</Text>
              <Text style={styles.currencyCode}>{fromCurrency}</Text>
              <Ionicons name="chevron-down" size={20} color="#888" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.swapBtn} onPress={swapCurrencies}>
            <Ionicons name="swap-vertical" size={32} color="#3b82f6" />
          </TouchableOpacity>

          <View style={styles.inputRow}>
            <Text style={styles.resultText}>{formatAmount(result, toCurrency)}</Text>
            <TouchableOpacity style={styles.currencyBtn} onPress={() => openSelector('to')}>
              <Text style={styles.currencyIcon}>{currencies.find(c => c.code === toCurrency)?.icon}</Text>
              <Text style={styles.currencyCode}>{toCurrency}</Text>
              <Ionicons name="chevron-down" size={20} color="#888" />
            </TouchableOpacity>
          </View>

          <View style={styles.rateBox}>
            <Text style={styles.rateText}>
              1 {fromCurrency} ≈ {pairRate.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {toCurrency}
            </Text>
            <View style={styles.bestBadge}>
              <Ionicons name="radio" size={15} color="#22c55e" />
              <Text style={styles.bestText}>{sourceText}</Text>
            </View>
          </View>

          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <TouchableOpacity
              style={[styles.exchangeBtn, submitting && styles.btnDisabled]}
              onPressIn={() => Animated.spring(scaleAnim, { toValue: 0.95, useNativeDriver: true }).start()}
              onPressOut={() => Animated.spring(scaleAnim, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
              onPress={handleExchange}
              disabled={submitting}
              activeOpacity={1}
            >
              <Text style={styles.exchangeBtnText}>
                {submitting ? 'Выполняем...' : `Обменять ${fromCurrency} -> ${toCurrency}`}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>

        <Text style={styles.sectionTitle}>Популярные направления</Text>
        {popularPairs.map((item, i) => {
          const rate = getPairRate(item.from, item.to, rates);
          return (
            <TouchableOpacity
              key={`${item.from}-${item.to}-${i}`}
              style={styles.popularCard}
              onPress={() => {
                setFromCurrency(item.from as Currency);
                setToCurrency(item.to as Currency);
                setAmount('1000');
              }}
            >
              <View>
                <Text style={styles.popularPair}>
                  {item.from} - {item.to}
                  {'hot' in item && item.hot && <Ionicons name="flame" size={18} color="#f59e0b" />}
                </Text>
                <Text style={styles.popularRate}>
                  1 {item.from} ≈ {rate.toLocaleString('ru-RU', { maximumFractionDigits: item.from === 'RUB' ? 6 : 2 })} {item.to}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <View style={{ height: 140 }} />
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Выберите валюту</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={currencies}
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.currencyItem} onPress={() => selectCurrency(item.code)}>
                  <View style={styles.currencyLeft}>
                    <View style={[styles.currencyCircle, { backgroundColor: item.color + '33' }]}>
                      <Text style={styles.currencyIconBig}>{item.icon}</Text>
                    </View>
                    <View>
                      <Text style={styles.currencyName}>{item.name}</Text>
                      <Text style={styles.currencyCodeSmall}>{item.code}</Text>
                    </View>
                  </View>
                  {(item.code === fromCurrency || item.code === toCurrency) && (
                    <Ionicons name="checkmark" size={24} color="#4ade80" />
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', paddingTop: 50 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  title: { fontSize: 34, fontWeight: '800', color: '#fff' },
  refreshBtn: { backgroundColor: '#1e1e1e', width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  calcCard: { backgroundColor: '#111', margin: 20, borderRadius: 24, padding: 24 },
  inputRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8 },
  input: { fontSize: 38, fontWeight: '900', color: '#fff', flex: 1, minWidth: 0 },
  currencyBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e1e1e', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
  currencyIcon: { fontSize: 26, marginRight: 8 },
  currencyCode: { color: '#fff', fontSize: 17, fontWeight: '700' },
  swapBtn: { alignSelf: 'center', padding: 14, backgroundColor: '#1e1e1e', borderRadius: 20, marginVertical: 14 },
  resultText: { fontSize: 38, fontWeight: '900', color: '#4ade80', flex: 1, minWidth: 0 },
  rateBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginVertical: 20 },
  rateText: { color: '#888', fontSize: 15, flex: 1 },
  bestBadge: { flexDirection: 'row', alignItems: 'center' },
  bestText: { color: '#22c55e', fontWeight: 'bold', marginLeft: 6 },
  exchangeBtn: { backgroundColor: '#22c55e', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginTop: 6 },
  btnDisabled: { opacity: 0.65 },
  exchangeBtnText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  sectionTitle: { fontSize: 22, fontWeight: '800', color: '#fff', paddingHorizontal: 20, marginBottom: 12 },
  popularCard: { backgroundColor: '#111', marginHorizontal: 20, padding: 18, borderRadius: 16, marginBottom: 10 },
  popularPair: { color: '#fff', fontSize: 18, fontWeight: '700' },
  popularRate: { color: '#888', fontSize: 14, marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#111', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingBottom: 16 },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: '#fff' },
  currencyItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 16 },
  currencyLeft: { flexDirection: 'row', alignItems: 'center' },
  currencyCircle: { width: 52, height: 52, borderRadius: 26, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  currencyIconBig: { fontSize: 24 },
  currencyName: { color: '#fff', fontSize: 16, fontWeight: '600' },
  currencyCodeSmall: { color: '#888', fontSize: 14, marginTop: 2 },
});
