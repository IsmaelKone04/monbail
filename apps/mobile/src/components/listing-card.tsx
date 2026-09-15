import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { ListingSummary, TransactionType } from '@monbail/domain';
import { COMMUNE_LABEL, montantAnnonce, PROPERTY_TYPE_LABEL } from '@/lib/labels';
import { cardShadow, colors, fonts, font, radius, spacing } from '@/theme';
import { Badge } from './ui';

/** Badge de carte — un libellé explicite par nature, pas un simple « pas-vente ». */
const BADGE_TRANSACTION: Record<TransactionType, { label: string; tone: 'brand' | 'neutral' }> = {
  LOCATION: { label: 'Location', tone: 'neutral' },
  VENTE: { label: 'Vente', tone: 'brand' },
  COURTE_DUREE: { label: 'Courte durée', tone: 'neutral' },
  LOCATION_VENTE: { label: 'Location-vente', tone: 'brand' },
};

export function ListingCard({ item }: { item: ListingSummary }) {
  const badge = BADGE_TRANSACTION[item.transactionType];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.thumbWrap}>
        {item.photoUrl ? (
          <Image source={{ uri: item.photoUrl }} style={styles.thumb} resizeMode="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Text style={styles.thumbEmptyText}>Photo à venir</Text>
          </View>
        )}
        {item.enAvant ? (
          <View style={styles.featured}>
            <Text style={styles.featuredText}>★ En avant</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.bodyWrap}>
        <Text style={styles.title} numberOfLines={2}>
          {item.titre}
        </Text>
        <Text style={styles.meta}>
          {PROPERTY_TYPE_LABEL[item.type]} · {COMMUNE_LABEL[item.commune]}
          {item.quartier ? `, ${item.quartier}` : ''}
        </Text>
        <View style={styles.row}>
          <Text style={styles.price}>{montantAnnonce(item)}</Text>
          <View style={styles.badges}>
            <Badge tone={badge.tone}>{badge.label}</Badge>
            {item.zoneNonDesservie ? <Badge tone="warning">Zone non desservie</Badge> : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
    ...cardShadow,
  },
  pressed: { opacity: 0.96, transform: [{ scale: 0.995 }] },
  thumbWrap: { position: 'relative' },
  thumb: { width: '100%', height: 168, backgroundColor: colors.sunken },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  thumbEmptyText: { fontFamily: fonts.regular, color: colors.faint, fontSize: font.small },
  featured: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.premium,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  featuredText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: font.tiny },
  bodyWrap: { padding: spacing.md, paddingTop: spacing.md, gap: 5 },
  title: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  meta: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
  row: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  price: {
    fontFamily: fonts.semibold,
    fontSize: font.body,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  badges: { flexDirection: 'row', gap: spacing.xs, flexShrink: 1, justifyContent: 'flex-end' },
});
