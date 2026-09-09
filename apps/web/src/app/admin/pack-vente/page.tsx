'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SalePackTaskStatus, type SalePackView } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  Spinner,
} from '@/components/ui';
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
          <p className="font-semibold text-ink">{pack.listingTitre}</p>
          <p className="tabular text-xs text-faint">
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
              <Select
                value={verif}
                onChange={(e) => setVerif(e.target.value as SalePackView['verifFonciereStatus'])}
              >
                {Object.values(SalePackTaskStatus).map((s) => (
                  <option key={s} value={s}>
                    {SALE_PACK_TASK_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Photos pro">
              <Select
                value={photos}
                onChange={(e) => setPhotos(e.target.value as SalePackView['photosProStatus'])}
              >
                {Object.values(SalePackTaskStatus).map((s) => (
                  <option key={s} value={s}>
                    {SALE_PACK_TASK_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <Button variant="secondary" size="sm" onClick={apply} loading={busy}>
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
    <div className="space-y-4">
      <PageHeader eyebrow="Administration" title="Packs vente sécurisée" />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState title="Aucune commande">
          Les packs vente sécurisée souscrits par les vendeurs apparaîtront ici.
        </EmptyState>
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
    </div>
  );
}

export default function AdminPackVentePage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
