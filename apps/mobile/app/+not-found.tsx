import { Link, Stack } from 'expo-router';
import { Body, Screen, Title } from '@/components/ui';
import { colors, font } from '@/theme';
import { Text } from 'react-native';

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: 'Introuvable' }} />
      <Screen>
        <Title>Page introuvable</Title>
        <Body muted>Le lien que vous avez suivi n’existe pas ou n’est plus disponible.</Body>
        <Link href="/(tabs)">
          <Text style={{ color: colors.brand, fontSize: font.body, fontWeight: '600' }}>
            Retour à la recherche
          </Text>
        </Link>
      </Screen>
    </>
  );
}
