import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AuthGate } from '@/components/auth-gate';
import { Badge, EmptyState, ErrorNote, Loader, PageHeader } from '@/components/ui';
import { useConversations } from '@/hooks/queries';
import { formatChatTime } from '@/lib/labels';
import { useTabBarInset } from '@/lib/tab-bar';
import { cardShadow, colors, fonts, font, radius, spacing } from '@/theme';

export default function MessagesScreen() {
  return (
    <AuthGate message="Connectez-vous pour discuter avec les bailleurs (numéros de téléphone tenus privés).">
      <ConversationsList />
    </AuthGate>
  );
}

function ConversationsList() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useConversations();
  const bottomInset = useTabBarInset();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader
              eyebrow="Messages"
              title="Messagerie"
              description="Les échanges passent par monbail. Les numéros et adresses e-mail sont masqués automatiquement."
            />
            {isError ? <ErrorNote message={(error as Error).message} /> : null}
            {isLoading ? <Loader label="Chargement…" /> : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !isError ? (
            <EmptyState
              title="Aucune conversation"
              hint="Depuis une annonce, appuyez sur « Contacter le bailleur »."
            />
          ) : null
        }
        renderItem={({ item }) => {
          const dernier = item.dernierMessage;
          return (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/conversation/[id]', params: { id: item.id } })
              }
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.rowTop}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.listingTitre}
                </Text>
                {dernier ? (
                  <Text style={styles.time}>{formatChatTime(dernier.createdAt)}</Text>
                ) : null}
              </View>
              <View style={styles.rowBottom}>
                <Text style={styles.preview} numberOfLines={1}>
                  {dernier?.body ?? 'Nouvelle conversation'}
                </Text>
                {item.nonLus > 0 ? <Badge tone="brand">{item.nonLus}</Badge> : null}
              </View>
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
  header: { marginBottom: spacing.xs },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
    gap: 6,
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
  time: { fontFamily: fonts.regular, fontSize: font.tiny, color: colors.faint },
  rowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  preview: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted, flexShrink: 1 },
});
