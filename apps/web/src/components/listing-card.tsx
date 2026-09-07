import Image from 'next/image';
import Link from 'next/link';
import type { ListingSummary } from '@monbail/domain';
import { Badge } from '@/components/ui';
import {
  COMMUNE_LABEL,
  PROPERTY_TYPE_LABEL,
  VERIF_LABEL,
  montantAnnonce,
} from '@/lib/labels';

export function ListingCard({ listing }: { listing: ListingSummary }) {
  return (
    <Link
      href={`/annonces/${listing.id}`}
      className="group block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
    >
      <div className="relative aspect-[4/3] bg-slate-100">
        {listing.photoUrl ? (
          <Image
            src={listing.photoUrl}
            alt={listing.titre}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            Photos en cours de préparation
          </div>
        )}
        <span
          className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[11px] font-semibold text-white ${
            listing.transactionType === 'VENTE' ? 'bg-brand-dark/90' : 'bg-slate-700/85'
          }`}
        >
          {listing.transactionType === 'VENTE' ? 'À vendre' : 'À louer'}
        </span>
        {listing.zoneNonDesservie && (
          <span className="absolute left-2 top-2 rounded bg-amber-500/90 px-1.5 py-0.5 text-[11px] font-medium text-white">
            Zone non desservie
          </span>
        )}
        {listing.enAvant && (
          <span className="absolute bottom-2 left-2 rounded bg-brand px-1.5 py-0.5 text-[11px] font-semibold text-white">
            ★ En avant
          </span>
        )}
      </div>
      <div className="space-y-1 p-3">
        <p className="line-clamp-1 font-semibold text-slate-800 group-hover:text-brand">
          {listing.titre}
        </p>
        <p className="text-xs text-slate-500">
          {PROPERTY_TYPE_LABEL[listing.type]} · {COMMUNE_LABEL[listing.commune]} — {listing.quartier}
        </p>
        <p className="text-xs text-slate-500">
          {listing.surfaceM2} m²
          {listing.nombrePieces ? ` · ${listing.nombrePieces} pièce(s)` : ''}
          {listing.meuble ? ' · meublé' : ''}
        </p>
        <div className="flex items-center justify-between pt-1">
          <span className="font-bold text-brand-dark">{montantAnnonce(listing)}</span>
          <Badge tone={listing.verificationLevel === 'NON_VERIFIE' ? 'neutral' : 'success'}>
            {VERIF_LABEL[listing.verificationLevel]}
          </Badge>
        </div>
      </div>
    </Link>
  );
}
