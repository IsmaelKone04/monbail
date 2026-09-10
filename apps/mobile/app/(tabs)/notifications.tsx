import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { AuthGate } from '@/components/auth-gate';
import { Body, Button, EmptyState, ErrorNote, Loader, PageHeader } from '@/components/ui';
import { useNotifications } from '@/hooks/queries';
import { formatChatTime, notificationTexte } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { useTabBarInset } from '@/lib/tab-bar';
import { cardShadow, colors, fonts, font, radius, spacing } from '@/theme';

export default function NotificationsScreen() {
  return (
    <AuthGate message="Connectez-vous pour recevoir les alertes de recherche et le suivi de vos séquestres.">
      <NotificationsFeed />
    </AuthGate>
  );
}

function NotificationsFeed() {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch, isRefetching } = useNotifications();
  const bottomInset = useTabBarInset();

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);

  const markOne = useCallback(
    async (id: string) => {
      await authFetch(`/notifications/${id}/lu`, { method: 'POST' }).catch(() => undefined);
      invalidate();
    },
    [authFetch, invalidate],
  );

  const markAll = useCallback(async () => {
    await authFetch('/notifications/tout-lu', { method: 'POST' }).catch(() => undefined);
    invalidate();
  }, [authFetch, invalidate]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader eyebrow="Alertes" title="Vos alertes" />
            {isError ? <ErrorNote message={(error as Error).message} /> : null}
            {isLoading ? <Loader label="Chargement…" /> : null}
            {data && data.nonLues > 0 ? (
              <Button title="Tout marquer comme lu" variant="secondary" onPress={markAll} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !isError ? (
            <EmptyState title="Aucune notification" hint="Vos alertes apparaîtront ici." />
          ) : null
        }
        renderItem={({ item }) => {
          const { titre, texte } = notificationTexte(item.template, item.payload);
          return (
            <Pressable
              onPress={() => (item.lu ? undefined : markOne(item.id))}
              style={[styles.row, !item.lu && styles.rowUnread]}
            >
              <View style={styles.rowTop}>
                <View style={styles.rowTitleWrap}>
                  {!item.lu ? <View style={styles.dot} /> : null}
                  <Text style={styles.rowTitle}>{titre}</Text>
                </View>
                <Text style={styles.time}>{formatChatTime(item.creeLe)}</Text>
              </View>
              {texte ? <Body muted>{texte}</Body> : null}
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  list: { paddingHorizontal: 20, paddingTop: spacing.sm, gap: spacing.sm },
  header: { marginBottom: spacing.xs, gap: spacing.md },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
    gap: 6,
    ...cardShadow,
  },
  rowUnread: { borderColor: colors.brandSoft, backgroundColor: colors.brandSoft },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 999, backgroundColor: colors.brand },
  rowTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
    flexShrink: 1,
  },
  time: { fontFamily: fonts.regular, fontSize: font.tiny, color: colors.faint },
});
