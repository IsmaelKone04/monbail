'use client';

import {
  SERVICE_FOURCHETTE_RATIO,
  estimerService,
  type EstimationService,
  type ServiceDistance,
  type ServiceType,
} from '@monbail/domain';
import { Field, Input, Select } from '@/components/ui';
import { SERVICE_DISTANCE_LABEL } from '@/lib/labels';
import { formatXOF } from '@/lib/labels';

export interface ServiceForm {
  type: ServiceType;
  surfaceM2: string;
  nombrePieces: string;
  // Déménagement
  distance: ServiceDistance;
  etagesSansAscenseur: string;
  emballage: boolean;
  // Ménage
  menageApprofondi: boolean;
  vitres: boolean;
}

export function emptyServiceForm(type: ServiceType): ServiceForm {
  return {
    type,
    surfaceM2: '',
    nombrePieces: '',
    distance: 'MEME_COMMUNE',
    etagesSansAscenseur: '0',
    emballage: false,
    menageApprofondi: false,
    vitres: false,
  };
}

/** Traduit le formulaire en estimation déterministe, ou `null` si incomplet. */
export function estimationDepuisForm(form: ServiceForm): EstimationService | null {
  const surfaceM2 = Number(form.surfaceM2);
  const nombrePieces = Number(form.nombrePieces);
  if (!Number.isFinite(surfaceM2) || surfaceM2 < 6) return null;
  if (!Number.isFinite(nombrePieces) || nombrePieces < 0) return null;
  return estimerService({
    type: form.type,
    surfaceM2,
    nombrePieces,
    distance: form.type === 'DEMENAGEMENT' ? form.distance : undefined,
    etagesSansAscenseur:
      form.type === 'DEMENAGEMENT' ? Number(form.etagesSansAscenseur) || 0 : undefined,
    emballage: form.type === 'DEMENAGEMENT' ? form.emballage : undefined,
    menageApprofondi: form.type === 'MENAGE' ? form.menageApprofondi : undefined,
    vitres: form.type === 'MENAGE' ? form.vitres : undefined,
  });
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-muted">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30"
      />
      {children}
    </label>
  );
}

/** Champs décrivant le logement à estimer (hors localisation). */
export function ServiceCritereFields({
  form,
  set,
}: {
  form: ServiceForm;
  set: <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Surface (m²)">
          <Input
            type="number"
            inputMode="numeric"
            min={6}
            max={2000}
            value={form.surfaceM2}
            onChange={(e) => set('surfaceM2', e.target.value)}
            required
          />
        </Field>
        <Field label="Nombre de pièces" hint="Chambres + salon (0 pour un studio)">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={20}
            value={form.nombrePieces}
            onChange={(e) => set('nombrePieces', e.target.value)}
            required
          />
        </Field>
      </div>

      {form.type === 'DEMENAGEMENT' ? (
        <>
          <Field label="Distance">
            <Select
              value={form.distance}
              onChange={(e) => set('distance', e.target.value as ServiceDistance)}
            >
              {Object.entries(SERVICE_DISTANCE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Étages sans ascenseur"
            hint="Total départ + arrivée (0 si rez-de-chaussée ou ascenseur)"
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={8}
              value={form.etagesSansAscenseur}
              onChange={(e) => set('etagesSansAscenseur', e.target.value)}
            />
          </Field>
          <Check checked={form.emballage} onChange={(v) => set('emballage', v)}>
            Fourniture des cartons, emballage et déballage
          </Check>
        </>
      ) : (
        <>
          <Check
            checked={form.menageApprofondi}
            onChange={(v) => set('menageApprofondi', v)}
          >
            Nettoyage approfondi (après travaux ou longue vacance)
          </Check>
          <Check checked={form.vitres} onChange={(v) => set('vitres', v)}>
            Nettoyage des vitres et baies vitrées
          </Check>
        </>
      )}
    </div>
  );
}

/** Panneau d'estimation, mis à jour en direct depuis le formulaire. */
export function EstimationApercu({ estimation }: { estimation: EstimationService | null }) {
  if (!estimation) {
    return (
      <div className="rounded-sm border border-dashed border-ink/15 px-4 py-6 text-center text-sm text-faint">
        Renseignez la surface et le nombre de pièces pour voir une estimation.
      </div>
    );
  }
  return (
    <div className="rounded-lg bg-brand-light p-4 ring-1 ring-inset ring-brand/15">
      <p className="text-[13px] text-brand-dark/80">Estimation indicative</p>
      <p className="tabular text-2xl font-semibold tracking-tight text-brand-dark">
        {formatXOF(estimation.montantEstime)}
      </p>
      <p className="mt-1 text-xs text-brand-dark/70">
        Fourchette {formatXOF(estimation.fourchetteBasse)} – {formatXOF(estimation.fourchetteHaute)}{' '}
        (± {Math.round(SERVICE_FOURCHETTE_RATIO * 100)} %)
      </p>
      <ul className="mt-3 space-y-1 text-xs text-brand-dark/80">
        {estimation.hypotheses.map((h) => (
          <li key={h}>• {h}</li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-brand-dark/70">
        Le montant définitif est confirmé par le prestataire après un échange avec l’équipe
        monbail. Aucun paiement n’est demandé à ce stade.
      </p>
    </div>
  );
}
