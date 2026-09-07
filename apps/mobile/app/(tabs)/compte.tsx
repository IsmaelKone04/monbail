import { Linking, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Body, Button, Card, Divider, ErrorNote, Loader, Screen, Subtitle, Title } from '@/components/ui';
import { useAccount } from '@/hooks/queries';
import { KYC_LABEL, KYC_TONE, ROLE_LABEL } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { colors, font, spacing } from '@/theme';

export default function CompteScreen() {
  const { status, user, logout } = useSession();

  if (status === 'loading') {
    return (
      <Screen scroll={false}>
        <Loader label="Chargement…" />
      </Screen>
    );
  }

  if (status === 'anonymous' || !user) {
    return (
      <Screen>
        <Title>Mon compte</Title>
        <Body muted>
          Connectez-vous pour réserver un bien, discuter avec un bailleur et suivre vos séquestres.
        </Body>
        <Button title="Se connecter" onPress={() => router.push('/connexion')} />
        <Button
          title="Créer un compte"
          variant="secondary"
          onPress={() => router.push('/inscription')}
        />
      </Screen>
    );
  }

  return <CompteConnecte onLogout={logout} />;
}

function CompteConnecte({ onLogout }: { onLogout: () => Promise<void> }) {
  const { data, isLoading, isError, error } = useAccount();

  return (
    <Screen>
      <Title>Mon compte</Title>

      {isLoading ? <Loader label="Chargement…" /> : null}
      {isError ? <ErrorNote message={(error as Error).message} /> : null}

      {data ? (
        <Card>
          <Subtitle>{data.fullName}</Subtitle>
          <Text style={styles.line}>{data.phone}</Text>
          {data.email ? <Text style={styles.line}>{data.email}</Text> : null}
          <Divider />
          <View style={styles.badges}>
            <Badge tone="neutral">{ROLE_LABEL[data.role]}</Badge>
            <Badge tone={KYC_TONE[data.kycStatus]}>{KYC_LABEL[data.kycStatus]}</Badge>
            {data.mobileMoneyVerified ? <Badge tone="success">Mobile Money vérifié</Badge> : null}
          </View>
          {data.monbailScore != null ? (
            <Text style={styles.score}>monbail Score : {data.monbailScore}/100</Text>
          ) : null}
          {data.kycRejectionReason ? (
            <ErrorNote message={data.kycRejectionReason} />
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Subtitle>Gérer mon dossier</Subtitle>
        <Body muted>
          Le dépôt des pièces d’identité (KYC), la création d’annonces et les reçus se font sur le
          site monbail. L’application mobile couvre la recherche, les séquestres et la messagerie.
        </Body>
        <Button
          title="Ouvrir monbail.ci"
          variant="secondary"
          onPress={() => Linking.openURL('https://monbail.ci/compte')}
        />
      </Card>

      <Button title="Se déconnecter" variant="danger" onPress={() => void onLogout()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: font.body, color: colors.textSoft },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  score: { fontSize: font.small, fontWeight: '700', color: colors.brand },
});
