import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getTransactions, Transaction } from '../database/transactionService';

const typeMeta = {
  deposit: { icon: 'arrow-down-circle-outline', color: '#22c55e', label: 'Пополнение' },
  exchange: { icon: 'swap-horizontal-outline', color: '#3b82f6', label: 'Обмен' },
  withdraw: { icon: 'arrow-up-circle-outline', color: '#ef4444', label: 'Вывод' },
  transfer: { icon: 'send-outline', color: '#8b5cf6', label: 'Перевод' },
} as const;

export default function HistoryScreen() {
  const [items, setItems] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const rows = await getTransactions(100);
    setItems(rows);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const renderItem = ({ item }: { item: Transaction }) => {
    const meta = typeMeta[item.type] ?? typeMeta.transfer;
    const statusColor = item.status === 'completed' ? '#22c55e' : item.status === 'pending' ? '#f59e0b' : '#ef4444';

    const hasConversion =
      !!item.from_currency &&
      !!item.to_currency &&
      Number.isFinite(item.from_amount as number) &&
      Number.isFinite(item.to_amount as number);

    return (
      <View style={styles.card}>
        <View style={[styles.iconWrap, { backgroundColor: `${meta.color}22` }]}>
          <Ionicons name={meta.icon as any} size={24} color={meta.color} />
        </View>
        <View style={styles.content}>
          <View style={styles.row}>
            <Text style={styles.title}>{item.title || meta.label}</Text>
            {hasConversion ? (
              <Text style={styles.amount}>
                {(item.from_amount as number).toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {item.from_currency}
                {' → '}
                {(item.to_amount as number).toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {item.to_currency}
              </Text>
            ) : (
              <Text style={styles.amount}>
                {item.amount.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {item.currency}
              </Text>
            )}
          </View>
          {hasConversion && Number.isFinite(item.rate as number) && (
            <Text style={styles.details}>
              Курс: 1 {item.from_currency} ≈ {(item.rate as number).toLocaleString('ru-RU', { maximumFractionDigits: 6 })} {item.to_currency}
            </Text>
          )}
          {!!item.details && <Text style={styles.details}>{item.details}</Text>}
          <View style={styles.metaRow}>
            <Text style={styles.date}>{item.created_at}</Text>
            <Text style={[styles.status, { color: statusColor }]}>
              {item.status === 'completed' ? 'Выполнено' : item.status === 'pending' ? 'В обработке' : 'Ошибка'}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>История операций</Text>
        <Text style={styles.subtitle}>Все пополнения, обмены, переводы и выводы</Text>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={items.length ? styles.list : styles.emptyList}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#4ade80" />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={54} color="#334155" />
            <Text style={styles.emptyTitle}>Операций пока нет</Text>
            <Text style={styles.emptyText}>Сделайте пополнение, обмен или перевод.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingTop: 60, paddingHorizontal: 20, paddingBottom: 18 },
  screenTitle: { color: '#fff', fontSize: 32, fontWeight: '800' },
  subtitle: { color: '#94a3b8', marginTop: 6, fontSize: 15 },
  list: { paddingHorizontal: 20, paddingBottom: 120 },
  emptyList: { flexGrow: 1, paddingHorizontal: 20 },
  card: { flexDirection: 'row', backgroundColor: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 12 },
  iconWrap: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  content: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  title: { color: '#fff', fontSize: 16, fontWeight: '700', flex: 1 },
  amount: { color: '#fff', fontSize: 15, fontWeight: '700' },
  details: { color: '#cbd5e1', marginTop: 6, lineHeight: 20 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 12 },
  date: { color: '#64748b', fontSize: 12, flex: 1 },
  status: { fontSize: 12, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: '#cbd5e1', fontSize: 18, fontWeight: '700', marginTop: 14 },
  emptyText: { color: '#64748b', marginTop: 6, textAlign: 'center' },
});
