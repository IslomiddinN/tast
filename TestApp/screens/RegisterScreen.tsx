import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { saveUser } from '../database/userService';
import { resetLocalAccountData } from '../database/accountResetService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export default function RegisterScreen({ navigation, setIsLoggedIn }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || !password || !confirmPassword) {
      Alert.alert('Ошибка', 'Заполните все поля.');
      return;
    }
    if (!trimmedEmail.includes('@')) {
      Alert.alert('Ошибка', 'Введите корректный email.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Ошибка', 'Пароль должен быть не короче 6 символов.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Ошибка', 'Пароли не совпадают.');
      return;
    }

    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });

        if (error) {
          Alert.alert('Ошибка регистрации', error.message);
          return;
        }

        const token = data.session?.access_token;
        if (!token) {
          Alert.alert('Проверьте почту', 'Подтвердите регистрацию по ссылке из письма, затем войдите.');
          navigation.navigate('Login');
          return;
        }

        await AsyncStorage.setItem('userToken', token);
        await AsyncStorage.setItem('lastUserEmail', trimmedEmail);
        await AsyncStorage.removeItem('isGuest');
        await resetLocalAccountData();
        await saveUser(trimmedEmail, token, data.user?.id);
        setIsLoggedIn(true);
        return;
      }

      const existingUser = await AsyncStorage.getItem('user');
      if (existingUser) {
        Alert.alert('Ошибка', 'Пользователь уже существует.');
        return;
      }

      await AsyncStorage.setItem('user', JSON.stringify({ email: trimmedEmail, password }));
      await AsyncStorage.setItem('userToken', 'mock-jwt-token');
      await AsyncStorage.setItem('lastUserEmail', trimmedEmail);
      await AsyncStorage.removeItem('isGuest');
      await resetLocalAccountData();
      await saveUser(trimmedEmail, 'mock-jwt-token');
      setIsLoggedIn(true);
    } catch (err: any) {
      Alert.alert('Ошибка', err.message ?? 'Не удалось зарегистрироваться.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="contain" />
      <Text style={styles.title}>Регистрация</Text>

      <View style={styles.inputContainer}>
        <Ionicons name="mail-outline" size={20} color="#888" />
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#888"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </View>

      <View style={styles.inputContainer}>
        <Ionicons name="lock-closed-outline" size={20} color="#888" />
        <TextInput
          style={styles.input}
          placeholder="Пароль"
          placeholderTextColor="#888"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPass}
        />
      </View>

      <View style={styles.inputContainer}>
        <Ionicons name="lock-closed-outline" size={20} color="#888" />
        <TextInput
          style={styles.input}
          placeholder="Повторите пароль"
          placeholderTextColor="#888"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!showPass}
        />
        <TouchableOpacity onPress={() => setShowPass(!showPass)}>
          <Ionicons name={showPass ? 'eye-off' : 'eye'} size={20} color="#888" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.btn} onPress={handleRegister} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Зарегистрироваться</Text>}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Уже есть аккаунт? Войти</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 30, justifyContent: 'center' },
  logo: { width: 100, height: 100, alignSelf: 'center', marginBottom: 30, borderRadius: 50, backgroundColor: '#1e293b' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 40 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 16, paddingHorizontal: 15, marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
  input: { flex: 1, color: '#fff', fontSize: 16, paddingVertical: 16, marginLeft: 10 },
  btn: { backgroundColor: '#10b981', padding: 18, borderRadius: 16, alignItems: 'center', marginTop: 20, minHeight: 58 },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  link: { color: '#3b82f6', textAlign: 'center', marginTop: 15 },
});
