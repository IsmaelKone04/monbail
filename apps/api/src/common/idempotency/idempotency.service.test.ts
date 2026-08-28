import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IdempotencyService, type RedisLike } from './idempotency.service.js';

/** Faux Redis en mémoire couvrant `set`/`get`/`del` avec EX et NX. */
class FakeRedis implements RedisLike {
  private store = new Map<string, string>();

  async set(key: string, value: string, ...args: (string | number)[]): Promise<string | null> {
    const nx = args.includes('NX');
    if (nx && this.store.has(key)) return null;
    this.store.set(key, value);
    return 'OK';
  }

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async del(...keys: string[]): Promise<number> {
    let n = 0;
    for (const k of keys) if (this.store.delete(k)) n += 1;
    return n;
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}

describe('IdempotencyService', () => {
  let redis: FakeRedis;
  let service: IdempotencyService;

  beforeEach(() => {
    redis = new FakeRedis();
    service = new IdempotencyService(redis);
  });

  it('exécute l’opération une seule fois et mémorise le résultat', async () => {
    const op = vi.fn().mockResolvedValue({ paymentId: 'pay_1' });

    const first = await service.run('key-a', 60, op);
    expect(first).toEqual({ replayed: false, result: { paymentId: 'pay_1' } });

    const second = await service.run('key-a', 60, op);
    expect(second).toEqual({ replayed: true, result: { paymentId: 'pay_1' } });

    expect(op).toHaveBeenCalledTimes(1);
  });

  it('libère le verrou et laisse rejouer après un échec', async () => {
    const failing = vi.fn().mockRejectedValueOnce(new Error('PSP indisponible'));
    await expect(service.run('key-b', 60, failing)).rejects.toThrow('PSP indisponible');
    expect(redis.has('idem:key-b:lock')).toBe(false);

    const ok = vi.fn().mockResolvedValue('ok');
    const retry = await service.run('key-b', 60, ok);
    expect(retry.result).toBe('ok');
    expect(retry.replayed).toBe(false);
  });

  it('renvoie 409 si une exécution concurrente tient le verrou', async () => {
    // Verrou posé « par une autre requête », sans résultat stocké.
    await redis.set('idem:key-c:lock', 'autre-token', 'EX', 30, 'NX');

    await expect(service.run('key-c', 60, vi.fn())).rejects.toBeInstanceOf(ConflictException);
  });

  it('peek renvoie le résultat mémorisé', async () => {
    await service.run('key-d', 60, async () => 42);
    expect(await service.peek<number>('key-d')).toBe(42);
    expect(await service.peek('inconnue')).toBeUndefined();
  });
});
