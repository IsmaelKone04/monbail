import Image from 'next/image';
import Link from 'next/link';
import type { ListingSummary, TransactionType } from '@monbail/domain';
import { Badge } from '@/components/ui';
import {
  COMMUNE_LABEL,
  PROPERTY_TYPE_LABEL,
  VERIF_LABEL,
  montantAnnonce,
} from '@/lib/labels';

/** Badge de carte — un libellé explicite par nature, pas un simple « pas-vente ». */
const BADGE_TRANSACTION: Record<TransactionType, { label: string; tone: string }> = {
  LOCATION: { label: 'À louer', tone: 'bg-ink/60' },
  VENTE: { label: 'À vendre', tone: 'bg-ink/75' },
  COURTE_DUREE: { label: 'Courte durée', tone: 'bg-ink/60' },
  LOCATION_VENTE: { label: 'Location-vente', tone: 'bg-ink/75' },
};

export function ListingCard({ listing }: { listing: ListingSummary }) {
  const badge = BADGE_TRANSACTION[listing.transactionType];
  return (
    <Link
      href={`/annonces/${listing.id}`}
      className="group block overflow-hidden rounded-lg bg-surface shadow-sm ring-1 ring-inset ring-ink/[0.06] transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-sunken">
        {listing.photoUrl ? (
          <Image
            src={listing.photoUrl}
            alt={listing.titre}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px"
            className="object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-faint">
            Photos en cours de préparation
          </div>
        )}
        <span
          className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium tracking-tight text-white backdrop-blur-sm ${badge.tone}`}
        >
          {badge.label}
        </span>
        {listing.zoneNonDesservie && (
          <span className="absolute left-2 top-2 rounded-full bg-premium/90 px-2 py-0.5 text-[11px] font-medium text-white">
            Zone non desservie
          </span>
        )}
        {listing.enAvant && (
          <span className="absolute bottom-2 left-2 rounded-full bg-premium px-2 py-0.5 text-[11px] font-medium text-white">
            ★ En avant
          </span>
        )}
        {listing.aVideo && (
          <span className="absolute bottom-2 right-2 rounded-full bg-ink/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
            ▶ Vidéo
          </span>
        )}
      </div>
      <div className="space-y-1 p-4">
        <p className="line-clamp-1 text-sm font-medium tracking-tight text-ink">{listing.titre}</p>
        <p className="text-xs text-muted">
          {PROPERTY_TYPE_LABEL[listing.type]} · {COMMUNE_LABEL[listing.commune]} — {listing.quartier}
        </p>
        <p className="text-xs text-faint">
          {listing.surfaceM2} m²
          {listing.nombrePieces ? ` · ${listing.nombrePieces} pièce(s)` : ''}
          {listing.meuble ? ' · meublé' : ''}
        </p>
        <div className="flex items-center justify-between pt-1.5">
          <span className="tabular text-[15px] font-semibold tracking-tight text-ink-strong">
            {montantAnnonce(listing)}
          </span>
          <Badge tone={listing.verificationLevel === 'NON_VERIFIE' ? 'neutral' : 'success'}>
            {VERIF_LABEL[listing.verificationLevel]}
          </Badge>
        </div>
      </div>
    </Link>
  );
}
