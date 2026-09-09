'use client';

import { useEffect, useState } from 'react';
import {
  BASE_SUGGESTION_LABEL,
  CONFIANCE_SUGGESTION_LABEL,
  VERDICT_PRIX_LABEL,
  positionnerPrix,
  type Commune,
  type PropertyType,
  type TransactionType,
} from '@monbail/domain';
import { useSuggestionPrix } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

/** Retarde la propagation d'une valeur (anti-rafale de requêtes à la frappe). */
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

interface Props {
  transactionType: TransactionType;
  type: PropertyType | string;
  commune: Commune | string;
  quartier?: string;
  surfaceM2: number;
  /** Montant actuellement saisi par le bailleur (0 si vide). */
  montantSaisi: number;
  /** Renseigne le champ prix avec le montant suggéré. */
  onUse: (montant: number) => void;
}

const VERDICT_TONE: Record<string, string> = {
  SOUS_MARCHE: 'text-muted',
  COHERENT: 'text-brand-dark',
  AU_DESSUS: 'text-premium',
  TRES_AU_DESSUS: 'text-critical',
};

/**
 * Panneau « prix du marché » affiché au dépôt / à la modification d'une annonce.
 * Interroge le baromètre dès que commune + type + surface sont renseignés et
 * propose un montant conseillé, une fourchette et un positionnement du prix saisi.
 */
export function PrixSuggere({
  transactionType,
  type,
  commune,
  quartier,
  surfaceM2,
  montantSaisi,
  onUse,
}: Props): React.ReactElement | null {
  const dSurface = useDebounced(surfaceM2, 500);
  const dQuartier = useDebounced(quartier ?? '', 500);
  const enabled = dSurface > 0 && Boolean(type) && Boolean(commune);
  const { data, isLoading } = useSuggestionPrix(
    {
      transactionType,
      type: type as PropertyType,
      commune: commune as Commune,
      quartier: dQuartier.length >= 2 ? dQuartier : undefined,
      surfaceM2: dSurface,
    },
    enabled,
  );

  if (!enabled) {
    return (
      <div className="rounded-sm border border-dashed border-ink/[0.12] p-3 text-xs text-faint">
        Renseignez le type de bien, la commune et la surface pour obtenir une estimation de{' '}
        {transactionType === 'VENTE' ? 'prix' : 'loyer'} d’après le baromètre.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-sm bg-sunken p-3 text-xs text-faint">Estimation en cours…</div>
    );
  }

  if (!data || !data.disponible || !data.suggestion) {
    return (
      <div className="rounded-sm bg-sunken p-3 text-xs text-muted">
        {data?.motif ??
          'Pas encore assez d’annonces comparables pour estimer ce bien. Le baromètre se remplit à mesure des publications.'}
      </div>
    );
  }

  const s = data.suggestion;
  const position = montantSaisi > 0 ? positionnerPrix(montantSaisi, s) : null;

  return (
    <div className="space-y-2 rounded-sm bg-brand-light p-3 text-sm ring-1 ring-inset ring-brand/15">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium text-ink">
          {transactionType === 'VENTE' ? 'Prix conseillé' : 'Loyer conseillé'} :{' '}
          <span className="tabular font-semibold text-brand-dark">
            {formatXOF(s.montantSuggere)}
            {transactionType === 'LOCATION' && '/mois'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => onUse(s.montantSuggere)}
          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-brand-dark ring-1 ring-inset ring-brand/30 transition-colors duration-fast ease-out hover:bg-brand hover:text-white"
        >
          Utiliser ce montant
        </button>
      </div>
      <p className="text-xs text-muted">
        Fourchette raisonnable : {formatXOF(s.fourchetteBasse)} – {formatXOF(s.fourchetteHaute)} ·{' '}
        {formatXOF(Math.round(s.prixM2Median))}/m².
      </p>
      <p className="text-xs text-faint">
        {CONFIANCE_SUGGESTION_LABEL[s.confiance]} — {s.echantillon} {BASE_SUGGESTION_LABEL[s.base]}.
      </p>
      {position && (
        <p className={`text-xs font-medium ${VERDICT_TONE[position.verdict] ?? 'text-muted'}`}>
          Votre {transactionType === 'VENTE' ? 'prix' : 'loyer'} est {VERDICT_PRIX_LABEL[position.verdict]}
          {position.ecartPct !== 0 &&
            ` (${position.ecartPct > 0 ? '+' : ''}${position.ecartPct} % vs estimation)`}
          {(position.verdict === 'AU_DESSUS' || position.verdict === 'TRES_AU_DESSUS') &&
            ' — les visites peuvent être plus rares.'}
        </p>
      )}
    </div>
  );
}
