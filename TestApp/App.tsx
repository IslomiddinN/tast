import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import TabNavigator from './screens/TabNavigator';
import { seedProfile } from './database/profileService';
import { initDatabase } from './database/db';
import { seedBalances } from './database/balanceService';
import { seedNotifications } from './database/notificationService';
import { syncAll } from './database/syncService';
import { supabase, isSupabaseConfigured } from './lib/supabase';

const Stack = createNativeStackNavigator();

function syncInBackground(token: string) {
  if (!token || token === 'guest') return;
  syncAll(token).catch(error => {
    console.warn('Background sync failed:', error);
  });
}

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      try {
        await initDatabase();
        await seedBalances();
        await seedNotifications();
        await seedProfile();

        let token = await AsyncStorage.getItem('userToken');

        if (isSupabaseConfigured) {
          const { data } = await supabase.auth.getSession();
          token = data.session?.access_token ?? token;
          if (data.session?.access_token) {
            await AsyncStorage.setItem('userToken', data.session.access_token);
          }
        }

        if (token) {
          setIsLoggedIn(true);
          syncInBackground(token);
        }
      } catch (e) {
        console.error('Ошибка инициализации:', e);
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  if (loading) return null;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isLoggedIn ? (
          <Stack.Screen name="Main">
            {props => <TabNavigator {...props} setIsLoggedIn={setIsLoggedIn} />}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Login">
              {props => (
                <LoginScreen
                  {...props}
                  setIsLoggedIn={setIsLoggedIn}
                  onLogin={async (token: string) => syncInBackground(token)}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Register">
              {props => <RegisterScreen {...props} setIsLoggedIn={setIsLoggedIn} />}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
