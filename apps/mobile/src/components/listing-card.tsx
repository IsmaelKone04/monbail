import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { ListingSummary } from '@monbail/domain';
import { COMMUNE_LABEL, montantAnnonce, PROPERTY_TYPE_LABEL } from '@/lib/labels';
import { colors, font, radius, spacing } from '@/theme';
import { Badge } from './ui';

export function ListingCard({ item }: { item: ListingSummary }) {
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
            <Badge tone={item.transactionType === 'VENTE' ? 'brand' : 'neutral'}>
              {item.transactionType === 'VENTE' ? 'Vente' : 'Location'}
            </Badge>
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
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.9 },
  thumbWrap: { position: 'relative' },
  thumb: { width: '100%', height: 160, backgroundColor: colors.brandSoft },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  thumbEmptyText: { color: colors.textFaint, fontSize: font.small },
  featured: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  featuredText: { color: '#fff', fontSize: font.tiny, fontWeight: '700' },
  bodyWrap: { padding: spacing.md, gap: spacing.xs },
  title: { fontSize: font.h3, fontWeight: '600', color: colors.text },
  meta: { fontSize: font.small, color: colors.textSoft },
  row: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  price: { fontSize: font.body, fontWeight: '700', color: colors.brand },
  badges: { flexDirection: 'row', gap: spacing.xs, flexShrink: 1, justifyContent: 'flex-end' },
});
