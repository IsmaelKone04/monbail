import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Commune, SearchListingsInput, TransactionType } from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { Body, EmptyState, ErrorNote, Input, Loader, PageHeader, Pill, Segmented } from '@/components/ui';
import { useListingSearch } from '@/hooks/queries';
import { COMMUNE_LABEL } from '@/lib/labels';
import { useTabBarInset } from '@/lib/tab-bar';
import { colors, spacing } from '@/theme';

const COMMUNES = Object.keys(COMMUNE_LABEL) as Commune[];
const TRANSACTIONS: { value: TransactionType | 'TOUS'; label: string }[] = [
  { value: 'TOUS', label: 'Tout' },
  { value: 'LOCATION', label: 'Location' },
  { value: 'VENTE', label: 'Vente' },
  { value: 'LOCATION_VENTE', label: 'Location-vente' },
];

export default function RechercheScreen() {
  const [budget, setBudget] = useState('');
  const [transaction, setTransaction] = useState<TransactionType | 'TOUS'>('TOUS');
  const [commune, setCommune] = useState<Commune | null>(null);
  const bottomInset = useTabBarInset();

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
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ListingCard item={item} />}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader
              eyebrow="Rechercher"
              title="Trouver un logement"
              description="Indiquez votre budget mensuel : monbail affiche d’abord les biens à votre prix, puis les annonces proches (± 10 %)."
            />

            <Input
              placeholder="Budget mensuel (FCFA)"
              keyboardType="number-pad"
              value={budget}
              onChangeText={setBudget}
            />

            <Segmented options={TRANSACTIONS} value={transaction} onChange={setTransaction} />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <Pill label="Toutes communes" active={commune === null} onPress={() => setCommune(null)} />
              {COMMUNES.map((c) => (
                <Pill
                  key={c}
                  label={COMMUNE_LABEL[c]}
                  active={commune === c}
                  onPress={() => setCommune(c)}
                />
              ))}
            </ScrollView>

            {isError ? <ErrorNote message={(error as Error).message} /> : null}
            {isLoading ? <Loader label="Recherche en cours…" /> : null}
            {data && !isLoading ? (
              <Body muted>
                {data.total} annonce{data.total > 1 ? 's' : ''}
              </Body>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  list: { paddingHorizontal: 20, paddingTop: spacing.sm, gap: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  chips: { gap: spacing.xs, paddingRight: 20 },
});
