import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { MobileMoneyOperator } from '@monbail/domain';
import {
  Badge,
  Body,
  Button,
  Card,
  DataRow,
  ErrorNote,
  Field,
  Input,
  Loader,
  Pill,
  Screen,
  Subtitle,
  Title,
} from '@/components/ui';
import { useReservation } from '@/hooks/queries';
import {
  CANCELLATION_POLICY_LABEL,
  formatDate,
  formatXOF,
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_TONE,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { spacing } from '@/theme';

const OPERATORS = Object.values(MobileMoneyOperator);

export default function ReservationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, error } = useReservation(id ?? '');
  const { authFetch } = useSession();
  const queryClient = useQueryClient();

  const [operator, setOperator] = useState<string>(MobileMoneyOperator.WAVE);
  const [phone, setPhone] = useState('');
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setBusy(true);
      setErreur(null);
      try {
        await fn();
        setMotif('');
        void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      } catch (e) {
        setErreur(e instanceof ApiError ? e.message : 'Action impossible.');
      } finally {
        setBusy(false);
      }
    },
    [queryClient],
  );

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <Loader label="Chargement de la réservation…" />
      </Screen>
    );
  }
  if (isError || !data) {
    return (
      <Screen>
        <ErrorNote message={(error as Error | undefined)?.message ?? 'Réservation introuvable.'} />
      </Screen>
    );
  }

  const r = data;
  const estVoyageur = r.role === 'VOYAGEUR';
  const estHote = r.role === 'HOTE';
  const seq = r.sequestre;

  return (
    <Screen>
      <View style={styles.headRow}>
        <Title>{r.listingTitre}</Title>
        <Badge tone={RESERVATION_STATUS_TONE[r.status]}>{RESERVATION_STATUS_LABEL[r.status]}</Badge>
      </View>
      <Body muted>
        {formatDate(r.dateArrivee)} → {formatDate(r.dateDepart)} · {r.nbNuits} nuit(s) ·{' '}
        {r.nbVoyageurs} voyageur(s)
      </Body>

      <Card>
        <Subtitle>Le séjour</Subtitle>
        <DataRow label="Prix du séjour" value={formatXOF(r.montantSejour)} />
        {seq ? (
          <>
            <DataRow label="Frais de service" value={formatXOF(seq.fraisService)} />
            <DataRow label="Total déposé" value={formatXOF(seq.totalADeposer)} strong divider />
          </>
        ) : null}
        <DataRow label="Arrivée" value={`${r.heureArriveeDebut} – ${r.heureArriveeFin}`} />
        <DataRow label="Départ avant" value={r.heureDepart} />
        <DataRow label="Annulation" value={CANCELLATION_POLICY_LABEL[r.politiqueAnnulation]} />
        {r.motifDecision ? <Body muted>Motif : {r.motifDecision}</Body> : null}
      </Card>

      {erreur ? <ErrorNote message={erreur} /> : null}

      {estHote && r.status === 'DEMANDE' ? (
        <Card>
          <Subtitle>Décision</Subtitle>
          <Button
            title="Accepter la demande"
            loading={busy}
            onPress={() =>
              run(() =>
                authFetch('/reservations/decision', {
                  method: 'POST',
                  body: JSON.stringify({ reservationId: r.id, decision: 'ACCEPTER' }),
                }),
              )
            }
          />
          <Field label="Motif de refus (facultatif)">
            <Input value={motif} onChangeText={setMotif} />
          </Field>
          <Button
            title="Refuser"
            variant="ghost"
            loading={busy}
            onPress={() =>
              run(() =>
                authFetch('/reservations/decision', {
                  method: 'POST',
                  body: JSON.stringify({
                    reservationId: r.id,
                    decision: 'REFUSER',
                    motif: motif || undefined,
                  }),
                }),
              )
            }
          />
        </Card>
      ) : null}

      {estVoyageur && r.status === 'ACCEPTEE' ? (
        <Card>
          <Subtitle>Payer le séjour</Subtitle>
          <Body muted>Avant le {r.paiementEcheanceLe ? formatDate(r.paiementEcheanceLe) : '—'}.</Body>
          <Field label="Opérateur">
            <View style={styles.opRow}>
              {OPERATORS.map((op) => (
                <Pill
                  key={op}
                  label={op}
                  active={operator === op}
                  onPress={() => setOperator(op)}
                />
              ))}
            </View>
          </Field>
          <Field label="Numéro payeur">
            <Input
              value={phone}
              onChangeText={setPhone}
              placeholder="+2250700000000"
              keyboardType="phone-pad"
            />
          </Field>
          <Button
            title={seq ? `Payer ${formatXOF(seq.totalADeposer)}` : 'Payer le séjour'}
            loading={busy}
            onPress={() =>
              run(() =>
                authFetch('/reservations/financer', {
                  method: 'POST',
                  body: JSON.stringify({
                    reservationId: r.id,
                    operator,
                    payerPhone: phone.trim(),
                  }),
                }),
              )
            }
          />
        </Card>
      ) : null}

      {estVoyageur && r.status === 'CONFIRMEE' ? (
        <Button
          title="Je suis arrivé(e)"
          loading={busy}
          onPress={() =>
            run(() =>
              authFetch('/reservations/confirmer-arrivee', {
                method: 'POST',
                body: JSON.stringify({ reservationId: r.id }),
              }),
            )
          }
        />
      ) : null}

      {['DEMANDE', 'ACCEPTEE', 'CONFIRMEE'].includes(r.status) ? (
        <Card>
          <Subtitle>Annuler</Subtitle>
          {estVoyageur && r.apercuAnnulation ? (
            <Body muted>
              Remboursement de {r.apercuAnnulation.remboursePct}% du séjour (
              {formatXOF(r.apercuAnnulation.remboursementVoyageur)}), hors frais de service.
            </Body>
          ) : null}
          <Field label={estHote ? 'Motif (obligatoire)' : 'Motif (facultatif)'}>
            <Input value={motif} onChangeText={setMotif} />
          </Field>
          <Button
            title="Annuler la réservation"
            variant="ghost"
            loading={busy}
            onPress={() =>
              run(() =>
                authFetch('/reservations/annuler', {
                  method: 'POST',
                  body: JSON.stringify({ reservationId: r.id, motif: motif || undefined }),
                }),
              )
            }
          />
        </Card>
      ) : null}

      {r.status === 'CONFIRMEE' || r.status === 'EN_COURS' ? (
        <Card>
          <Subtitle>Un problème ?</Subtitle>
          <Field label="Décrivez le litige">
            <Input value={motif} onChangeText={setMotif} />
          </Field>
          <Button
            title="Ouvrir un litige"
            variant="ghost"
            loading={busy}
            onPress={() =>
              run(() =>
                authFetch('/reservations/litige', {
                  method: 'POST',
                  body: JSON.stringify({ reservationId: r.id, motif }),
                }),
              )
            }
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  opRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
