import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { AuthGate } from '@/components/auth-gate';
import { Body, Button, EmptyState, ErrorNote, Loader, Title } from '@/components/ui';
import { useNotifications } from '@/hooks/queries';
import { formatChatTime, notificationTexte } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { colors, font, radius, spacing } from '@/theme';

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
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title>Alertes</Title>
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
                <Text style={styles.rowTitle}>{titre}</Text>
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
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, gap: spacing.sm },
  header: { gap: spacing.sm, marginBottom: spacing.xs },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  rowUnread: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowTitle: { fontSize: font.h3, fontWeight: '600', color: colors.text, flexShrink: 1 },
  time: { fontSize: font.tiny, color: colors.textFaint },
});
