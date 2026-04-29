import React, { useCallback, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-chart-kit';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from '@react-navigation/native';
import { addToBalance, getBalances } from '../database/balanceService';
import { getNotifications, getUnreadNotificationCount, markAllNotificationsRead } from '../database/notificationService';
import { createTransaction } from '../database/transactionService';
import { usePersistedState } from '../hooks/usePersistedState';
import { useRates } from '../hooks/useRates';

const { width: screenWidth } = Dimensions.get('window');
const USDT_WALLET_ADDRESS = 'TR7NHqjeKQxGTCi7c5LnMhC7i8Va3T';

const chartConfig = {
  backgroundGradientFrom: '#0ea5e9',
  backgroundGradientTo: '#06b6d4',
  decimalPlaces: 0,
  color: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
  style: { borderRadius: 16 },
  propsForDots: { r: '4', strokeWidth: '2', stroke: '#ffffff' },
};

const currencyIcons: Record<string, any> = {
  RUB: require('../assets/icons/rub.png'),
  USD: require('../assets/icons/usd.png'),
  USDT: require('../assets/icons/usdt.png'),
  TJS: require('../assets/icons/tjs.png'),
  BTC: require('../assets/icons/btc.png'),
  ETH: require('../assets/icons/eth.png'),
  XRP: require('../assets/icons/xrp.png'),
};

export default function HomeScreen({ navigation }: any) {
  const [showQR, setShowQR] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [depositAmount, setDepositAmount] = usePersistedState('home.depositAmount', '');
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [fadeAnim] = useState(new Animated.Value(0));
  const { rates, refreshRates } = useRates();

  const loadData = useCallback(async () => {
    const [balanceRows, notificationRows, unread] = await Promise.all([
      getBalances(),
      getNotifications(),
      getUnreadNotificationCount(),
      refreshRates(),
    ]);
    setBalances(balanceRows);
    setNotifications(notificationRows.slice(0, 20));
    setUnreadCount(unread);
  }, [refreshRates]);

  const openNotifications = async () => {
    setShowNotifications(true);
    if (unreadCount > 0) {
      await markAllNotificationsRead();
      setUnreadCount(0);
    }
  };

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

  const totalRUB = Object.entries(balances).reduce((sum, [cur, amount]) => {
    return sum + amount * (rates[cur] || 1);
  }, 0);
  const totalUSD = totalRUB && rates.USD ? (totalRUB / rates.USD).toFixed(2) : '0';

  const activeAssets = Object.entries(balances).filter(([, amount]) => amount > 0);
  const chartData = activeAssets.length
    ? activeAssets.slice(0, 7).map(([, amount]) => Math.max(1, Math.round(amount)))
    : [1, 1, 1, 1, 1, 1, 1];

  const copyUsdtAddress = async () => {
    await Clipboard.setStringAsync(USDT_WALLET_ADDRESS);
    Alert.alert('Готово', 'Адрес USDT скопирован.');
  };

  const openInWallet = () => {
    Linking.openURL(`https://tronscan.org/#/address/${USDT_WALLET_ADDRESS}`)
      .catch(() => Alert.alert('Ошибка', 'Не удалось открыть TronScan.'));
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
    setShowQR(false);
    await loadData();
    Alert.alert('Готово', 'Пополнение сохранено в кошельке.');
  };

  const renderNotification = ({ item }: any) => (
    <View style={styles.notificationItem}>
      <View style={styles.notificationIcon}>
        <Ionicons name="notifications" size={23} color="#3b82f6" />
      </View>
      <View style={styles.notificationContent}>
        <Text style={styles.notificationTitle}>{item.title}</Text>
        <Text style={styles.notificationMessage}>{item.message}</Text>
        <Text style={styles.notificationDate}>{item.date}</Text>
      </View>
    </View>
  );

  return (
    <Animated.ScrollView style={[styles.container, { opacity: fadeAnim }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Добро пожаловать</Text>
          <Text style={styles.title}>Мои финансы</Text>
        </View>
        <TouchableOpacity style={styles.notificationBtn} onPress={openNotifications}>
          <Ionicons name="notifications-outline" size={24} color="#fff" />
          {unreadCount > 0 && (
            <View style={styles.notificationBadge}>
              <Text style={styles.notificationBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.chartContainer}>
        <View style={styles.chartHeader}>
          <Text style={styles.chartTitle}>Распределение активов</Text>
          <Text style={styles.chartChange}>{activeAssets.length} {activeAssets.length === 1 ? 'актив' : 'активов'}</Text>
        </View>
        <LineChart
          data={{
            labels: activeAssets.slice(0, 7).map(([code]) => code),
            datasets: [{ data: chartData }],
          }}
          width={screenWidth - 40}
          height={180}
          chartConfig={chartConfig}
          bezier
          style={styles.chart}
        />
      </View>

      <View style={styles.balanceCard}>
        <View style={styles.balanceHeader}>
          <Text style={styles.balanceLabel}>Общий баланс</Text>
          <Ionicons name="eye-outline" size={20} color="#94a3b8" />
        </View>
        <Text style={styles.balanceValue}>₽{totalRUB.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}</Text>
        <Text style={styles.balanceUSD}>≈ ${totalUSD}</Text>
      </View>

      <View style={styles.actionsContainer}>
        <TouchableOpacity style={[styles.actionButton, styles.depositButton]} onPress={() => setShowQR(true)}>
          <Ionicons name="add-circle-outline" size={30} color="#fff" />
          <Text style={styles.actionText}>Пополнить</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.withdrawButton]} onPress={() => navigation.navigate('Withdraw')}>
          <Ionicons name="remove-circle-outline" size={30} color="#fff" />
          <Text style={styles.actionText}>Вывести</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.transferButton]} onPress={() => navigation.navigate('Transfer')}>
          <Ionicons name="send-outline" size={30} color="#fff" />
          <Text style={styles.actionText}>Перевести</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.historyButton]} onPress={() => navigation.navigate('History')}>
          <Ionicons name="time-outline" size={30} color="#fff" />
          <Text style={styles.actionText}>История</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.assetsSection}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Ваши активы</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Wallet')}>
            <Text style={styles.seeAllText}>Все</Text>
          </TouchableOpacity>
        </View>

        {activeAssets.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Активов пока нет</Text>
          </View>
        ) : (
          activeAssets.map(([currency, amount]) => {
            const rubValue = amount * (rates[currency] || 1);
            return (
              <TouchableOpacity key={currency} style={styles.assetCard} onPress={() => navigation.navigate('Wallet')}>
                <View style={styles.assetLeft}>
                  <View style={styles.coinIconContainer}>
                    <Image source={currencyIcons[currency] || currencyIcons.USDT} style={styles.coinIcon} />
                  </View>
                  <View style={styles.assetInfo}>
                    <Text style={styles.assetName}>{currency}</Text>
                    <Text style={styles.assetBalance}>
                      {amount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {currency}
                    </Text>
                  </View>
                </View>
                <Text style={styles.assetUSD}>₽{rubValue.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}</Text>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <Modal visible={showQR} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.qrModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.qrTitle}>Пополнить USDT TRC20</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowQR(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.qrSubtitle}>Отправляйте USDT только в сети TRC20</Text>
            <View style={styles.qrContainer}>
              <QRCode
                value={USDT_WALLET_ADDRESS}
                size={200}
                backgroundColor="#ffffff"
                color="#000000"
              />
            </View>
            <View style={styles.addressContainer}>
              <Text style={styles.qrAddress} selectable>{USDT_WALLET_ADDRESS}</Text>
              <TouchableOpacity onPress={copyUsdtAddress}>
                <Ionicons name="copy-outline" size={20} color="#3b82f6" />
              </TouchableOpacity>
            </View>
            <View style={styles.qrButtons}>
              <TouchableOpacity style={styles.secondaryButton} onPress={copyUsdtAddress}>
                <Ionicons name="copy-outline" size={18} color="#3b82f6" />
                <Text style={styles.secondaryButtonText}>Копировать</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryButton} onPress={openInWallet}>
                <Ionicons name="open-outline" size={18} color="#fff" />
                <Text style={styles.primaryButtonText}>TronScan</Text>
              </TouchableOpacity>
            </View>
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
          </View>
        </View>
      </Modal>

      <Modal visible={showNotifications} animationType="slide">
        <View style={styles.notificationsModal}>
          <View style={styles.notificationsHeader}>
            <Text style={styles.notificationsTitle}>Уведомления</Text>
            <TouchableOpacity onPress={() => setShowNotifications(false)}>
              <Ionicons name="close" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
          <FlatList
            data={notifications}
            renderItem={renderNotification}
            keyExtractor={item => String(item.id)}
            contentContainerStyle={{ padding: 20 }}
            ListEmptyComponent={<Text style={styles.emptyText}>Уведомлений пока нет</Text>}
          />
        </View>
      </Modal>

      <View style={{ height: 110 }} />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 20, paddingTop: 60 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  greeting: { color: '#94a3b8', fontSize: 14, marginBottom: 4 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#fff' },
  notificationBtn: { backgroundColor: '#1e293b', padding: 12, borderRadius: 12, position: 'relative' },
  notificationBadge: { position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: '#ef4444', alignItems: 'center', justifyContent: 'center' },
  notificationBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  chartContainer: { backgroundColor: '#0ea5e9', padding: 20, borderRadius: 20, marginBottom: 20 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  chartTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  chartChange: { color: '#fff', fontSize: 14, fontWeight: '600', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  chart: { borderRadius: 16, marginLeft: -20 },
  balanceCard: { backgroundColor: '#1e293b', padding: 24, borderRadius: 20, marginBottom: 24 },
  balanceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  balanceLabel: { color: '#94a3b8', fontSize: 16, fontWeight: '500' },
  balanceValue: { color: '#fff', fontSize: 36, fontWeight: 'bold', marginBottom: 4 },
  balanceUSD: { color: '#64748b', fontSize: 18 },
  actionsContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 28, gap: 10 },
  actionButton: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 14 },
  depositButton: { backgroundColor: '#059669' },
  withdrawButton: { backgroundColor: '#dc2626' },
  transferButton: { backgroundColor: '#7c3aed' },
  historyButton: { backgroundColor: '#475569' },
  actionText: { color: '#fff', fontSize: 11, fontWeight: '600', marginTop: 6 },
  assetsSection: { marginBottom: 40 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  seeAllText: { color: '#3b82f6', fontSize: 14, fontWeight: '600' },
  emptyCard: { backgroundColor: '#1e293b', padding: 18, borderRadius: 16 },
  emptyText: { color: '#94a3b8', textAlign: 'center' },
  assetCard: { backgroundColor: '#1e293b', padding: 16, borderRadius: 16, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  assetLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  coinIconContainer: { backgroundColor: 'rgba(255,255,255,0.1)', padding: 8, borderRadius: 12, marginRight: 12 },
  coinIcon: { width: 32, height: 32 },
  assetInfo: { flex: 1 },
  assetName: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 2 },
  assetBalance: { color: '#64748b', fontSize: 14 },
  assetUSD: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.95)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  qrModal: { backgroundColor: '#1e293b', padding: 24, borderRadius: 24, width: '100%', maxWidth: 400, alignItems: 'center' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 8 },
  qrTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold', flex: 1, textAlign: 'center' },
  closeBtn: { padding: 4 },
  qrSubtitle: { color: '#94a3b8', textAlign: 'center', marginBottom: 20, fontSize: 14 },
  qrContainer: { backgroundColor: '#fff', padding: 16, borderRadius: 18, marginBottom: 18 },
  addressContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', padding: 12, borderRadius: 12, marginBottom: 16, gap: 8, width: '100%' },
  qrAddress: { color: '#e2e8f0', fontSize: 13, flex: 1, textAlign: 'center', fontFamily: 'monospace' },
  qrButtons: { flexDirection: 'row', gap: 12, marginBottom: 16, width: '100%' },
  primaryButton: { flex: 1, flexDirection: 'row', backgroundColor: '#3b82f6', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryButtonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  secondaryButton: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryButtonText: { color: '#3b82f6', fontWeight: '600', fontSize: 14 },
  depositInput: { backgroundColor: '#0f172a', color: '#fff', width: '100%', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 18, marginBottom: 12, borderWidth: 1, borderColor: '#334155', textAlign: 'center' },
  confirmDepositBtn: { flexDirection: 'row', backgroundColor: '#22c55e', paddingHorizontal: 24, paddingVertical: 15, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' },
  confirmDepositText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  notificationsModal: { flex: 1, backgroundColor: '#0f172a' },
  notificationsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 60, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  notificationsTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  notificationItem: { flexDirection: 'row', backgroundColor: '#1e293b', padding: 16, borderRadius: 16, marginBottom: 12 },
  notificationIcon: { justifyContent: 'center', marginRight: 16 },
  notificationContent: { flex: 1 },
  notificationTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  notificationMessage: { color: '#e2e8f0', fontSize: 14, marginTop: 4 },
  notificationDate: { color: '#64748b', fontSize: 12, marginTop: 8 },
});
