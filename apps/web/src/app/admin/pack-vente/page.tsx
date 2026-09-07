'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SalePackTaskStatus, type SalePackView } from '@monbail/domain';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Select } from '@/components/ui';
import { useAdminPacks } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { SALE_PACK_STATUS_LABEL, SALE_PACK_TASK_LABEL, formatDate, formatXOF } from '@/lib/labels';

function PackRow({ pack, onChange }: { pack: SalePackView; onChange: () => void }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const [verif, setVerif] = useState(pack.verifFonciereStatus);
  const [photos, setPhotos] = useState(pack.photosProStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await authFetch<SalePackView>(`/admin/pack-vente/${pack.id}/taches`, {
        method: 'POST',
        body: JSON.stringify({ verifFonciereStatus: verif, photosProStatus: photos }),
      });
      await qc.invalidateQueries({ queryKey: ['admin', 'pack-vente'] });
      onChange();
    } catch {
      setError('Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{pack.listingTitre}</p>
          <p className="text-xs text-slate-500">
            {formatXOF(pack.montant)} · souscrit le {formatDate(pack.createdAt)}
          </p>
        </div>
        <Badge tone={pack.status === 'TERMINE' ? 'success' : 'brand'}>
          {SALE_PACK_STATUS_LABEL[pack.status]}
        </Badge>
      </div>

      {pack.status === 'ACTIF' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Vérification foncière">
              <Select value={verif} onChange={(e) => setVerif(e.target.value as SalePackView['verifFonciereStatus'])}>
                {Object.values(SalePackTaskStatus).map((s) => (
                  <option key={s} value={s}>
                    {SALE_PACK_TASK_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Photos pro">
              <Select value={photos} onChange={(e) => setPhotos(e.target.value as SalePackView['photosProStatus'])}>
                {Object.values(SalePackTaskStatus).map((s) => (
                  <option key={s} value={s}>
                    {SALE_PACK_TASK_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <Button variant="secondary" onClick={apply} loading={busy}>
            Appliquer
          </Button>
        </>
      )}
    </Card>
  );
}

function Content() {
  const { user } = useSession();
  const qc = useQueryClient();
  const { data, isLoading } = useAdminPacks(user?.role === 'ADMIN');

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-6">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
        Packs vente sécurisée
      </h2>

      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">Aucune commande.</p>
        </Card>
      )}

      <div className="space-y-2">
        {data?.map((p) => (
          <PackRow
            key={p.id}
            pack={p}
            onChange={() => qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })}
          />
        ))}
      </div>
    </main>
  );
}

export default function AdminPackVentePage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
