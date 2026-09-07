import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Commune, SearchListingsInput, TransactionType } from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { Body, EmptyState, ErrorNote, Input, Loader, Title } from '@/components/ui';
import { useListingSearch } from '@/hooks/queries';
import { COMMUNE_LABEL } from '@/lib/labels';
import { colors, font, radius, spacing } from '@/theme';

const COMMUNES = Object.keys(COMMUNE_LABEL) as Commune[];
const TRANSACTIONS: { value: TransactionType | 'TOUS'; label: string }[] = [
  { value: 'TOUS', label: 'Tout' },
  { value: 'LOCATION', label: 'Location' },
  { value: 'VENTE', label: 'Vente' },
];

export default function RechercheScreen() {
  const [budget, setBudget] = useState('');
  const [transaction, setTransaction] = useState<TransactionType | 'TOUS'>('TOUS');
  const [commune, setCommune] = useState<Commune | null>(null);

  const params = useMemo<Partial<SearchListingsInput>>(() => {
    const budgetNum = Number(budget.replace(/\s/g, ''));
    return {
      ...(transaction !== 'TOUS' ? { transactionType: transaction } : {}),
      ...(commune ? { commune } : {}),
      ...(Number.isFinite(budgetNum) && budgetNum > 0 ? { budget: budgetNum } : {}),
      pageSize: 20,
    };
  }, [budget, transaction, commune]);

  const { data, isLoading, isError, error, refetch, isRefetching } = useListingSearch(params);

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ListingCard item={item} />}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title>Trouver un logement</Title>
            <Body muted>
              Indiquez votre budget mensuel : monbail affiche d’abord les biens à votre prix, puis
              les annonces proches (± 10 %).
            </Body>

            <Input
              placeholder="Budget mensuel (FCFA)"
              keyboardType="number-pad"
              value={budget}
              onChangeText={setBudget}
            />

            <View style={styles.segment}>
              {TRANSACTIONS.map((t) => (
                <Pressable
                  key={t.value}
                  onPress={() => setTransaction(t.value)}
                  style={[styles.segmentItem, transaction === t.value && styles.segmentItemActive]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      transaction === t.value && styles.segmentTextActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <Chip label="Toutes communes" active={commune === null} onPress={() => setCommune(null)} />
              {COMMUNES.map((c) => (
                <Chip
                  key={c}
                  label={COMMUNE_LABEL[c]}
                  active={commune === c}
                  onPress={() => setCommune(c)}
                />
              ))}
            </ScrollView>

            {isError ? <ErrorNote message={(error as Error).message} /> : null}
            {isLoading ? <Loader label="Recherche en cours…" /> : null}
            {data ? (
              <Text style={styles.count}>
                {data.total} annonce{data.total > 1 ? 's' : ''}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !isError ? (
            <EmptyState
              title="Aucune annonce pour ces critères"
              hint="Élargissez le budget ou la commune."
            />
          ) : null
        }
      />
    </SafeAreaView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  segmentItem: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center' },
  segmentItemActive: { backgroundColor: colors.brandSoft },
  segmentText: { fontSize: font.small, color: colors.textSoft, fontWeight: '600' },
  segmentTextActive: { color: colors.brand },
  chips: { gap: spacing.xs, paddingRight: spacing.lg },
  chip: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: font.small, color: colors.textSoft },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  count: { fontSize: font.small, color: colors.textFaint },
});
