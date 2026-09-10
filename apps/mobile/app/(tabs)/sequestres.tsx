import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AuthGate } from '@/components/auth-gate';
import { Badge, EmptyState, ErrorNote, Loader, PageHeader } from '@/components/ui';
import { useMyEscrows, useMyReservations } from '@/hooks/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_TONE,
} from '@/lib/labels';
import { useTabBarInset } from '@/lib/tab-bar';
import { cardShadow, colors, fonts, font, radius, spacing } from '@/theme';

export default function SequestresScreen() {
  return (
    <AuthGate message="Connectez-vous pour suivre vos séquestres (avance et caution sécurisées).">
      <SequestresList />
    </AuthGate>
  );
}

function SequestresList() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useMyEscrows();
  const reservations = useMyReservations();
  const bottomInset = useTabBarInset();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(e) => e.id}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader
              eyebrow="Séquestres"
              title="Mes séquestres"
              description="L’avance et la caution restent bloquées jusqu’à votre entrée dans les lieux. En cas de problème, ouvrez un litige : l’équipe monbail arbitre."
            />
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
        ListFooterComponent={
          (reservations.data?.length ?? 0) > 0 ? (
            <View style={styles.footer}>
              <Text style={styles.footerTitle}>Réservations courte durée</Text>
              {reservations.data?.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    router.push({ pathname: '/reservation/[id]', params: { id: item.id } })
                  }
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <View style={styles.rowTop}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {item.role === 'VOYAGEUR' ? 'Je réserve' : 'Je loue'} — {item.listingTitre}
                    </Text>
                    <Badge tone={RESERVATION_STATUS_TONE[item.status]}>
                      {RESERVATION_STATUS_LABEL[item.status]}
                    </Badge>
                  </View>
                  <Text style={styles.rowAmount}>{formatXOF(item.montantSejour)}</Text>
                  <Text style={styles.rowMeta}>
                    {formatDate(item.dateArrivee)} → {formatDate(item.dateDepart)} · {item.nbNuits}{' '}
                    nuit(s)
                  </Text>
                </Pressable>
              ))}
            </View>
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
  screen: { flex: 1, backgroundColor: colors.canvas },
  list: { paddingHorizontal: 20, paddingTop: spacing.sm, gap: spacing.md },
  header: { marginBottom: spacing.xs },
  footer: { gap: spacing.md, marginTop: spacing.xl },
  footerTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
    gap: 5,
    ...cardShadow,
  },
  pressed: { opacity: 0.96, transform: [{ scale: 0.995 }] },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
    flexShrink: 1,
  },
  rowAmount: {
    fontFamily: fonts.semibold,
    fontSize: font.body,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  rowMeta: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
});
