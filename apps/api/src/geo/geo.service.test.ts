import { UnprocessableEntityException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeoService } from './geo.service.js';

const ctx = { ip: '203.0.113.7', userAgent: 'test' };

function setup(overrides: Record<string, unknown> = {}) {
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const config = {
    get: (k: string) => (k in overrides ? overrides[k] : k === 'GEO_LINK_RESOLUTION_ENABLED'),
  };
  const service = new GeoService(config as never, audit as never);
  return { service, audit };
}

/** File de réponses `fetch` : chaque appel consomme la suivante. */
function queueFetch(responses: Array<{ status: number; location?: string }>) {
  const queue = [...responses];
  const spy = vi.fn(async () => {
    const next = queue.shift();
    if (!next) throw new Error('fetch appelé plus que prévu');
    return {
      status: next.status,
      headers: { get: (name: string) => (name.toLowerCase() === 'location' ? (next.location ?? null) : null) },
    };
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GeoService.resoudre — lecture directe', () => {
  it('lit les coordonnées d’une URL Google Maps complète', async () => {
    const { service } = setup();
    const res = await service.resoudre(
      { url: 'https://www.google.com/maps/place/X/@5.3242,-4.0197,17z/data=!3d5.3242!4d-4.0197' },
      ctx,
    );
    expect(res.geo).toEqual({ lat: 5.3242, lng: -4.0197 });
    expect(res.source).toBe('COORDONNEES');
    expect(res.dansLePays).toBe(true);
  });

  it('accepte des coordonnées brutes et signale une position hors du pays', async () => {
    const { service } = setup();
    const res = await service.resoudre({ url: '48.8566, 2.3522' }, ctx);
    expect(res.geo).toEqual({ lat: 48.8566, lng: 2.3522 });
    expect(res.dansLePays).toBe(false);
  });

  it('rejette une saisie non exploitable', async () => {
    const { service } = setup();
    await expect(service.resoudre({ url: 'coucou' }, ctx)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });
});

describe('GeoService.resoudre — lien raccourci', () => {
  it('suit la redirection et extrait la position de l’URL finale', async () => {
    const { service } = setup();
    const spy = queueFetch([
      { status: 302, location: 'https://www.google.com/maps/place/X/@5.36,-3.98,17z/data=!3d5.36!4d-3.98' },
      { status: 200 },
    ]);
    const res = await service.resoudre({ url: 'https://maps.app.goo.gl/xY7z9' }, ctx);
    expect(res.geo).toEqual({ lat: 5.36, lng: -3.98 });
    expect(res.source).toBe('LIEN_COURT');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('interrompt la résolution si la redirection quitte les hôtes Google (SSRF)', async () => {
    const { service, audit } = setup();
    queueFetch([{ status: 302, location: 'http://169.254.169.254/latest/meta-data/' }]);
    await expect(
      service.resoudre({ url: 'https://maps.app.goo.gl/evil' }, ctx),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GEO_LINK_HOST_REFUSE' }),
    );
  });

  it('ne suit aucune redirection quand la résolution est désactivée', async () => {
    const { service } = setup({ GEO_LINK_RESOLUTION_ENABLED: false });
    const spy = queueFetch([{ status: 200 }]);
    await expect(
      service.resoudre({ url: 'https://maps.app.goo.gl/xY7z9' }, ctx),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(spy).not.toHaveBeenCalled();
  });

  it('abandonne après trop de redirections', async () => {
    const { service } = setup();
    queueFetch(
      Array.from({ length: 6 }, () => ({
        status: 302,
        location: 'https://www.google.com/maps',
      })),
    );
    await expect(
      service.resoudre({ url: 'https://maps.app.goo.gl/loop' }, ctx),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
