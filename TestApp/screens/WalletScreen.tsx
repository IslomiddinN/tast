import React, { useCallback, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from '@react-navigation/native';
import { addToBalance, getBalances } from '../database/balanceService';
import { createTransaction, getTransactions, Transaction } from '../database/transactionService';
import { usePersistedState } from '../hooks/usePersistedState';
import { useRates } from '../hooks/useRates';

const depositInfo = {
  USDT: { address: 'TR7NHqjeKQxGTCi7c5LnMhC7i8Va3T', network: 'TRC20' },
  RUB: { type: 'СБП', phone: '+7 999 777-88-99', name: 'Иван И.' },
  USD: { type: 'Наличные', location: 'Москва / Душанбе. Напишите в поддержку для встречи.' },
  TJS: { type: 'Наличные', location: 'Душанбе, рынок Корвон, павильон 42' },
};

const assetMeta: Record<string, { name: string; icon: string; color: string }> = {
  RUB: { name: 'Российский рубль', icon: '₽', color: '#22c55e' },
  USD: { name: 'Доллар США', icon: '$', color: '#3b82f6' },
  USDT: { name: 'Tether USDT', icon: '₮', color: '#26a17b' },
  TJS: { name: 'Таджикский сомони', icon: 'TJS', color: '#f59e0b' },
  BTC: { name: 'Bitcoin', icon: '₿', color: '#f97316' },
  ETH: { name: 'Ethereum', icon: 'Ξ', color: '#8b5cf6' },
  XRP: { name: 'XRP', icon: 'XRP', color: '#60a5fa' },
};

export default function WalletScreen({ navigation }: any) {
  const [hideBalance, setHideBalance] = usePersistedState('wallet.hideBalance', false);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = usePersistedState<string>('wallet.selectedCurrency', 'USDT');
  const [refreshing, setRefreshing] = useState(false);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [depositAmount, setDepositAmount] = usePersistedState('wallet.depositAmount', '');
  const [fadeAnim] = useState(new Animated.Value(0));
  const { rates, refreshRates } = useRates();

  const loadData = useCallback(async () => {
    const [balanceRows, txRows] = await Promise.all([
      getBalances(),
      getTransactions(5),
      refreshRates(),
    ]);
    setBalances(balanceRows);
    setTransactions(txRows);
  }, [refreshRates]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }).start();
    }, [fadeAnim, loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const totalRUB = Object.entries(balances).reduce((sum, [cur, amount]) => {
    return sum + amount * (rates[cur] || 1);
  }, 0);
  const totalUSD = rates.USD ? (totalRUB / rates.USD).toFixed(0) : '0';

  const assets = Object.entries(balances)
    .filter(([, amount]) => amount > 0)
    .map(([code, balance]) => ({
      code,
      balance,
      rubValue: balance * (rates[code] || 1),
      ...(assetMeta[code] || { name: code, icon: code, color: '#64748b' }),
    }));

  const copyText = async (text: string) => {
    await Clipboard.setStringAsync(text);
    Alert.alert('Скопировано', 'Данные добавлены в буфер обмена.');
  };

  const confirmUsdtDeposit = async () => {
    const value = Number(depositAmount.replace(/\s/g, '').replace(',', '.'));

    if (!Number.isFinite(value) || value <= 0) {
      Alert.alert('Ошибка', 'Введите сумму пополнения USDT.');
      return;
    }

    await addToBalance('USDT', value);
    await createTransaction({
      type: 'deposit',
      title: 'Пополнение USDT',
      amount: value,
      currency: 'USDT',
      details: `Баланс пополнен на ${value.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} USDT`,
    });
    setDepositAmount('');
    await loadData();
    setModalVisible(false);
    Alert.alert('Готово', 'Пополнение сохранено в балансе.');
  };

  const selectedDepositInfo = depositInfo[selectedCurrency as keyof typeof depositInfo];

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#4ade80']} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Кошелёк</Text>
          <TouchableOpacity onPress={() => setHideBalance(!hideBalance)}>
            <Ionicons name={hideBalance ? 'eye-off' : 'eye'} size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Общий баланс</Text>
          <Text style={styles.balanceValue}>
            {hideBalance ? '••• ••• ₽' : `₽${totalRUB.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}`}
          </Text>
          <Text style={styles.balanceUSD}>≈ ${totalUSD} USD</Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.action} onPress={() => { setSelectedCurrency('USDT'); setModalVisible(true); }}>
            <Ionicons name="add-circle" size={34} color="#4ade80" />
            <Text style={styles.actionText}>Пополнить</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('Exchange')}>
            <Ionicons name="swap-horizontal" size={32} color="#60a5fa" />
            <Text style={styles.actionText}>Обмен</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('Withdraw')}>
            <Ionicons name="arrow-up-circle" size={32} color="#ef4444" />
            <Text style={styles.actionText}>Вывести</Text>
          </TouchableOpacity>
        </View>

        {assets.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="wallet-outline" size={48} color="#334155" />
            <Text style={styles.emptyText}>Нет активов</Text>
            <Text style={styles.emptySubtext}>Пополните кошелёк, чтобы начать.</Text>
          </View>
        ) : (
          assets.map((asset) => (
            <TouchableOpacity
              key={asset.code}
              style={styles.assetCard}
              onPress={() => {
                if (depositInfo[asset.code as keyof typeof depositInfo]) {
                  setSelectedCurrency(asset.code);
                  setModalVisible(true);
                }
              }}
            >
              <View style={styles.assetLeft}>
                <View style={[styles.iconBg, { backgroundColor: `${asset.color}33` }]}>
                  <Text style={styles.icon}>{asset.icon}</Text>
                </View>
                <View>
                  <Text style={styles.assetName}>{asset.name}</Text>
                  <Text style={styles.assetAmount}>
                    {hideBalance ? '••• •••' : asset.balance.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {asset.code}
                  </Text>
                </View>
              </View>
              <Text style={styles.assetValue}>₽{asset.rubValue.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}</Text>
            </TouchableOpacity>
          ))
        )}

        {transactions.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Последние операции</Text>
            {transactions.map((tx) => (
              <View key={tx.id} style={styles.txCard}>
                <View style={styles.txIcon}>
                  <Ionicons name="receipt-outline" size={22} color="#3b82f6" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>{tx.title}</Text>
                  <Text style={styles.txTime}>{tx.created_at}</Text>
                </View>
                <Text style={styles.txAmount}>{tx.amount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {tx.currency}</Text>
              </View>
            ))}
          </>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={30} color="#fff" />
            </TouchableOpacity>

            <Text style={styles.modalTitle}>Пополнить {selectedCurrency}</Text>

            {selectedCurrency === 'USDT' && (
              <>
                <Text style={styles.warning}>Только сеть TRC20</Text>
                <View style={styles.qrContainer}>
                  <QRCode
                    value={depositInfo.USDT.address}
                    size={210}
                    backgroundColor="#ffffff"
                    color="#000000"
                  />
                </View>
                <Text style={styles.address} selectable>{depositInfo.USDT.address}</Text>
                <TouchableOpacity style={styles.copyBtn} onPress={() => copyText(depositInfo.USDT.address)}>
                  <Ionicons name="copy" size={20} color="#fff" />
                  <Text style={styles.copyText}>Копировать адрес</Text>
                </TouchableOpacity>
                <TextInput
                  style={styles.depositInput}
                  value={depositAmount}
                  onChangeText={setDepositAmount}
                  keyboardType="decimal-pad"
                  placeholder="Сумма USDT"
                  placeholderTextColor="#64748b"
                />
                <TouchableOpacity style={styles.confirmDepositBtn} onPress={confirmUsdtDeposit}>
                  <Ionicons name="checkmark-circle" size={20} color="#fff" />
                  <Text style={styles.confirmDepositText}>Я пополнил</Text>
                </TouchableOpacity>
              </>
            )}

            {selectedCurrency === 'RUB' && selectedDepositInfo && (
              <>
                <Text style={styles.info}>Перевод по СБП</Text>
                <Text style={styles.bigPhone}>{depositInfo.RUB.phone}</Text>
                <Text style={styles.hint}>Получатель: {depositInfo.RUB.name}</Text>
                <TouchableOpacity style={styles.copyBtn} onPress={() => copyText(depositInfo.RUB.phone.replace(/[^0-9]/g, ''))}>
                  <Text style={styles.copyText}>Скопировать номер</Text>
                </TouchableOpacity>
              </>
            )}

            {(selectedCurrency === 'USD' || selectedCurrency === 'TJS') && selectedDepositInfo && (
              <Text style={styles.cashInfo}>{'location' in selectedDepositInfo ? selectedDepositInfo.location : ''}</Text>
            )}
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 50, paddingHorizontal: 20 },
  title: { fontSize: 32, fontWeight: '800', color: '#fff' },
  balanceCard: { backgroundColor: '#111', margin: 20, marginTop: 10, padding: 30, borderRadius: 20, alignItems: 'center' },
  balanceLabel: { color: '#888', fontSize: 16 },
  balanceValue: { fontSize: 40, fontWeight: '900', color: '#fff', marginVertical: 10 },
  balanceUSD: { color: '#888', fontSize: 18 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 20 },
  action: { alignItems: 'center' },
  actionText: { color: '#aaa', marginTop: 8, fontWeight: '600' },
  assetCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#111', marginHorizontal: 20, marginBottom: 12, padding: 18, borderRadius: 16 },
  assetLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  iconBg: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  icon: { fontSize: 24 },
  assetName: { color: '#fff', fontSize: 17, fontWeight: '600' },
  assetAmount: { color: '#888', fontSize: 14, marginTop: 4 },
  assetValue: { color: '#fff', fontWeight: '700' },
  emptyContainer: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { color: '#64748b', fontSize: 18, fontWeight: '600', marginTop: 16 },
  emptySubtext: { color: '#334155', fontSize: 14, marginTop: 8 },
  sectionTitle: { fontSize: 21, fontWeight: 'bold', color: '#fff', marginLeft: 20, marginTop: 20, marginBottom: 12 },
  txCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111', marginHorizontal: 20, padding: 16, borderRadius: 16, marginBottom: 10 },
  txIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1e293b', justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  txTitle: { color: '#fff', fontWeight: '600' },
  txTime: { color: '#666', fontSize: 12, marginTop: 2 },
  txAmount: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center', alignItems: 'center' },
  modal: { backgroundColor: '#111', width: '92%', borderRadius: 24, padding: 26, alignItems: 'center' },
  closeBtn: { position: 'absolute', top: 16, right: 16 },
  modalTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 20 },
  warning: { color: '#ef4444', fontWeight: 'bold', marginBottom: 16 },
  qrContainer: { backgroundColor: '#fff', padding: 14, borderRadius: 18, marginVertical: 10 },
  address: { color: '#3b82f6', fontSize: 14, letterSpacing: 0.5, marginTop: 10 },
  copyBtn: { flexDirection: 'row', backgroundColor: '#3b82f6', paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14, alignItems: 'center', gap: 10, marginTop: 18 },
  copyText: { color: '#fff', fontWeight: '600' },
  depositInput: { backgroundColor: '#0f172a', color: '#fff', width: '100%', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 18, marginTop: 16, borderWidth: 1, borderColor: '#334155', textAlign: 'center' },
  confirmDepositBtn: { flexDirection: 'row', backgroundColor: '#22c55e', paddingHorizontal: 24, paddingVertical: 15, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, width: '100%' },
  confirmDepositText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  info: { color: '#aaa', fontSize: 17, textAlign: 'center', marginVertical: 20 },
  bigPhone: { fontSize: 28, fontWeight: 'bold', color: '#fff', letterSpacing: 1 },
  hint: { color: '#888', marginTop: 10 },
  cashInfo: { color: '#fff', fontSize: 18, textAlign: 'center', lineHeight: 28, marginVertical: 30 },
});
