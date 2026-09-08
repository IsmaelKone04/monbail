import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import {
  estEnCoteDivoire,
  isShortMapLink,
  parseGeoFromText,
  type GeoPoint,
  type GeoResolveInput,
  type GeoResolveResult,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { AuditService } from '../common/audit/audit.service.js';
import type { ClientInfo } from '../common/decorators/client-info.decorator.js';

/**
 * Hôtes autorisés lorsqu'on suit la redirection d'un lien Google Maps raccourci.
 * Garde SSRF : seul Google (et ses raccourcisseurs) est joignable ; toute
 * redirection vers un autre hôte interrompt la résolution.
 */
function hostAutorise(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'maps.app.goo.gl' || h === 'goo.gl' || h === 'g.co') return true;
  // google.com, www.google.com, maps.google.com, google.ci, google.co.uk…
  // `google` doit précéder un TLD (`.com`, `.ci`) ou un TLD composé (`.co.uk`),
  // et tout ce qui est avant est un sous-domaine.
  const labels = h.split('.');
  const i = labels.indexOf('google');
  if (i < 0) return false;
  const suffixe = labels.slice(i + 1);
  return (
    (suffixe.length === 1 || suffixe.length === 2) &&
    suffixe.every((label) => /^[a-z]{2,3}$/.test(label))
  );
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly maxRedirects = 5;
  private readonly timeoutMs = 5_000;

  constructor(
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Convertit une saisie de localisation (lien Google Maps ou coordonnées
   * collées) en `{lat,lng}`. Les liens raccourcis `maps.app.goo.gl` sont suivis
   * côté serveur — le navigateur ne peut pas lire la cible d'une redirection
   * cross-origin.
   */
  async resoudre(input: GeoResolveInput, ctx: ClientInfo): Promise<GeoResolveResult> {
    const direct = parseGeoFromText(input.url);
    if (direct) return this.resultat(direct, 'COORDONNEES');

    if (isShortMapLink(input.url) && this.config.get('GEO_LINK_RESOLUTION_ENABLED')) {
      const finale = await this.suivreRedirections(input.url, ctx);
      const geo = finale ? parseGeoFromText(finale) : null;
      if (geo) return this.resultat(geo, 'LIEN_COURT');
    }

    throw new UnprocessableEntityException(
      'Lien non reconnu. Collez un lien Google Maps (bouton « Partager » → « Copier le lien ») ' +
        'ou placez le repère directement sur la carte.',
    );
  }

  private resultat(geo: GeoPoint, source: 'COORDONNEES' | 'LIEN_COURT'): GeoResolveResult {
    return { geo, source, dansLePays: estEnCoteDivoire(geo) };
  }

  /** Suit jusqu'à `maxRedirects` redirections HTTP et renvoie l'URL finale. */
  private async suivreRedirections(url: string, ctx: ClientInfo): Promise<string | null> {
    let courant = url;

    for (let saut = 0; saut < this.maxRedirects; saut += 1) {
      let cible: URL;
      try {
        cible = new URL(courant);
      } catch {
        return null;
      }

      if (cible.protocol !== 'https:' || !hostAutorise(cible.hostname)) {
        this.logger.warn(`Résolution de lien refusée — hôte non autorisé : ${cible.hostname}`);
        await this.audit
          .record({
            actorId: null,
            action: 'GEO_LINK_HOST_REFUSE',
            entityType: 'GeoResolve',
            ip: ctx.ip,
            userAgent: ctx.userAgent,
            metadata: { host: cible.hostname },
          })
          .catch(() => undefined);
        return null;
      }

      let res: { status: number; headers: { get(name: string): string | null } };
      try {
        res = await fetch(courant, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: { 'user-agent': 'monbail/1.0 (+https://monbail.ci)' },
        });
      } catch (e) {
        this.logger.warn(`Résolution de lien échouée : ${(e as Error).message}`);
        return null;
      }

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) return null;
        try {
          courant = new URL(location, courant).toString();
        } catch {
          return null;
        }
        continue;
      }

      // Réponse finale : l'URL courante porte généralement `/@lat,lng` ou `!3d!4d`.
      return courant;
    }

    return null;
  }
}
