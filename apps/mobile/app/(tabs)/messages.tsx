import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AuthGate } from '@/components/auth-gate';
import { Badge, Body, EmptyState, ErrorNote, Loader, Title } from '@/components/ui';
import { useConversations } from '@/hooks/queries';
import { formatChatTime } from '@/lib/labels';
import { colors, font, radius, spacing } from '@/theme';

export default function MessagesScreen() {
  return (
    <AuthGate message="Connectez-vous pour discuter avec les bailleurs (numéros de téléphone tenus privés).">
      <ConversationsList />
    </AuthGate>
  );
}

function ConversationsList() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useConversations();

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title>Messagerie</Title>
            <Body muted>
              Les échanges passent par monbail. Les numéros et adresses e-mail sont masqués
              automatiquement.
            </Body>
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
                {dernier ? <Text style={styles.time}>{formatChatTime(dernier.createdAt)}</Text> : null}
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
  pressed: { opacity: 0.9 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowTitle: { fontSize: font.h3, fontWeight: '600', color: colors.text, flexShrink: 1 },
  time: { fontSize: font.tiny, color: colors.textFaint },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  preview: { fontSize: font.small, color: colors.textSoft, flexShrink: 1 },
});
