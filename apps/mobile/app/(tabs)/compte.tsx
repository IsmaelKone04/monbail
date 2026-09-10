import { Linking, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Body,
  Button,
  Card,
  Divider,
  ErrorNote,
  Loader,
  PageHeader,
  Screen,
  Subtitle,
} from '@/components/ui';
import { useAccount } from '@/hooks/queries';
import { KYC_LABEL, KYC_TONE, ROLE_LABEL } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { useTabBarInset } from '@/lib/tab-bar';
import { colors, fonts, font, spacing } from '@/theme';

export default function CompteScreen() {
  const { status, user, logout } = useSession();
  const bottomInset = useTabBarInset();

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
        <View style={styles.wrap}>
          <PageHeader
            eyebrow="Compte"
            title="Mon compte"
            description="Connectez-vous pour réserver un bien, discuter avec un bailleur et suivre vos séquestres."
          />
          <View style={styles.actions}>
            <Button title="Se connecter" onPress={() => router.push('/connexion')} />
            <Button
              title="Créer un compte"
              variant="secondary"
              onPress={() => router.push('/inscription')}
            />
          </View>
        </View>
        <View style={{ height: bottomInset }} />
      </Screen>
    );
  }

  return <CompteConnecte onLogout={logout} bottomInset={bottomInset} />;
}

function CompteConnecte({
  onLogout,
  bottomInset,
}: {
  onLogout: () => Promise<void>;
  bottomInset: number;
}) {
  const { data, isLoading, isError, error } = useAccount();

  return (
    <Screen>
      <PageHeader eyebrow="Compte" title="Mon compte" />

      {isLoading ? <Loader label="Chargement…" /> : null}
      {isError ? <ErrorNote message={(error as Error).message} /> : null}

      {data ? (
        <Card>
          <Subtitle>{data.fullName}</Subtitle>
          <Text style={styles.line}>{data.phone}</Text>
          {data.email ? <Text style={styles.line}>{data.email}</Text> : null}
          <Divider inset />
          <View style={styles.badges}>
            <Badge tone="neutral">{ROLE_LABEL[data.role]}</Badge>
            <Badge tone={KYC_TONE[data.kycStatus]}>{KYC_LABEL[data.kycStatus]}</Badge>
            {data.mobileMoneyVerified ? <Badge tone="success">Mobile Money vérifié</Badge> : null}
          </View>
          {data.monbailScore != null ? (
            <Text style={styles.score}>monbail Score · {data.monbailScore} / 100</Text>
          ) : null}
          {data.kycRejectionReason ? <ErrorNote message={data.kycRejectionReason} /> : null}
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
      <View style={{ height: bottomInset }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingTop: spacing.sm },
  actions: { gap: spacing.sm },
  line: { fontFamily: fonts.regular, fontSize: font.body, color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  score: {
    fontFamily: fonts.semibold,
    fontSize: font.small,
    color: colors.brandDark,
    fontVariant: ['tabular-nums'],
  },
});
