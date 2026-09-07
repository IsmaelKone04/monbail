import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AuthGate } from '@/components/auth-gate';
import { Badge, Body, EmptyState, ErrorNote, Loader, Title } from '@/components/ui';
import { useMyEscrows } from '@/hooks/queries';
import { ESCROW_STATE_LABEL, ESCROW_STATE_TONE, formatDate, formatXOF } from '@/lib/labels';
import { colors, font, radius, spacing } from '@/theme';

export default function SequestresScreen() {
  return (
    <AuthGate message="Connectez-vous pour suivre vos séquestres (avance et caution sécurisées).">
      <SequestresList />
    </AuthGate>
  );
}

function SequestresList() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useMyEscrows();

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title>Mes séquestres</Title>
            <Body muted>
              L’avance et la caution restent bloquées jusqu’à votre entrée dans les lieux. En cas de
              problème, ouvrez un litige : l’équipe monbail arbitre.
            </Body>
            {isError ? <ErrorNote message={(error as Error).message} /> : null}
            {isLoading ? <Loader label="Chargement…" /> : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !isError ? (
            <EmptyState
              title="Aucun séquestre"
              hint="Depuis une annonce, réservez le bien : le dépôt passe en séquestre."
            />
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/sequestre/[id]', params: { id: item.id } })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.rowTop}>
              <Text style={styles.rowTitle}>
                {item.role === 'LOCATAIRE' ? 'Location (locataire)' : 'Location (bailleur)'}
              </Text>
              <Badge tone={ESCROW_STATE_TONE[item.state]}>{ESCROW_STATE_LABEL[item.state]}</Badge>
            </View>
            <Text style={styles.rowAmount}>{formatXOF(item.totalADeposer)}</Text>
            <Text style={styles.rowMeta}>
              Loyer {formatXOF(item.loyerMensuel)} · ouvert le {formatDate(item.createdAt)}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.sm, marginBottom: spacing.xs },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: { opacity: 0.9 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowTitle: { fontSize: font.h3, fontWeight: '600', color: colors.text, flexShrink: 1 },
  rowAmount: { fontSize: font.body, fontWeight: '700', color: colors.brand },
  rowMeta: { fontSize: font.small, color: colors.textSoft },
});
