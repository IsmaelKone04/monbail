import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatSocketProvider } from '@/lib/chat-socket';
import { QueryProvider } from '@/lib/query';
import { SessionProvider } from '@/lib/session';
import { colors, fonts } from '@/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  // On laisse l'écran de démarrage natif tant que la police Inter n'est pas
  // prête ; en cas d'échec de chargement on affiche quand même l'app (repli
  // police système).
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <QueryProvider>
        <SessionProvider>
          <ChatSocketProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                animation: 'slide_from_right',
                headerShadowVisible: false,
                headerStyle: { backgroundColor: colors.canvas },
                headerTitleStyle: {
                  fontFamily: fonts.semibold,
                  fontSize: 17,
                  color: colors.ink,
                },
                headerTintColor: colors.ink,
                headerBackButtonDisplayMode: 'minimal',
                contentStyle: { backgroundColor: colors.canvas },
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
              <Stack.Screen name="reservation/[id]" options={{ title: 'Réservation' }} />
              <Stack.Screen name="conversation/[id]" options={{ title: 'Messagerie' }} />
            </Stack>
          </ChatSocketProvider>
        </SessionProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
