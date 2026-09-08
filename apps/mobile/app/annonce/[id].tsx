import { useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  googleMapsSearchUrl,
  nuitsEntre,
  type Conversation,
  type DevisSejourView,
  type EscrowDetail,
  type ReservationDetail,
} from '@monbail/domain';
import {
  Alert,
  Badge,
  Body,
  Button,
  Card,
  Divider,
  ErrorNote,
  Field,
  Input,
  Loader,
  Screen,
  Subtitle,
  Title,
} from '@/components/ui';
import { useListing } from '@/hooks/queries';
import {
  CANCELLATION_POLICY_LABEL,
  COMMUNE_LABEL,
  formatXOF,
  montantAnnonce,
  PROPERTY_TYPE_LABEL,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { colors, font, radius, spacing } from '@/theme';

export default function AnnonceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, error } = useListing(id ?? '');
  const { status, authFetch } = useSession();
  const [action, setAction] = useState<'idle' | 'contact' | 'reserve' | 'devis'>('idle');
  const [actionErreur, setActionErreur] = useState<string | null>(null);
  const [arrivee, setArrivee] = useState('');
  const [depart, setDepart] = useState('');
  const [devis, setDevis] = useState<DevisSejourView | null>(null);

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

  async function calculerSejour() {
    if (!data) return;
    setAction('devis');
    setActionErreur(null);
    setDevis(null);
    try {
      const d = await authFetch<DevisSejourView>('/reservations/devis', {
        method: 'POST',
        body: JSON.stringify({ listingId: data.id, dateArrivee: arrivee, dateDepart: depart }),
      });
      setDevis(d);
      if (!d.disponible) setActionErreur('Ces dates ne sont pas disponibles.');
    } catch (e) {
      setActionErreur(e instanceof ApiError ? e.message : 'Calcul impossible.');
    } finally {
      setAction('idle');
    }
  }

  async function demanderSejour() {
    if (!data) return;
    if (status !== 'authenticated') {
      router.push('/connexion');
      return;
    }
    setAction('reserve');
    setActionErreur(null);
    try {
      const res = await authFetch<ReservationDetail>('/reservations', {
        method: 'POST',
        body: JSON.stringify({
          listingId: data.id,
          dateArrivee: arrivee,
          dateDepart: depart,
          nbVoyageurs: 1,
        }),
      });
      router.push({ pathname: '/reservation/[id]', params: { id: res.id } });
    } catch (e) {
      setActionErreur(e instanceof ApiError ? e.message : 'Demande impossible.');
    } finally {
      setAction('idle');
    }
  }

  const cd = data.courteDuree;
  const nuits = arrivee && depart ? nuitsEntre(arrivee, depart) : 0;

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
          {data.transactionType === 'VENTE'
            ? 'Vente'
            : data.transactionType === 'COURTE_DUREE'
              ? 'Meublé courte durée'
              : 'Location'}
        </Badge>
        {data.meuble && data.transactionType !== 'COURTE_DUREE' ? (
          <Badge tone="neutral">Meublé</Badge>
        ) : null}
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

      {cd ? (
        <Card>
          <Subtitle>Séjour & règlement</Subtitle>
          <Row label="Tarif / nuitée" value={formatXOF(cd.tarifJournee)} />
          <Row
            label="Séjour"
            value={`${cd.sejourMinNuits} – ${cd.sejourMaxNuits ?? '∞'} nuits`}
          />
          <Row label="Arrivée" value={`${cd.heureArriveeDebut} – ${cd.heureArriveeFin}`} />
          <Row label="Départ avant" value={cd.heureDepart} />
          <Row label="Capacité" value={`${cd.capaciteVoyageurs} voyageur(s)`} />
          <Divider />
          <Row label="Animaux" value={cd.animauxAutorises ? 'Autorisés' : 'Non'} />
          <Row label="Fumeur" value={cd.fumeurAutorise ? 'Autorisé' : 'Non'} />
          <Row label="Mineurs" value={cd.mineursAutorises ? 'Acceptés' : 'Non'} />
          <Row label="Fêtes" value={cd.fetesAutorisees ? 'Autorisées' : 'Non'} />
          <Row label="Annulation" value={CANCELLATION_POLICY_LABEL[cd.politiqueAnnulation]} />
          {cd.reglesComplementaires ? <Body muted>{cd.reglesComplementaires}</Body> : null}
          <Body muted>
            Fonctionnement de type hôtel : aucune caution. Le paiement est conservé par monbail et
            versé à l’hôte 24 h après votre arrivée.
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

      {cd ? (
        <Card>
          <Subtitle>Demander à réserver</Subtitle>
          <Field label="Arrivée (AAAA-MM-JJ)">
            <Input value={arrivee} onChangeText={setArrivee} placeholder="2026-11-01" autoCapitalize="none" />
          </Field>
          <Field label="Départ (AAAA-MM-JJ)">
            <Input value={depart} onChangeText={setDepart} placeholder="2026-11-04" autoCapitalize="none" />
          </Field>
          <Button
            title="Calculer le prix"
            variant="secondary"
            onPress={calculerSejour}
            loading={action === 'devis'}
            disabled={nuits < 1}
          />
          {devis ? (
            <>
              <Divider />
              <Row
                label={`${formatXOF(devis.tarifJournee)} × ${devis.nbNuits} nuit(s)`}
                value={formatXOF(devis.sousTotal)}
              />
              {devis.remiseSejourProlonge > 0 ? (
                <Row label="Remise séjour prolongé" value={`− ${formatXOF(devis.remiseSejourProlonge)}`} />
              ) : null}
              <Row label="Frais de service" value={formatXOF(devis.fraisService)} />
              <Row label="Total à payer" value={formatXOF(devis.totalADeposer)} />
              <Button
                title="Demander à réserver"
                onPress={demanderSejour}
                loading={action === 'reserve'}
                disabled={!devis.disponible}
              />
            </>
          ) : null}
        </Card>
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
