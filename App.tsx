import React, { useState, useEffect, useMemo, createContext, useContext } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  SafeAreaView,
  TextInput,
  Animated,
  Platform,
  Appearance,
  Switch,
} from 'react-native';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

// === Контекст темы ===
type ThemeType = 'light' | 'dark' | 'auto';
const ThemeContext = createContext<{
  theme: ThemeType;
  setTheme: (t: ThemeType) => void;
  isDark: boolean;
}>({ theme: 'auto', setTheme: () => {}, isDark: false });

// === Типы ===
type Product = {
  id: string;
  title: string;
  price: number;
  rating: number;
  image: string;
  description: string;
};

type CartItem = Product & { quantity: number };

// === Данные ===
const PRODUCTS: Product[] = [
  {
    id: '1',
    title: 'iPhone 15 Pro',
    price: 1099,
    rating: 4.8,
    image: 'https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/iphone-15-pro-finish-select-202309-6-7inch-blacktitanium?wid=5120&hei=2880&fmt=p-jpg&qlt=80&.v=1692910036332',
    description: 'Титановый корпус, A17 Pro, камера 48 МП.',
  },
  {
    id: '2',
    title: 'MacBook Air M2',
    price: 1199,
    rating: 4.9,
    image: 'https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/macbook-air-m2-midnight-config?wid=840&hei=560&fmt=jpeg&qlt=90&.v=1664483180018',
    description: 'M2 чип, 13.6" Liquid Retina, до 18 ч работы.',
  },
  {
    id: '3',
    title: 'AirPods Pro 2',
    price: 249,
    rating: 4.7,
    image: 'https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/MQD83?wid=532&hei=582&fmt=jpeg&qlt=90&.v=1660803964081',
    description: 'Активное шумоподавление, пространственный звук.',
  },
  {
    id: '4',
    title: 'Apple Watch Series 9',
    price: 399,
    rating: 4.6,
    image: 'https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/watch-s9-aluminum-midnight-sport?wid=5120&hei=3280&fmt=p-jpg&qlt=80&.v=1693529850921',
    description: 'S9 чип, дисплей Always-On, датчик кислорода.',
  },
];

// === Хук корзины ===
const useCart = () => {
  const [cart, setCart] = useState<CartItem[]>([]);

  useEffect(() => {
    loadCart();
  }, []);

  const loadCart = async () => {
    try {
      const data = await AsyncStorage.getItem('cart');
      if (data) setCart(JSON.parse(data));
    } catch {}
  };

  const saveCart = async (newCart: CartItem[]) => {
    try {
      await AsyncStorage.setItem('cart', JSON.stringify(newCart));
      setCart(newCart);
    } catch {}
  };

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === product.id);
      if (existing) {
        return prev.map(i =>
          i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (id: string) => {
    setCart(prev => {
      const item = prev.find(i => i.id === id);
      if (item && item.quantity > 1) {
        return prev.map(i => (i.id === id ? { ...i, quantity: i.quantity - 1 } : i));
      }
      return prev.filter(i => i.id !== id);
    });
  };

  const clearCart = () => setCart([]);

  return { cart, addToCart, removeFromCart, clearCart, saveCart };
};

// === Экран: Главная ===
function HomeScreen() {
  const { isDark } = useContext(ThemeContext);
  return (
    <SafeAreaView style={[styles.container, isDark && styles.darkContainer]}>
      <Text style={[styles.title, isDark && styles.darkText]}>Магазин Техники</Text>
      <Text style={[styles.subtitle, isDark && styles.darkSubtitle]}>
        Лучшие гаджеты 2025
      </Text>
      <Image
        source={{ uri: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800' }}
        style={styles.heroImage}
      />
      <Text style={styles.heroText}>Скидки до 30%</Text>
    </SafeAreaView>
  );
}

// === Экран: Каталог с поиском ===
function CatalogScreen({ navigation }: any) {
  const [search, setSearch] = useState('');
  const { isDark } = useContext(ThemeContext);
  const { addToCart } = useCart();

  const filtered = useMemo(() => {
    return PRODUCTS.filter(p =>
      p.title.toLowerCase().includes(search.toLowerCase())
    );
  }, [search]);

  const renderItem = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={[styles.productCard, isDark && styles.darkCard]}
      onPress={() => navigation.navigate('Detail', { product: item })}
    >
      <Image source={{ uri: item.image }} style={styles.productImage} />
      <View style={styles.productInfo}>
        <Text style={[styles.productTitle, isDark && styles.darkText]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.productPrice}>${item.price}</Text>
        <View style={styles.rating}>
          <Ionicons name="star" size={16} color="#f59e0b" />
          <Text style={styles.ratingText}>{item.rating}</Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => addToCart(item)}
        >
          <Ionicons name="cart" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, isDark && styles.darkContainer]}>
      <Text style={[styles.title, isDark && styles.darkText]}>Каталог</Text>
      <TextInput
        style={[styles.searchInput, isDark && styles.darkInput]}
        placeholder="Поиск..."
        placeholderTextColor="#888"
        value={search}
        onChangeText={setSearch}
      />
      <FlatList
        data={filtered}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

// === Экран: Детали с анимацией ===
function DetailScreen({ route, navigation }: any) {
  const { product } = route.params;
  const fadeAnim = new Animated.Value(0);
  const scaleAnim = new Animated.Value(0.9);
  const { isDark } = useContext(ThemeContext);
  const { addToCart } = useCart();

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 8, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <SafeAreaView style={[styles.container, isDark && styles.darkContainer]}>
      <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
        <Image source={{ uri: product.image }} style={styles.detailImage} />
        <View style={styles.detailContent}>
          <Text style={[styles.detailTitle, isDark && styles.darkText]}>
            {product.title}
          </Text>
          <Text style={styles.detailPrice}>${product.price}</Text>
          <View style={styles.rating}>
            <Ionicons name="star" size={20} color="#f59e0b" />
            <Text style={styles.ratingText}>{product.rating} / 5.0</Text>
          </View>
          <Text style={[styles.detailDescription, isDark && styles.darkSubtitle]}>
            {product.description}
          </Text>
          <TouchableOpacity
            style={styles.buyButton}
            onPress={() => {
              addToCart(product);
              navigation.goBack();
            }}
          >
            <Text style={styles.buyButtonText}>Добавить в корзину</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

// === Экран: Корзина ===
function CartScreen() {
  const { cart, removeFromCart, clearCart } = useCart();
  const { isDark } = useContext(ThemeContext);

  const total = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const renderItem = ({ item }: { item: CartItem }) => (
    <View style={[styles.cartItem, isDark && styles.darkCard]}>
      <Image source={{ uri: item.image }} style={styles.cartImage} />
      <View style={styles.cartInfo}>
        <Text style={[styles.cartTitle, isDark && styles.darkText]} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.cartPrice}>${item.price} × {item.quantity}</Text>
      </View>
      <TouchableOpacity onPress={() => removeFromCart(item.id)}>
        <Ionicons name="remove-circle" size={24} color="#ef4444" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, isDark && styles.darkContainer]}>
      <Text style={[styles.title, isDark && styles.darkText]}>Корзина</Text>
      <FlatList
        data={cart}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        ListEmptyComponent={
          <Text style={[styles.empty, isDark && styles.darkSubtitle]}>Корзина пуста</Text>
        }
      />
      {cart.length > 0 && (
        <>
          <View style={styles.total}>
            <Text style={[styles.totalText, isDark && styles.darkText]}>Итого:</Text>
            <Text style={styles.totalPrice}>${total}</Text>
          </View>
          <TouchableOpacity style={styles.clearButton} onPress={clearCart}>
            <Text style={styles.clearButtonText}>Очистить</Text>
          </TouchableOpacity>
        </>
      )}
    </SafeAreaView>
  );
}

// === Экран: Настройки ===
function SettingsScreen() {
  const { theme, setTheme, isDark } = useContext(ThemeContext);

  return (
    <SafeAreaView style={[styles.container, isDark && styles.darkContainer]}>
      <Text style={[styles.title, isDark && styles.darkText]}>Настройки</Text>
      <View style={styles.setting}>
        <Text style={[styles.settingText, isDark && styles.darkText]}>Темная тема</Text>
        <Switch
          value={theme === 'dark' || (theme === 'auto' && isDark)}
          onValueChange={v => setTheme(v ? 'dark' : 'light')}
        />
      </View>
      <View style={styles.setting}>
        <Text style={[styles.settingText, isDark && styles.darkText]}>Авто</Text>
        <Switch value={theme === 'auto'} onValueChange={v => setTheme(v ? 'auto' : 'light')} />
      </View>
    </SafeAreaView>
  );
}

// === Drawer Content ===
function DrawerContent(props: any) {
  const { isDark } = useContext(ThemeContext);
  const { cart } = useCart();

  return (
    <SafeAreaView style={[styles.drawer, isDark && styles.darkDrawer]}>
      <View style={styles.drawerHeader}>
        <Ionicons name="storefront" size={32} color="#3b82f6" />
        <Text style={styles.drawerTitle}>Магазин</Text>
      </View>
      <TouchableOpacity style={styles.drawerItem} onPress={() => props.navigation.navigate('Home')}>
        <Ionicons name="home" size={24} color="#fff" />
        <Text style={styles.drawerText}>Главная</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.drawerItem} onPress={() => props.navigation.navigate('Catalog')}>
        <Ionicons name="grid" size={24} color="#fff" />
        <Text style={styles.drawerText}>Каталог</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.drawerItem} onPress={() => props.navigation.navigate('Cart')}>
        <Ionicons name="cart" size={24} color="#fff" />
        <Text style={styles.drawerText}>Корзина ({cart.length})</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.drawerItem} onPress={() => props.navigation.navigate('Settings')}>
        <Ionicons name="settings" size={24} color="#fff" />
        <Text style={styles.drawerText}>Настройки</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

// === Навигация ===
const Drawer = createDrawerNavigator();
const Stack = createNativeStackNavigator();

function AppNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Main" component={DrawerNavigator} />
      <Stack.Screen name="Detail" component={DetailScreen} />
    </Stack.Navigator>
  );
}

function DrawerNavigator() {
  return (
    <Drawer.Navigator
      drawerContent={ props   => <DrawerContent {...props } />}
      screenOptions={{ headerShown: false }}
    >
      <Drawer.Screen name="Home" component={HomeScreen} />
      <Drawer.Screen name="Catalog" component={CatalogScreen} />
      <Drawer.Screen name="Cart" component={CartScreen} />
      <Drawer.Screen name="Settings" component={SettingsScreen} />
    </Drawer.Navigator>
  );
}

// === Основное приложение ===
export default function App() {
  const [theme, setTheme] = useState<ThemeType>('auto');
  const systemTheme = Appearance.getColorScheme();
  const isDark = theme === 'dark' || (theme === 'auto' && systemTheme === 'dark');

  const navigationTheme = isDark ? DarkTheme : DefaultTheme;

  return (
    <ThemeContext.Provider value={{ theme, setTheme, isDark }}>
      <NavigationContainer theme={navigationTheme}>
        <AppNavigator />
      </NavigationContainer>
    </ThemeContext.Provider>
  );
}

// === Стили ===
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  darkContainer: { backgroundColor: '#0a0a0a' },
  title: { fontSize: 28, fontWeight: '800', color: '#000', textAlign: 'center', marginTop: 20 },
  darkText: { color: '#fff' },
  subtitle: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 20 },
  darkSubtitle: { color: '#aaa' },
  heroImage: { width: '100%', height: 200, borderRadius: 20, marginBottom: 15 },
  heroText: { fontSize: 18, color: '#3b82f6', textAlign: 'center', fontWeight: '600' },
  searchInput: {
    backgroundColor: '#f3f4f6',
    padding: 14,
    borderRadius: 16,
    marginVertical: 16,
    fontSize: 16,
  },
  darkInput: { backgroundColor: '#1a1a1a', color: '#fff' },
  productCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8 },
      android: { elevation: 4 },
    }),
  },
  darkCard: { backgroundColor: '#1a1a1a' },
  productImage: { width: '100%', height: 180 },
  productInfo: { padding: 16, position: 'relative' },
  productTitle: { fontSize: 18, color: '#000', fontWeight: '600', marginBottom: 6 },
  productPrice: { fontSize: 20, color: '#10b981', fontWeight: '700', marginBottom: 6 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingText: { color: '#f59e0b', fontWeight: '600' },
  addButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: '#3b82f6',
    padding: 8,
    borderRadius: 12,
  },
  detailImage: { width: '100%', height: 300, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  detailContent: { padding: 20 },
  detailTitle: { fontSize: 26, fontWeight: '800', color: '#000', marginBottom: 8 },
  detailPrice: { fontSize: 32, color: '#10b981', fontWeight: '700', marginBottom: 12 },
  detailDescription: { fontSize: 16, color: '#666', lineHeight: 24, marginBottom: 30 },
  buyButton: {
    backgroundColor: '#3b82f6',
    padding: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  buyButtonText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  cartItem: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    alignItems: 'center',
  },
  cartImage: { width: 60, height: 60, borderRadius: 12, marginRight: 16 },
  cartInfo: { flex: 1 },
  cartTitle: { fontSize: 16, color: '#000', fontWeight: '600' },
  cartPrice: { fontSize: 14, color: '#10b981', fontWeight: '600' },
  total: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, backgroundColor: '#f3f4f6', borderRadius: 16, marginTop: 10 },
  totalText: { fontSize: 18, fontWeight: '700', color: '#000' },
  totalPrice: { fontSize: 20, fontWeight: '700', color: '#10b981' },
  clearButton: { backgroundColor: '#ef4444', padding: 16, borderRadius: 16, marginTop: 10, alignItems: 'center' },
  clearButtonText: { color: '#fff', fontWeight: '700' },
  empty: { textAlign: 'center', marginTop: 50, fontSize: 16, color: '#666' },
  drawer: { flex: 1, backgroundColor: '#111', padding: 20 },
  darkDrawer: { backgroundColor: '#000' },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 30 },
  drawerTitle: { fontSize: 24, fontWeight: '700', color: '#fff', marginLeft: 10 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
  drawerText: { color: '#fff', marginLeft: 16, fontSize: 16 },
  setting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  settingText: { fontSize: 18, color: '#000' },
});