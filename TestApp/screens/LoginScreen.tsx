import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { saveUser } from '../database/userService';
import { resetGuestProfile } from '../database/profileService';
import { resetLocalAccountData } from '../database/accountResetService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface Props {
  navigation: any;
  setIsLoggedIn: (val: boolean) => void;
  onLogin?: (token: string) => Promise<void>;
}

export default function LoginScreen({ navigation, setIsLoggedIn, onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const finishLogin = async (userEmail: string, token: string, serverId?: string) => {
    const previousEmail = await AsyncStorage.getItem('lastUserEmail');
    const previousIsGuest = (await AsyncStorage.getItem('isGuest')) === '1';
    const isDifferentUser =
      previousIsGuest || (previousEmail !== null && previousEmail !== userEmail);

    if (isDifferentUser) {
      await resetLocalAccountData();
      await resetGuestProfile();
    }

    await AsyncStorage.setItem('userToken', token);
    await AsyncStorage.setItem('lastUserEmail', userEmail);
    await AsyncStorage.removeItem('isGuest');
    await saveUser(userEmail, token, serverId);
    setIsLoggedIn(true);
    onLogin?.(token).catch(error => console.warn('Background sync failed:', error));
  };

  const signInAsGuest = async () => {
    setLoading(true);
    try {
      await AsyncStorage.setItem('userToken', 'guest');
      await AsyncStorage.setItem('isGuest', '1');
      await resetLocalAccountData();
      await resetGuestProfile();
      await saveUser('guest@local', 'guest');
      setIsLoggedIn(true);
    } catch (err: any) {
      Alert.alert('Ошибка', err.message ?? 'Не удалось войти как гость.');
    } finally {
      setLoading(false);
    }
  };

  const signIn = async () => {
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || !password) {
      Alert.alert('Ошибка', 'Заполните email и пароль.');
      return;
    }

    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          Alert.alert('Ошибка входа', error.message);
          return;
        }

        const token = data.session?.access_token;
        if (!token) {
          Alert.alert('Ошибка входа', 'Не удалось получить сессию пользователя.');
          return;
        }

        await finishLogin(trimmedEmail, token, data.user?.id);
        return;
      }

      const stored = await AsyncStorage.getItem('user');
      if (!stored) {
        Alert.alert('Ошибка', 'Пользователь не найден. Зарегистрируйтесь.');
        return;
      }

      const user = JSON.parse(stored);
      if (user.email !== trimmedEmail || user.password !== password) {
        Alert.alert('Ошибка', 'Неверный email или пароль.');
        return;
      }

      await finishLogin(trimmedEmail, 'mock-jwt-token');
    } catch (err: any) {
      Alert.alert('Ошибка', err.message ?? 'Не удалось войти.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <View style={styles.container}>
        <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="contain" />

        <Text style={styles.title}>Вход</Text>

        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={22} color="#888" style={{ marginRight: 12 }} />
          <TextInput
            style={styles.input}
            placeholder="your@email.com"
            placeholderTextColor="#888"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoFocus
          />
        </View>

        <View style={styles.inputContainer}>
          <Ionicons name="lock-closed-outline" size={22} color="#888" style={{ marginRight: 12 }} />
          <TextInput
            style={styles.input}
            placeholder="Пароль"
            placeholderTextColor="#888"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
        </View>

        <TouchableOpacity style={styles.loginBtn} onPress={signIn} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginText}>Войти</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('Register')}>
          <Text style={styles.link}>Нет аккаунта? Зарегистрироваться</Text>
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>или</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity style={styles.guestBtn} onPress={signInAsGuest} disabled={loading}>
          <Ionicons name="person-outline" size={20} color="#cbd5e1" style={{ marginRight: 8 }} />
          <Text style={styles.guestText}>Войти как гость</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 30, justifyContent: 'center' },
  logo: { width: 120, height: 120, alignSelf: 'center', marginBottom: 48, borderRadius: 60, backgroundColor: '#1e293b' },
  title: { fontSize: 32, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 42 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 16, paddingHorizontal: 16, marginBottom: 18, borderWidth: 1, borderColor: '#334155' },
  input: { flex: 1, color: '#fff', fontSize: 18, paddingVertical: 18 },
  loginBtn: { backgroundColor: '#3b82f6', padding: 18, borderRadius: 16, alignItems: 'center', marginTop: 8, minHeight: 58 },
  loginText: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  link: { color: '#3b82f6', textAlign: 'center', marginTop: 20 },
  divider: { flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#334155' },
  dividerText: { color: '#94a3b8', marginHorizontal: 12, fontSize: 14 },
  guestBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#334155' },
  guestText: { color: '#cbd5e1', fontWeight: '600', fontSize: 16 },
});
