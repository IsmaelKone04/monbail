import { useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { googleMapsSearchUrl, type Conversation, type EscrowDetail } from '@monbail/domain';
import {
  Alert,
  Badge,
  Body,
  Button,
  Card,
  Divider,
  ErrorNote,
  Loader,
  Screen,
  Subtitle,
  Title,
} from '@/components/ui';
import { useListing } from '@/hooks/queries';
import { COMMUNE_LABEL, formatXOF, montantAnnonce, PROPERTY_TYPE_LABEL } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { colors, font, radius, spacing } from '@/theme';

export default function AnnonceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, error } = useListing(id ?? '');
  const { status, authFetch } = useSession();
  const [action, setAction] = useState<'idle' | 'contact' | 'reserve'>('idle');
  const [actionErreur, setActionErreur] = useState<string | null>(null);

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <Loader label="Chargement de l’annonce…" />
      </Screen>
    );
  }
  if (isError || !data) {
    return (
      <Screen>
        <ErrorNote message={(error as Error | undefined)?.message ?? 'Annonce introuvable.'} />
      </Screen>
    );
  }

  const photos = data.photos.filter((p) => p.url && p.pretPourAffichage);

  async function contacter() {
    if (!data) return;
    if (status !== 'authenticated') {
      router.push('/connexion');
      return;
    }
    setAction('contact');
    setActionErreur(null);
    try {
      const conv = await authFetch<Conversation>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ listingId: data.id }),
      });
      router.push({ pathname: '/conversation/[id]', params: { id: conv.id } });
    } catch (e) {
      setActionErreur(
        e instanceof ApiError ? e.message : 'Impossible d’ouvrir la conversation.',
      );
    } finally {
      setAction('idle');
    }
  }

  async function reserver() {
    if (!data) return;
    if (status !== 'authenticated') {
      router.push('/connexion');
      return;
    }
    setAction('reserve');
    setActionErreur(null);
    try {
      const escrow = await authFetch<EscrowDetail>('/escrow', {
        method: 'POST',
        body: JSON.stringify({ listingId: data.id }),
      });
      router.push({ pathname: '/sequestre/[id]', params: { id: escrow.id } });
    } catch (e) {
      setActionErreur(e instanceof ApiError ? e.message : 'Réservation impossible.');
    } finally {
      setAction('idle');
    }
  }

  return (
    <Screen>
      {photos.length > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {photos.map((p) => (
            <Image key={p.id} source={{ uri: p.url ?? undefined }} style={styles.photo} />
          ))}
        </ScrollView>
      ) : (
        <View style={[styles.photo, styles.photoEmpty]}>
          <Text style={styles.photoEmptyText}>Photos en cours de traitement</Text>
        </View>
      )}

      <View style={styles.badges}>
        <Badge tone={data.transactionType === 'VENTE' ? 'brand' : 'neutral'}>
          {data.transactionType === 'VENTE' ? 'Vente' : 'Location'}
        </Badge>
        {data.meuble ? <Badge tone="neutral">Meublé</Badge> : null}
        {data.indivision ? <Badge tone="warning">Indivision déclarée</Badge> : null}
        {data.zoneNonDesservie ? <Badge tone="warning">Zone non desservie</Badge> : null}
      </View>

      <Title>{data.titre}</Title>
      <Text style={styles.price}>{montantAnnonce(data)}</Text>
      <Body muted>
        {PROPERTY_TYPE_LABEL[data.type]} · {COMMUNE_LABEL[data.commune]}
        {data.quartier ? `, ${data.quartier}` : ''} · {data.surfaceM2} m²
        {data.nombrePieces ? ` · ${data.nombrePieces} pièces` : ''}
      </Body>

      {data.transactionType === 'LOCATION' ? (
        <Card>
          <Subtitle>Conditions d’entrée</Subtitle>
          <Row label="Avance" value={data.avanceDemandee != null ? formatXOF(data.avanceDemandee) : '—'} />
          <Row
            label="Caution"
            value={data.cautionDemandee != null ? formatXOF(data.cautionDemandee) : '—'}
          />
          <Body muted>
            À la réservation, l’avance et la caution sont déposées en séquestre monbail, pas versées
            directement au bailleur.
          </Body>
        </Card>
      ) : null}

      <Card>
        <Subtitle>Description</Subtitle>
        <Body>{data.description}</Body>
        <Divider />
        <Row label="Adresse déclarée" value={data.adresseDeclaree} />
        {data.reperes ? <Row label="Repères" value={data.reperes} /> : null}
        {data.geo ? (
          <Button
            title="Ouvrir dans Google Maps"
            variant="ghost"
            onPress={() => {
              if (data.geo) void Linking.openURL(googleMapsSearchUrl(data.geo));
            }}
          />
        ) : null}
      </Card>

      <Card>
        <Subtitle>Le propriétaire</Subtitle>
        <Text style={styles.owner}>{data.proprietaire.fullName}</Text>
        <View style={styles.badges}>
          {data.proprietaire.monbailScore != null ? (
            <Badge tone="brand">Score {data.proprietaire.monbailScore}/100</Badge>
          ) : null}
          {data.proprietaire.badges.map((b) => (
            <Badge key={b} tone="success">
              {b}
            </Badge>
          ))}
        </View>
      </Card>

      {actionErreur ? <ErrorNote message={actionErreur} /> : null}
      {status === 'anonymous' ? (
        <Alert tone="brand" title="Connexion requise">
          Connectez-vous pour contacter le bailleur ou réserver ce bien.
        </Alert>
      ) : null}

      {data.transactionType === 'LOCATION' ? (
        <Button
          title="Réserver ce logement"
          onPress={reserver}
          loading={action === 'reserve'}
          disabled={action === 'contact'}
        />
      ) : null}
      <Button
        title="Contacter le bailleur"
        variant="secondary"
        onPress={contacter}
        loading={action === 'contact'}
        disabled={action === 'reserve'}
      />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: 320, height: 200, borderRadius: radius.md, marginRight: spacing.sm, backgroundColor: colors.brandSoft },
  photoEmpty: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  photoEmptyText: { color: colors.textFaint, fontSize: font.small },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  price: { fontSize: font.h2, fontWeight: '700', color: colors.brand },
  owner: { fontSize: font.body, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  rowLabel: { fontSize: font.small, color: colors.textSoft, flexShrink: 1 },
  rowValue: { fontSize: font.small, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
