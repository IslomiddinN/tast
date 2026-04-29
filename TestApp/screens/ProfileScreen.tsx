// screens/ProfileScreen.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Image,
  ScrollView,
  Alert,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getProfile, saveProfile, seedProfile, resetGuestProfile, Profile, KycStatus } from '../database/profileService';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const KYC_STATUS_META: Record<KycStatus, { label: string; color: string; icon: IconName }> = {
  not_submitted: { label: 'Не пройдена', color: '#94a3b8', icon: 'shield-outline' },
  pending: { label: 'На проверке', color: '#f59e0b', icon: 'time-outline' },
  verified: { label: 'Верифицирован', color: '#22c55e', icon: 'shield-checkmark' },
  rejected: { label: 'Отклонена', color: '#ef4444', icon: 'shield-outline' },
};

const COLORS = {
  bg: '#08111f',
  surface: '#101b2d',
  surface2: '#16243a',
  border: '#22324c',
  text: '#f8fafc',
  muted: '#93a4ba',
  blue: '#3b82f6',
  green: '#22c55e',
  red: '#ef4444',
  amber: '#f59e0b',
};

const DEFAULT_AVATAR = 'https://i.pravatar.cc/300?u=magomed';
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const PROFILE_STORAGE_DIR = 'profile';
const PROFILE_DATA_FILE = 'profile.json';
const PROFILE_AVATAR_BASENAME = 'avatar';

function getProfileStorageDirectory() {
  if (!FileSystem.documentDirectory) {
    throw new Error('Document directory is not available on this platform');
  }

  return `${FileSystem.documentDirectory}${PROFILE_STORAGE_DIR}/`;
}

async function ensureProfileStorageDirectory() {
  const directory = getProfileStorageDirectory();
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  return directory;
}

function getImageExtension(uri: string, mimeType?: string | null) {
  if (mimeType?.includes('png')) return 'png';
  if (mimeType?.includes('webp')) return 'webp';
  if (mimeType?.includes('heic')) return 'heic';
  if (mimeType?.includes('heif')) return 'heif';

  const cleanUri = uri.split('?')[0];
  const match = cleanUri.match(/\.([a-z0-9]+)$/i);
  const extension = match?.[1]?.toLowerCase();

  if (extension && ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(extension)) {
    return extension === 'jpeg' ? 'jpg' : extension;
  }

  return 'jpg';
}

async function removeOldProfileAvatars(directory: string) {
  try {
    const files = await FileSystem.readDirectoryAsync(directory);
    await Promise.all(
      files
        .filter(file => file.startsWith(`${PROFILE_AVATAR_BASENAME}.`))
        .map(file => FileSystem.deleteAsync(`${directory}${file}`, { idempotent: true }))
    );
  } catch {
    // If the directory cannot be read yet, the next write will recreate the avatar file.
  }
}

async function persistProfileAvatar(sourceUri: string, mimeType?: string | null) {
  const directory = await ensureProfileStorageDirectory();
  const extension = getImageExtension(sourceUri, mimeType);
  const destinationUri = `${directory}${PROFILE_AVATAR_BASENAME}.${extension}`;

  if (sourceUri === destinationUri) {
    return destinationUri;
  }

  await removeOldProfileAvatars(directory);
  await FileSystem.copyAsync({ from: sourceUri, to: destinationUri });
  return destinationUri;
}

async function persistProfileData(profile: Profile) {
  const directory = await ensureProfileStorageDirectory();
  const payload = {
    ...profile,
    saved_at: new Date().toISOString(),
  };

  await FileSystem.writeAsStringAsync(
    `${directory}${PROFILE_DATA_FILE}`,
    JSON.stringify(payload, null, 2)
  );
}

async function saveProfileEverywhere(profile: Profile) {
  await saveProfile(profile);
  await persistProfileData(profile);
}

async function uploadProfileToProjectAssets(profile: Profile) {
  if (!API_URL || !profile.avatar?.startsWith('file://')) return;

  const token = await AsyncStorage.getItem('userToken');
  if (!token) return;

  const extension = getImageExtension(profile.avatar);
  const base64 = await FileSystem.readAsStringAsync(profile.avatar, { encoding: 'base64' });

  const response = await fetch(`${API_URL}/profile/avatar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      extension,
      base64,
      profile: {
        id: profile.id,
        name: profile.name,
        phone: profile.phone,
        referrals: profile.referrals,
        total_earned: profile.total_earned,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to upload profile assets: ${response.status}`);
  }
}

function normalizeProfile(profile: Profile): Profile {
  const fixed = { ...profile, avatar: profile.avatar || DEFAULT_AVATAR };

  if (fixed.name === 'РњР°РіРѕРјРµРґ') {
    fixed.name = 'Магомед';
  }

  return fixed;
}

export default function ProfileScreen({ setIsLoggedIn }: any) {
  const [user, setUser] = useState<Profile>({
    name: '',
    phone: '',
    avatar: DEFAULT_AVATAR,
    referrals: 0,
    total_earned: 0,
    kyc_status: 'not_submitted',
    kyc_doc: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isGuest, setIsGuest] = useState(false);

  const [isDarkMode, setIsDarkMode] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [hideBalance, setHideBalance] = useState(false);
  const [faceIdEnabled, setFaceIdEnabled] = useState(true);

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const [pwModalVisible, setPwModalVisible] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const [kycModalVisible, setKycModalVisible] = useState(false);
  const [kycSaving, setKycSaving] = useState(false);

  const kycStatus: KycStatus = user.kyc_status ?? 'not_submitted';
  const kycMeta = KYC_STATUS_META[kycStatus];

  const digits = user.phone.replace(/[^0-9]/g, '');
  const referralLink = useMemo(
    () => `https://t.me/TestApp211_bot?start=ref_${digits || 'guest'}`,
    [digits]
  );

  useEffect(() => {
    async function load() {
      try {
        const guestFlag = await AsyncStorage.getItem('isGuest');
        const guestMode = guestFlag === '1';

        if (guestMode) {
          await resetGuestProfile();
        }

        await seedProfile();
        const profile = await getProfile();
        if (profile) {
          const normalizedProfile = normalizeProfile(profile);
          setUser(normalizedProfile);
          if (normalizedProfile.name !== profile.name || normalizedProfile.avatar !== profile.avatar) {
            await saveProfileEverywhere(normalizedProfile);
          }
        }

        const [h, d, n, f] = await Promise.all([
          AsyncStorage.getItem('hideBalance'),
          AsyncStorage.getItem('darkMode'),
          AsyncStorage.getItem('notifications'),
          AsyncStorage.getItem('faceIdEnabled'),
        ]);
        if (h !== null) setHideBalance(JSON.parse(h));
        if (d !== null) setIsDarkMode(JSON.parse(d));
        if (n !== null) setNotifications(JSON.parse(n));
        if (f !== null) setFaceIdEnabled(JSON.parse(f));
        setIsGuest(guestMode);
      } catch (e) {
        console.error('Ошибка загрузки профиля:', e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const toggle = async (
    key: string,
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    value: boolean
  ) => {
    setter(value);
    try {
      await AsyncStorage.setItem(key, JSON.stringify(value));
    } catch {
      Alert.alert('Ошибка', 'Не удалось сохранить настройку');
    }
  };

  const openEditModal = () => {
    setEditName(user.name);
    setEditPhone(user.phone);
    setEditModalVisible(true);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Разрешение', 'Разрешите доступ к галерее, чтобы обновить фото профиля');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      const asset = result.assets[0];
      const avatarUri = await persistProfileAvatar(asset.uri, asset.mimeType);
      const updated = { ...user, avatar: avatarUri };
      setUser(updated);
      await saveProfileEverywhere(updated);
      uploadProfileToProjectAssets(updated).catch(error => {
        console.warn('Failed to save profile photo to project assets:', error);
      });
      Alert.alert('Готово', 'Фото профиля обновлено');
    }
  };

  const saveProfileHandler = async () => {
    const name = editName.trim();
    const phone = editPhone.trim();
    const phoneDigits = phone.replace(/[^0-9]/g, '');

    if (!name || !phone) {
      Alert.alert('Ошибка', 'Заполните имя и телефон');
      return;
    }
    if (phoneDigits.length < 7) {
      Alert.alert('Ошибка', 'Введите корректный номер телефона');
      return;
    }

    setSaving(true);
    try {
      const updated = { ...user, name, phone };
      setUser(updated);
      await saveProfileEverywhere(updated);
      uploadProfileToProjectAssets(updated).catch(error => {
        console.warn('Failed to save profile data to project assets:', error);
      });
      setEditModalVisible(false);
      Alert.alert('Успешно', 'Профиль обновлен');
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async () => {
    await Clipboard.setStringAsync(referralLink);
    Alert.alert('Скопировано', 'Реферальная ссылка добавлена в буфер обмена');
  };

  const openBot = () => {
    Linking.openURL(referralLink).catch(() => Alert.alert('Ошибка', 'Не удалось открыть Telegram'));
  };

  const support = () => {
    Linking.openURL('https://t.me/quwerty111').catch(() =>
      Alert.alert('Ошибка', 'Не удалось открыть поддержку')
    );
  };

  const logout = () => {
    Alert.alert('Выход', 'Точно выйти из аккаунта?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выйти',
        style: 'destructive',
        onPress: async () => {
          if (isSupabaseConfigured && !isGuest) {
            await supabase.auth.signOut();
          }
          await AsyncStorage.multiRemove(['userToken', 'isGuest']);
          setIsLoggedIn(false);
        },
      },
    ]);
  };

  const upgradeFromGuest = () => {
    Alert.alert(
      'Создать аккаунт',
      'Ваши локальные настройки и баланс сохранятся. Перейти к регистрации?',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Продолжить',
          onPress: async () => {
            await AsyncStorage.multiRemove(['userToken', 'isGuest']);
            setIsLoggedIn(false);
          },
        },
      ]
    );
  };

  const signOutEverywhere = () => {
    if (!isSupabaseConfigured) {
      Alert.alert('Недоступно', 'Функция требует серверной авторизации');
      return;
    }
    Alert.alert(
      'Выйти со всех устройств',
      'Сессии на всех устройствах будут завершены. Продолжить?',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Выйти',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase.auth.signOut({ scope: 'global' });
              await AsyncStorage.multiRemove(['userToken', 'isGuest']);
              setIsLoggedIn(false);
            } catch (err: any) {
              Alert.alert('Ошибка', err.message ?? 'Не удалось завершить сессии');
            }
          },
        },
      ]
    );
  };

  const openPasswordModal = () => {
    setNewPassword('');
    setConfirmPassword('');
    setPwModalVisible(true);
  };

  const submitNewPassword = async () => {
    if (!isSupabaseConfigured) {
      Alert.alert('Недоступно', 'Функция требует серверной авторизации');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Ошибка', 'Пароль должен быть не короче 6 символов');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Ошибка', 'Пароли не совпадают');
      return;
    }

    setPwSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        Alert.alert('Ошибка', error.message);
        return;
      }
      setPwModalVisible(false);
      Alert.alert('Готово', 'Пароль обновлён');
    } finally {
      setPwSaving(false);
    }
  };

  const uploadKycDocument = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Разрешение', 'Разрешите доступ к галерее, чтобы загрузить документ');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]?.uri) return;

    setKycSaving(true);
    try {
      const directory = await ensureProfileStorageDirectory();
      const extension = getImageExtension(result.assets[0].uri, result.assets[0].mimeType);
      const destination = `${directory}kyc.${extension}`;
      await FileSystem.copyAsync({ from: result.assets[0].uri, to: destination });

      const updated: Profile = { ...user, kyc_doc: destination, kyc_status: 'pending' };
      setUser(updated);
      await saveProfileEverywhere(updated);
      setKycModalVisible(false);
      Alert.alert('Документ отправлен', 'Проверка занимает до 24 часов');
    } catch (err: any) {
      Alert.alert('Ошибка', err.message ?? 'Не удалось загрузить документ');
    } finally {
      setKycSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.green} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.eyebrow}>Аккаунт</Text>
            <Text style={styles.screenTitle}>Профиль</Text>
          </View>
          <TouchableOpacity style={styles.iconButton} onPress={support} activeOpacity={0.8}>
            <Ionicons name="help-buoy-outline" size={22} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {isGuest && (
          <TouchableOpacity
            style={styles.guestBanner}
            onPress={upgradeFromGuest}
            activeOpacity={0.85}
          >
            <View style={styles.guestBannerIcon}>
              <Ionicons name="person-add-outline" size={22} color={COLORS.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.guestBannerTitle}>Гостевой режим</Text>
              <Text style={styles.guestBannerText}>
                Данные хранятся только на устройстве. Создайте аккаунт, чтобы их сохранить.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.amber} />
          </TouchableOpacity>
        )}

        <View style={styles.profilePanel}>
          <TouchableOpacity style={styles.avatarWrap} onPress={pickImage} activeOpacity={0.85}>
            <Image source={{ uri: user.avatar || DEFAULT_AVATAR }} style={styles.avatar} />
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={18} color="#fff" />
            </View>
          </TouchableOpacity>

          <View style={styles.identity}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>{user.name || 'Без имени'}</Text>
              <Ionicons name="shield-checkmark" size={20} color={COLORS.green} />
            </View>
            <Text style={styles.phone} numberOfLines={1}>{user.phone || 'Телефон не указан'}</Text>
            <TouchableOpacity style={styles.editBtn} onPress={openEditModal} activeOpacity={0.85}>
              <Ionicons name="create-outline" size={18} color={COLORS.blue} />
              <Text style={styles.editBtnText}>Изменить</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <StatCard icon="people-outline" label="Рефералов" value={String(user.referrals)} color={COLORS.green} />
          <StatCard
            icon="cash-outline"
            label="Заработано"
            value={`${user.total_earned.toLocaleString('ru-RU')} ₽`}
            color={COLORS.amber}
          />
        </View>

        <View style={styles.refCard}>
          <View style={styles.refIcon}>
            <Ionicons name="gift-outline" size={24} color={COLORS.green} />
          </View>
          <View style={styles.refContent}>
            <Text style={styles.refTitle}>Пригласить друга</Text>
            <Text style={styles.refLink} numberOfLines={1}>{referralLink}</Text>
          </View>
          <TouchableOpacity style={styles.refAction} onPress={copyLink} activeOpacity={0.8}>
            <Ionicons name="copy-outline" size={21} color={COLORS.green} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.refAction} onPress={openBot} activeOpacity={0.8}>
            <Ionicons name="open-outline" size={21} color={COLORS.green} />
          </TouchableOpacity>
        </View>

        {!isGuest && (
          <TouchableOpacity
            style={styles.kycCard}
            onPress={() => setKycModalVisible(true)}
            activeOpacity={0.85}
          >
            <View style={[styles.kycIcon, { backgroundColor: `${kycMeta.color}22` }]}>
              <Ionicons name={kycMeta.icon} size={24} color={kycMeta.color} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.kycTitle}>Верификация (KYC)</Text>
              <Text style={[styles.kycStatus, { color: kycMeta.color }]}>{kycMeta.label}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
          </TouchableOpacity>
        )}

        <SectionTitle title="Настройки" />
        <View style={styles.sectionCard}>
          <SettingRow
            icon="eye-off-outline"
            title="Скрывать баланс"
            value={hideBalance}
            onChange={v => toggle('hideBalance', setHideBalance, v)}
          />
          <SettingRow
            icon="moon-outline"
            title="Темная тема"
            value={isDarkMode}
            onChange={v => toggle('darkMode', setIsDarkMode, v)}
          />
          <SettingRow
            icon="notifications-outline"
            title="Уведомления"
            value={notifications}
            onChange={v => toggle('notifications', setNotifications, v)}
          />
          <SettingRow
            icon="finger-print-outline"
            title="Face ID / Touch ID"
            value={faceIdEnabled}
            onChange={v => toggle('faceIdEnabled', setFaceIdEnabled, v)}
            isLast
          />
        </View>

        {!isGuest && (
          <>
            <SectionTitle title="Безопасность" />
            <View style={styles.sectionCard}>
              <ActionRow
                icon="key-outline"
                title="Сменить пароль"
                color={COLORS.blue}
                onPress={openPasswordModal}
              />
              <ActionRow
                icon="exit-outline"
                title="Выйти со всех устройств"
                color={COLORS.amber}
                onPress={signOutEverywhere}
                isLast
              />
            </View>
          </>
        )}

        <SectionTitle title="Помощь" />
        <View style={styles.sectionCard}>
          <ActionRow
            icon="chatbubble-ellipses-outline"
            title="Написать в поддержку"
            color={COLORS.blue}
            onPress={support}
          />
          <ActionRow
            icon="log-out-outline"
            title="Выйти из аккаунта"
            color={COLORS.red}
            onPress={logout}
            isLast
          />
        </View>
      </ScrollView>

      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={() => setEditModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBg}
        >
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Редактировать профиль</Text>
              <TouchableOpacity style={styles.closeButton} onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Имя</Text>
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="Ваше имя"
                placeholderTextColor="#64748b"
                returnKeyType="next"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Телефон</Text>
              <TextInput
                style={styles.input}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="+992..."
                keyboardType="phone-pad"
                placeholderTextColor="#64748b"
              />
            </View>

            <View style={styles.buttons}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setEditModalVisible(false)} disabled={saving}>
                <Text style={styles.btnTextCancel}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnSave, saving && styles.btnDisabled]} onPress={saveProfileHandler} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnTextSave}>Сохранить</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={pwModalVisible} transparent animationType="fade" onRequestClose={() => setPwModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBg}
        >
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Сменить пароль</Text>
              <TouchableOpacity style={styles.closeButton} onPress={() => setPwModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Новый пароль</Text>
              <TextInput
                style={styles.input}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Минимум 6 символов"
                placeholderTextColor="#64748b"
                secureTextEntry
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Повторите пароль</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Повторите новый пароль"
                placeholderTextColor="#64748b"
                secureTextEntry
              />
            </View>

            <View style={styles.buttons}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setPwModalVisible(false)} disabled={pwSaving}>
                <Text style={styles.btnTextCancel}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnSave, pwSaving && styles.btnDisabled]} onPress={submitNewPassword} disabled={pwSaving}>
                {pwSaving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnTextSave}>Сохранить</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={kycModalVisible} transparent animationType="fade" onRequestClose={() => setKycModalVisible(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Верификация</Text>
              <TouchableOpacity style={styles.closeButton} onPress={() => setKycModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={[styles.kycBadge, { borderColor: kycMeta.color }]}>
              <Ionicons name={kycMeta.icon} size={18} color={kycMeta.color} />
              <Text style={[styles.kycBadgeText, { color: kycMeta.color }]}>{kycMeta.label}</Text>
            </View>

            <Text style={styles.kycDescription}>
              {kycStatus === 'verified'
                ? 'Ваша личность подтверждена. Все лимиты сняты.'
                : kycStatus === 'pending'
                ? 'Документ загружен и проверяется. Это занимает до 24 часов.'
                : kycStatus === 'rejected'
                ? 'Проверка не пройдена. Загрузите более чёткое фото документа.'
                : 'Загрузите фото паспорта или ID-карты, чтобы повысить лимиты на обмен и вывод.'}
            </Text>

            {user.kyc_doc ? (
              <Image source={{ uri: user.kyc_doc }} style={styles.kycPreview} />
            ) : null}

            <View style={styles.buttons}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setKycModalVisible(false)} disabled={kycSaving}>
                <Text style={styles.btnTextCancel}>Закрыть</Text>
              </TouchableOpacity>
              {kycStatus !== 'verified' && kycStatus !== 'pending' && (
                <TouchableOpacity style={[styles.btnSave, kycSaving && styles.btnDisabled]} onPress={uploadKycDocument} disabled={kycSaving}>
                  {kycSaving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.btnTextSave}>Загрузить документ</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SectionTitle({ title }: { title: string }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}

function StatCard({ icon, label, value, color }: { icon: IconName; label: string; value: string; color: string }) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: `${color}22` }]}>
        <Ionicons name={icon} size={21} color={color} />
      </View>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SettingRow({
  icon,
  title,
  value,
  onChange,
  isLast,
}: {
  icon: IconName;
  title: string;
  value: boolean;
  onChange: (value: boolean) => void;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, isLast && styles.lastRow]}>
      <View style={styles.rowLeft}>
        <View style={styles.rowIcon}>
          <Ionicons name={icon} size={20} color={COLORS.muted} />
        </View>
        <Text style={styles.rowText}>{title}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#334155', true: COLORS.green }}
        thumbColor="#fff"
      />
    </View>
  );
}

function ActionRow({
  icon,
  title,
  color,
  onPress,
  isLast,
}: {
  icon: IconName;
  title: string;
  color: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <TouchableOpacity style={[styles.row, isLast && styles.lastRow]} onPress={onPress} activeOpacity={0.82}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowIcon, { backgroundColor: `${color}1f` }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Text style={[styles.rowText, { color }]}>{title}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 112 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  eyebrow: { color: COLORS.green, fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  screenTitle: { color: COLORS.text, fontSize: 30, fontWeight: '800', marginTop: 2 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profilePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarWrap: { width: 92, height: 92, marginRight: 16 },
  avatar: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: COLORS.border },
  cameraBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: COLORS.surface,
  },
  identity: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: COLORS.text, fontSize: 24, fontWeight: '800', flexShrink: 1 },
  phone: { color: COLORS.muted, fontSize: 15, marginTop: 6 },
  editBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(59,130,246,0.14)',
  },
  editBtnText: { color: COLORS.blue, fontWeight: '700', fontSize: 14 },
  statsGrid: { flexDirection: 'row', gap: 12, marginTop: 14 },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  statValue: { color: COLORS.text, fontSize: 21, fontWeight: '800' },
  statLabel: { color: COLORS.muted, fontSize: 13, marginTop: 4 },
  refCard: {
    marginTop: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  refIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(34,197,94,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  refContent: { flex: 1, minWidth: 0 },
  refTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  refLink: { color: COLORS.muted, fontSize: 13, marginTop: 3 },
  refAction: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(34,197,94,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sectionTitle: { color: COLORS.muted, fontSize: 14, fontWeight: '800', marginTop: 24, marginBottom: 10, textTransform: 'uppercase' },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  lastRow: { borderBottomWidth: 0 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowText: { color: COLORS.text, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  modalBg: { flex: 1, backgroundColor: 'rgba(8,17,31,0.88)', justifyContent: 'center', padding: 20 },
  modal: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  modalTitle: { fontSize: 21, fontWeight: '800', color: COLORS.text },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { marginBottom: 16 },
  label: { color: COLORS.muted, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.text,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    fontSize: 16,
  },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4 },
  btnCancel: {
    flex: 1,
    backgroundColor: COLORS.surface2,
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnTextCancel: { color: COLORS.muted, fontWeight: '800' },
  btnSave: {
    flex: 1,
    backgroundColor: COLORS.blue,
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
    minHeight: 50,
  },
  btnDisabled: { opacity: 0.65 },
  btnTextSave: { color: '#fff', fontWeight: '800' },
  guestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
  },
  guestBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,158,11,0.18)',
  },
  guestBannerTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  guestBannerText: { color: COLORS.muted, fontSize: 13, marginTop: 2 },
  kycCard: {
    marginTop: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kycIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kycTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  kycStatus: { fontSize: 13, marginTop: 3, fontWeight: '600' },
  kycBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 14,
  },
  kycBadgeText: { fontSize: 13, fontWeight: '700' },
  kycDescription: { color: COLORS.muted, fontSize: 14, lineHeight: 20, marginBottom: 14 },
  kycPreview: {
    width: '100%',
    height: 160,
    borderRadius: 14,
    marginBottom: 14,
    backgroundColor: COLORS.surface2,
  },
});
