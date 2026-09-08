import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatSocketProvider } from '@/lib/chat-socket';
import { QueryProvider } from '@/lib/query';
import { SessionProvider } from '@/lib/session';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <SessionProvider>
          <ChatSocketProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTitleStyle: { color: colors.text },
                headerTintColor: colors.brand,
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="connexion"
                options={{ title: 'Connexion', presentation: 'modal' }}
              />
              <Stack.Screen
                name="inscription"
                options={{ title: 'Créer un compte', presentation: 'modal' }}
              />
              <Stack.Screen
                name="mot-de-passe-oublie"
                options={{ title: 'Mot de passe oublié', presentation: 'modal' }}
              />
              <Stack.Screen name="annonce/[id]" options={{ title: 'Annonce' }} />
              <Stack.Screen name="sequestre/[id]" options={{ title: 'Séquestre' }} />
              <Stack.Screen name="conversation/[id]" options={{ title: 'Messagerie' }} />
            </Stack>
          </ChatSocketProvider>
        </SessionProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
