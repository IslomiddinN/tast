import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from './HomeScreen';
import ExchangeScreen from './ExchangeScreen';
import WalletScreen from './WalletScreen';
import ProfileScreen from './ProfileScreen';
import WithdrawScreen from './WithdrawScreen';
import TransferScreen from './TransferScreen';
import HistoryScreen from './HistoryScreen';

const Tab = createBottomTabNavigator();

type Props = {
  setIsLoggedIn: (value: boolean) => void;
};

const hiddenTabOptions = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: 'none' as const },
};

export default function TabNavigator({ setIsLoggedIn }: Props) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: '#000', borderTopWidth: 0 },
        tabBarActiveTintColor: '#4ade80',
        tabBarInactiveTintColor: '#666',
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Главная',
          tabBarIcon: ({ color }) => <Ionicons name="home-outline" size={24} color={color} />,
        }}
      />
      <Tab.Screen
        name="Exchange"
        component={ExchangeScreen}
        options={{
          tabBarLabel: 'Обмен',
          tabBarIcon: ({ color }) => <Ionicons name="swap-horizontal" size={26} color={color} />,
        }}
      />
      <Tab.Screen
        name="Wallet"
        component={WalletScreen}
        options={{
          tabBarLabel: 'Кошелёк',
          tabBarIcon: ({ color }) => <Ionicons name="wallet-outline" size={24} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        options={{
          tabBarLabel: 'Профиль',
          tabBarIcon: ({ color }) => <Ionicons name="person-outline" size={24} color={color} />,
        }}
      >
        {props => <ProfileScreen {...props} setIsLoggedIn={setIsLoggedIn} />}
      </Tab.Screen>
      <Tab.Screen name="Withdraw" component={WithdrawScreen} options={hiddenTabOptions} />
      <Tab.Screen name="Transfer" component={TransferScreen} options={hiddenTabOptions} />
      <Tab.Screen name="History" component={HistoryScreen} options={hiddenTabOptions} />
    </Tab.Navigator>
  );
}
