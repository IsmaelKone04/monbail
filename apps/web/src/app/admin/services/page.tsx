'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Commune,
  ServiceRequestStatus,
  ServiceType,
  type ServiceProviderView,
  type ServiceRequestView,
} from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  useAdminServiceProviders,
  useAdminServiceRequest,
  useAdminServiceRequests,
} from '@/lib/queries';
import { useSession } from '@/lib/session';
import {
  COMMUNE_LABEL,
  SERVICE_DISTANCE_LABEL,
  SERVICE_REQUEST_STATUS_LABEL,
  SERVICE_REQUEST_STATUS_TONE,
  SERVICE_TYPE_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function DemandePanel({
  id,
  providers,
  onChange,
}: {
  id: string;
  providers: ServiceProviderView[];
  onChange: () => void;
}) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data } = useAdminServiceRequest(id, true);
  const [status, setStatus] = useState('');
  const [prestataireId, setPrestataireId] = useState('');
  const [montantDevis, setMontantDevis] = useState('');
  const [dateProgrammee, setDateProgrammee] = useState('');
  const [messagePrestataire, setMessagePrestataire] = useState('');
  const [noteInterne, setNoteInterne] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authFetch<ServiceRequestView>(`/admin/services/demandes/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          ...(status ? { status } : {}),
          ...(prestataireId ? { prestataireId } : {}),
          ...(montantDevis ? { montantDevis: Number(montantDevis) } : {}),
          ...(dateProgrammee ? { dateProgrammee } : {}),
          ...(messagePrestataire.trim() ? { messagePrestataire } : {}),
          ...(noteInterne.trim() ? { noteInterne } : {}),
        }),
      });
      setStatus('');
      setMontantDevis('');
      setDateProgrammee('');
      setMessagePrestataire('');
      setNoteInterne('');
      await qc.invalidateQueries({ queryKey: ['admin', 'services', 'demande', id] });
      onChange();
    } catch {
      setError('Mise à jour impossible — vérifiez le devis / la date requis pour ce statut.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) return null;
  const compatibles = providers.filter((p) => p.type === data.type);

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-ink">
            {SERVICE_TYPE_LABEL[data.type]} · {data.reference}
          </p>
          <p className="text-xs text-faint">
            {data.type === 'DEMENAGEMENT' && data.communeDepart
              ? `${COMMUNE_LABEL[data.communeDepart]} → ${COMMUNE_LABEL[data.commune]}`
              : COMMUNE_LABEL[data.commune]}
            {data.quartier ? ` · ${data.quartier}` : ''} · {data.surfaceM2} m² · {data.nombrePieces} p.
          </p>
        </div>
        <Badge tone={SERVICE_REQUEST_STATUS_TONE[data.status]}>
          {SERVICE_REQUEST_STATUS_LABEL[data.status]}
        </Badge>
      </div>

      <div className="rounded-sm bg-sunken p-3 text-xs text-muted">
        <p>
          Estimation figée : <strong className="text-ink">{formatXOF(data.montantEstime)}</strong> (
          {formatXOF(data.fourchetteBasse)} – {formatXOF(data.fourchetteHaute)})
        </p>
        {data.type === 'DEMENAGEMENT' && data.distance && (
          <p>{SERVICE_DISTANCE_LABEL[data.distance]}</p>
        )}
        <ul className="mt-1 space-y-0.5">
          {data.hypotheses.map((h) => (
            <li key={h}>• {h}</li>
          ))}
        </ul>
        {data.notes && <p className="mt-1 italic">« {data.notes} »</p>}
        {data.dateSouhaitee && <p className="mt-1">Souhaité : {formatDate(data.dateSouhaitee)}</p>}
        {data.escrowId && <p className="mt-1">Séquestre lié : {data.escrowId.slice(0, 8)}</p>}
        {data.noteInterne && (
          <p className="mt-1 rounded-sm bg-premium-wash px-2 py-1 text-premium">🔒 {data.noteInterne}</p>
        )}
        {data.note != null && (
          <p className="mt-1 text-premium">
            Avis usager : {'★'.repeat(data.note)} {data.commentaire && `« ${data.commentaire} »`}
          </p>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={submit} className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Statut">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">— inchangé —</option>
              {Object.values(ServiceRequestStatus).map((s) => (
                <option key={s} value={s}>
                  {SERVICE_REQUEST_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Prestataire">
            <Select value={prestataireId} onChange={(e) => setPrestataireId(e.target.value)}>
              <option value="">
                {data.prestataireNom ? `Actuel : ${data.prestataireNom}` : '— aucun —'}
              </option>
              {compatibles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Montant du devis (FCFA)">
            <Input
              type="number"
              inputMode="numeric"
              value={montantDevis}
              onChange={(e) => setMontantDevis(e.target.value)}
              placeholder={data.montantDevis != null ? String(data.montantDevis) : ''}
            />
          </Field>
          <Field label="Date d’intervention">
            <Input
              type="date"
              value={dateProgrammee}
              onChange={(e) => setDateProgrammee(e.target.value)}
            />
          </Field>
        </div>
        <Textarea
          value={messagePrestataire}
          onChange={(e) => setMessagePrestataire(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Message visible par l’usager (devis, créneau…)"
        />
        <Textarea
          value={noteInterne}
          onChange={(e) => setNoteInterne(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Note interne (invisible de l’usager)"
        />
        <Button type="submit" variant="brand" loading={busy}>
          Appliquer
        </Button>
      </form>
    </Card>
  );
}

function ProvidersTab() {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data } = useAdminServiceProviders(true);
  const [nom, setNom] = useState('');
  const [type, setType] = useState<string>(ServiceType.DEMENAGEMENT);
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [communes, setCommunes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleCommune(c: string): void {
    setCommunes((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  }

  async function create(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authFetch('/admin/services/prestataires', {
        method: 'POST',
        body: JSON.stringify({
          nom,
          type,
          telephone,
          email: email.trim() || undefined,
          communes,
        }),
      });
      setNom('');
      setTelephone('');
      setEmail('');
      setCommunes([]);
      await qc.invalidateQueries({ queryKey: ['admin', 'services', 'prestataires'] });
    } catch {
      setError('Création impossible — vérifiez le téléphone et au moins une commune.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActif(p: ServiceProviderView): Promise<void> {
    await authFetch(`/admin/services/prestataires/${p.id}`, {
      method: 'POST',
      body: JSON.stringify({ actif: !p.actif }),
    });
    await qc.invalidateQueries({ queryKey: ['admin', 'services', 'prestataires'] });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        {data?.map((p) => (
          <Card key={p.id} className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-ink">
                {p.nom} <span className="text-xs text-faint">· {SERVICE_TYPE_LABEL[p.type]}</span>
              </p>
              <p className="text-xs text-faint">
                {p.telephone} · {p.communes.map((c) => COMMUNE_LABEL[c]).join(', ')}
              </p>
              {p.noteMoyenne != null && (
                <p className="text-xs text-premium">
                  {p.noteMoyenne.toFixed(1)} ★ ({p.nbAvis} avis)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => toggleActif(p)}
              className="shrink-0"
              aria-label={p.actif ? 'Désactiver' : 'Activer'}
            >
              <Badge tone={p.actif ? 'success' : 'neutral'}>{p.actif ? 'Actif' : 'Inactif'}</Badge>
            </button>
          </Card>
        ))}
        {(data?.length ?? 0) === 0 && <p className="text-sm text-faint">Aucun prestataire.</p>}
      </div>

      <Card className="space-y-3">
        <CardTitle>Référencer un prestataire</CardTitle>
        {error && <Alert tone="error">{error}</Alert>}
        <form onSubmit={create} className="space-y-2">
          <Field label="Nom">
            <Input value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Service">
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                {Object.values(ServiceType).map((t) => (
                  <option key={t} value={t}>
                    {SERVICE_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Téléphone">
              <Input
                value={telephone}
                onChange={(e) => setTelephone(e.target.value)}
                placeholder="+2250700000000"
                required
              />
            </Field>
          </div>
          <Field label="E-mail (facultatif)">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1 text-[13px] font-medium text-ink">Communes couvertes</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.values(Commune).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCommune(c)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-fast ease-out',
                    communes.includes(c)
                      ? 'bg-ink text-surface'
                      : 'bg-sunken text-muted hover:text-ink',
                  )}
                >
                  {COMMUNE_LABEL[c]}
                </button>
              ))}
            </div>
          </div>
          <Button type="submit" variant="brand" loading={busy} disabled={communes.length === 0}>
            Ajouter
          </Button>
        </form>
      </Card>
    </div>
  );
}

function Content() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'demandes' | 'prestataires'>('demandes');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const isAdmin = user?.role === 'ADMIN';
  const { data: demandes, isLoading } = useAdminServiceRequests(
    isAdmin && tab === 'demandes',
    statusFilter || undefined,
  );
  const { data: providers } = useAdminServiceProviders(isAdmin);

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Administration" title="Services" />

      <div className="inline-flex gap-1 rounded-full bg-sunken p-1 text-sm">
        {(['demandes', 'prestataires'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full px-3.5 py-1.5 font-medium transition-colors duration-fast ease-out',
              tab === t ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
            )}
          >
            {t === 'demandes' ? 'Demandes' : 'Prestataires'}
          </button>
        ))}
      </div>

      {tab === 'prestataires' ? (
        <ProvidersTab />
      ) : (
        <>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="max-w-xs"
          >
            <option value="">Tous les statuts</option>
            {Object.values(ServiceRequestStatus).map((s) => (
              <option key={s} value={s}>
                {SERVICE_REQUEST_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>

          {isLoading && (
            <div className="grid place-items-center py-24">
              <Spinner />
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
            <div className="space-y-2">
              {demandes?.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelected(r.id)}
                  className={cn(
                    'w-full rounded-lg p-3 text-left ring-1 ring-inset transition-colors duration-fast ease-out',
                    selected === r.id
                      ? 'bg-brand-light ring-brand/20'
                      : 'bg-surface ring-ink/[0.06] hover:bg-sunken',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {SERVICE_TYPE_LABEL[r.type]} · {r.reference}
                      </p>
                      <p className="text-xs text-faint">
                        {COMMUNE_LABEL[r.commune]} · {formatDate(r.createdAt)}
                      </p>
                    </div>
                    <Badge tone={SERVICE_REQUEST_STATUS_TONE[r.status]}>
                      {SERVICE_REQUEST_STATUS_LABEL[r.status]}
                    </Badge>
                  </div>
                </button>
              ))}
              {!isLoading && (demandes?.length ?? 0) === 0 && (
                <p className="text-sm text-faint">Aucune demande.</p>
              )}
            </div>

            <div>
              {selected ? (
                <DemandePanel
                  id={selected}
                  providers={providers ?? []}
                  onChange={() => {
                    void qc.invalidateQueries({ queryKey: ['admin', 'services', 'demandes'] });
                  }}
                />
              ) : (
                <Card>
                  <p className="text-sm text-muted">Sélectionnez une demande.</p>
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminServicesPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
