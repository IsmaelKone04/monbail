'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { useTarifs } from '@/lib/queries';
import { useSession } from '@/lib/session';

const CHAMPS: Array<{ key: string; label: string; step?: string }> = [
  { key: 'escrowCommissionRate', label: 'Commission séquestre location (fraction)', step: '0.001' },
  { key: 'escrowServiceFee', label: 'Frais de service location (FCFA)' },
  { key: 'saleCommissionRate', label: 'Commission séquestre vente (fraction)', step: '0.001' },
  { key: 'saleServiceFee', label: 'Frais de service vente (FCFA)' },
  { key: 'boostRemontee7jPrice', label: 'Boost — Remontée 7 j (FCFA)' },
  { key: 'boostMiseEnAvant14jPrice', label: 'Boost — Mise en avant 14 j (FCFA)' },
  { key: 'boostUrgent30jPrice', label: 'Boost — Urgent 30 j (FCFA)' },
  { key: 'salePackPrice', label: 'Pack vente sécurisée (FCFA)' },
  { key: 'tvaRate', label: 'Taux de TVA (fraction)', step: '0.01' },
];

function Content() {
  const { authFetch, user } = useSession();
  const qc = useQueryClient();
  const { data } = useTarifs();
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm({
      escrowCommissionRate: String(data.escrowCommissionRate),
      escrowServiceFee: String(data.escrowServiceFee),
      saleCommissionRate: String(data.saleCommissionRate),
      saleServiceFee: String(data.saleServiceFee),
      boostRemontee7jPrice: String(data.boost.REMONTEE_7J?.montant ?? 0),
      boostMiseEnAvant14jPrice: String(data.boost.MISE_EN_AVANT_14J?.montant ?? 0),
      boostUrgent30jPrice: String(data.boost.URGENT_30J?.montant ?? 0),
      salePackPrice: String(data.salePackPrice),
      tvaRate: String(data.tvaRate),
    });
  }, [data]);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const payload: Record<string, number> = {};
      for (const { key } of CHAMPS) {
        if (form[key] !== undefined && form[key] !== '') payload[key] = Number(form[key]);
      }
      await authFetch('/admin/tarifs', { method: 'PATCH', body: JSON.stringify(payload) });
      setMsg('Barème mis à jour.');
      void qc.invalidateQueries({ queryKey: ['tarifs'] });
    } catch {
      setError('Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-6">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      <Card>
        <h2 className="mb-1 text-sm font-semibold text-slate-700">Barème de la plateforme</h2>
        <p className="mb-3 text-xs text-slate-500">
          Modifiable sans redéploiement. Les fractions sont des taux (0,05 = 5 %).
        </p>
        <form onSubmit={submit} className="space-y-3">
          {CHAMPS.map((c) => (
            <Field key={c.key} label={c.label}>
              <Input
                type="number"
                step={c.step ?? '1'}
                min="0"
                value={form[c.key] ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, [c.key]: e.target.value }))}
              />
            </Field>
          ))}
          {error && <Alert tone="error">{error}</Alert>}
          {msg && <Alert tone="success">{msg}</Alert>}
          <Button type="submit" loading={busy} disabled={user?.role !== 'ADMIN'}>
            Enregistrer
          </Button>
        </form>
      </Card>
    </main>
  );
}

export default function AdminTarifsPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
