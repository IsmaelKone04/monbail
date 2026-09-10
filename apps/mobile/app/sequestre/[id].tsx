import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { MobileMoneyOperator, type EscrowDetail } from '@monbail/domain';
import {
  Alert,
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
import { useEscrow } from '@/hooks/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { colors, fonts, font, spacing } from '@/theme';

const OPERATORS = Object.values(MobileMoneyOperator);
const OPERATOR_LABEL: Record<string, string> = {
  ORANGE: 'Orange Money',
  MTN: 'MTN MoMo',
  MOOV: 'Moov Money',
  WAVE: 'Wave',
};
const LITIGE_STATES = new Set(['FONDS_SECURISES', 'AVANCE_LIBEREE', 'BAIL_ACTIF']);

export default function SequestreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, error } = useEscrow(id ?? '');
  const { authFetch } = useSession();
  const queryClient = useQueryClient();

  const [panel, setPanel] = useState<'none' | 'fund' | 'confirm' | 'litige'>('none');
  const [busy, setBusy] = useState(false);
  const [actionErreur, setActionErreur] = useState<string | null>(null);

  const [operator, setOperator] = useState<string>(MobileMoneyOperator.WAVE);
  const [payerPhone, setPayerPhone] = useState('');
  const [commentaire, setCommentaire] = useState('');
  const [motif, setMotif] = useState('');

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['escrow'] });
  }, [queryClient]);

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setBusy(true);
      setActionErreur(null);
      try {
        await fn();
        setPanel('none');
        setCommentaire('');
        setMotif('');
        refresh();
      } catch (e) {
        setActionErreur(e instanceof ApiError ? e.message : 'Action impossible.');
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <Loader label="Chargement du séquestre…" />
      </Screen>
    );
  }
  if (isError || !data) {
    return (
      <Screen>
        <ErrorNote message={(error as Error | undefined)?.message ?? 'Séquestre introuvable.'} />
      </Screen>
    );
  }

  const escrow: EscrowDetail = data;
  const estLocataire = escrow.role === 'LOCATAIRE';

  return (
    <Screen>
      <View style={styles.headRow}>
        <Title>Séquestre</Title>
        <Badge tone={ESCROW_STATE_TONE[escrow.state]}>{ESCROW_STATE_LABEL[escrow.state]}</Badge>
      </View>
      <Body muted>
        Ouvert le {formatDate(escrow.createdAt)} · rôle : {estLocataire ? 'locataire' : 'bailleur'}
      </Body>

      <Card>
        <Subtitle>Ventilation</Subtitle>
        <DataRow label="Loyer mensuel" value={formatXOF(escrow.loyerMensuel)} />
        <DataRow label="Avance" value={formatXOF(escrow.avance)} />
        <DataRow label="Caution" value={formatXOF(escrow.caution)} />
        <DataRow label="Frais de service" value={formatXOF(escrow.fraisService)} />
        <DataRow label="Commission monbail" value={formatXOF(escrow.commission)} />
        <DataRow label="Total à déposer" value={formatXOF(escrow.totalADeposer)} strong divider />
        <DataRow label="Net bailleur (avance)" value={formatXOF(escrow.netProprietaire)} />
        {escrow.retractationDeadline ? (
          <Body muted>Rétractation possible jusqu’au {formatDate(escrow.retractationDeadline)}.</Body>
        ) : null}
      </Card>

      {actionErreur ? <ErrorNote message={actionErreur} /> : null}

      {/* ── Actions locataire ─────────────────────────────────────────────── */}
      {estLocataire && escrow.state === 'INITIEE' ? (
        panel === 'fund' ? (
          <Card>
            <Subtitle>Déposer via Mobile Money</Subtitle>
            <Field label="Opérateur">
              <View style={styles.opRow}>
                {OPERATORS.map((op) => (
                  <Pill
                    key={op}
                    label={OPERATOR_LABEL[op] ?? op}
                    active={operator === op}
                    onPress={() => setOperator(op)}
                  />
                ))}
              </View>
            </Field>
            <Field label="Numéro payeur" hint="Le compte Mobile Money qui règle le dépôt.">
              <Input
                placeholder="+2250700000000"
                keyboardType="phone-pad"
                value={payerPhone}
                onChangeText={setPayerPhone}
              />
            </Field>
            <Button
              title={`Payer ${formatXOF(escrow.totalADeposer)}`}
              loading={busy}
              onPress={() =>
                run(async () => {
                  const res = await authFetch<{ redirectUrl?: string }>('/escrow/financer', {
                    method: 'POST',
                    body: JSON.stringify({
                      escrowId: escrow.id,
                      operator,
                      payerPhone: payerPhone.trim(),
                    }),
                  });
                  // PSP à redirection (CinetPay…) : ouvrir la page de paiement.
                  if (res.redirectUrl) await Linking.openURL(res.redirectUrl);
                })
              }
            />
            <Button title="Annuler" variant="ghost" onPress={() => setPanel('none')} />
          </Card>
        ) : (
          <Button title="Financer le séquestre" onPress={() => setPanel('fund')} />
        )
      ) : null}

      {estLocataire && escrow.state === 'FONDS_SECURISES' ? (
        panel === 'confirm' ? (
          <Card>
            <Subtitle>Confirmer votre entrée</Subtitle>
            <Body muted>
              Confirmez seulement une fois les clés en main et le logement conforme. L’avance est
              alors libérée au bailleur.
            </Body>
            <Field label="Commentaire (facultatif)">
              <Input multiline value={commentaire} onChangeText={setCommentaire} />
            </Field>
            <Button
              title="Tout est conforme — libérer l’avance"
              loading={busy}
              onPress={() =>
                run(() =>
                  authFetch('/escrow/confirmer-entree', {
                    method: 'POST',
                    body: JSON.stringify({
                      escrowId: escrow.id,
                      conforme: true,
                      commentaire: commentaire.trim() || undefined,
                    }),
                  }),
                )
              }
            />
            <Button
              title="Le logement n’est pas conforme"
              variant="danger"
              loading={busy}
              onPress={() =>
                run(() =>
                  authFetch('/escrow/confirmer-entree', {
                    method: 'POST',
                    body: JSON.stringify({
                      escrowId: escrow.id,
                      conforme: false,
                      commentaire: commentaire.trim() || undefined,
                    }),
                  }),
                )
              }
            />
            <Button title="Fermer" variant="ghost" onPress={() => setPanel('none')} />
          </Card>
        ) : (
          <Button title="Confirmer mon entrée dans les lieux" onPress={() => setPanel('confirm')} />
        )
      ) : null}

      {LITIGE_STATES.has(escrow.state) ? (
        panel === 'litige' ? (
          <Card>
            <Subtitle>Ouvrir un litige</Subtitle>
            <Body muted>
              L’équipe monbail instruit le dossier et arbitre la répartition des fonds.
            </Body>
            <Field label="Motif" hint="Au moins 10 caractères.">
              <Input multiline value={motif} onChangeText={setMotif} />
            </Field>
            <Button
              title="Envoyer le litige"
              variant="danger"
              loading={busy}
              disabled={motif.trim().length < 10}
              onPress={() =>
                run(() =>
                  authFetch('/escrow/litige', {
                    method: 'POST',
                    body: JSON.stringify({ escrowId: escrow.id, motif: motif.trim() }),
                  }),
                )
              }
            />
            <Button title="Annuler" variant="ghost" onPress={() => setPanel('none')} />
          </Card>
        ) : (
          <Button title="Signaler un litige" variant="secondary" onPress={() => setPanel('litige')} />
        )
      ) : null}

      {escrow.state === 'LITIGE' ? (
        <Alert tone="danger" title="Litige en cours">
          Le dossier est entre les mains de l’équipe monbail. Suivez les échanges de médiation sur le
          site.
        </Alert>
      ) : null}

      {/* ── Historique ────────────────────────────────────────────────────── */}
      <Card>
        <Subtitle>Paiements</Subtitle>
        {escrow.paiements.length === 0 ? (
          <Body muted>Aucun paiement pour l’instant.</Body>
        ) : (
          escrow.paiements.map((p) => (
            <DataRow
              key={p.id}
              label={`${PAYMENT_PURPOSE_LABEL[p.purpose] ?? p.purpose} · ${
                PAYMENT_STATUS_LABEL[p.status] ?? p.status
              }`}
              value={formatXOF(p.amount)}
            />
          ))
        )}
      </Card>

      <Card>
        <Subtitle>Journal</Subtitle>
        {escrow.evenements.map((e, i) => (
          <View key={`${e.le}-${i}`} style={[styles.event, i > 0 && styles.eventDivider]}>
            <Text style={styles.eventLabel}>{e.evenement}</Text>
            <Text style={styles.eventMeta}>
              {e.de} → {e.vers} · {formatDate(e.le)}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  opRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  event: { paddingVertical: 6, gap: 2 },
  eventDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  eventLabel: { fontFamily: fonts.medium, fontSize: font.small, color: colors.ink },
  eventMeta: { fontFamily: fonts.regular, fontSize: font.tiny, color: colors.faint },
});
