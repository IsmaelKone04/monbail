import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';
import { useConversations, useNotifications } from '@/hooks/queries';
import { TAB_BAR_BASE_HEIGHT } from '@/lib/tab-bar';
import { colors, fonts } from '@/theme';

export default function TabsLayout() {
  const { data: notifs } = useNotifications();
  const { data: conversations } = useConversations();

  const nonLusMessages = (conversations ?? []).reduce((n, c) => n + c.nonLus, 0);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, letterSpacing: 0.1 },
        tabBarItemStyle: { paddingTop: 6 },
        tabBarStyle: {
          position: 'absolute',
          height: TAB_BAR_BASE_HEIGHT,
          paddingBottom: 0,
          backgroundColor: Platform.OS === 'android' ? colors.surface : 'transparent',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.line,
          elevation: 0,
        },
        tabBarBackground: () =>
          Platform.OS === 'ios' ? (
            <BlurView tint="light" intensity={64} style={StyleSheet.absoluteFill} />
          ) : null,
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Rechercher',
          tabBarIcon: ({ color, size }) => <Ionicons name="search" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="sequestres"
        options={{
          title: 'Séquestres',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="shield-checkmark-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarBadge: nonLusMessages > 0 ? nonLusMessages : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.brand, fontFamily: fonts.semibold },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Alertes',
          tabBarBadge: notifs && notifs.nonLues > 0 ? notifs.nonLues : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.brand, fontFamily: fonts.semibold },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="notifications-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="compte"
        options={{
          title: 'Compte',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
