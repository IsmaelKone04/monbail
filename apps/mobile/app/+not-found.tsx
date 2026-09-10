import { Link, Stack } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Body, PageHeader, Screen } from '@/components/ui';
import { colors, fonts, font } from '@/theme';

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: 'Introuvable' }} />
      <Screen>
        <PageHeader eyebrow="Erreur 404" title="Page introuvable" />
        <Body muted>Le lien que vous avez suivi n’existe pas ou n’est plus disponible.</Body>
        <Link href="/(tabs)">
          <Text style={styles.link}>Retour à la recherche</Text>
        </Link>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  link: { color: colors.brandDark, fontFamily: fonts.semibold, fontSize: font.body },
});
