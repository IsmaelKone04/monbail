/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test : formes Prisma simplifiées */
import { describe, expect, it, vi } from 'vitest';
import { PasswordResetService } from './password-reset.service.js';

type Row = Record<string, any>;
const CTX = { ip: '10.0.0.1', userAgent: 'test' };

function setup(opts: { user?: Row | null } = {}) {
  const user: Row | null =
    opts.user === undefined
      ? {
          id: 'u1',
          phone: '+2250700000000',
          email: 'awa@example.ci',
          passwordHash: 'argon:ancien1',
          isSuspended: false,
        }
      : opts.user;

  const tokensRows: Row[] = [];
  let seq = 0;

  const prisma = {
    user: {
      findUnique: vi.fn(async ({ where }: any) =>
        user && where.phone === user.phone ? { ...user } : null,
      ),
      update: vi.fn(async ({ data }: any) => {
        if (user) Object.assign(user, data);
        return { ...user };
      }),
    },
    passwordResetToken: {
      create: vi.fn(async ({ data }: any) => {
        const row: Row = {
          id: `prt${++seq}`,
          attempts: 0,
          consumedAt: null,
          otpVerifiedAt: null,
          otpHash: null,
          resetTokenHash: null,
          requestIpHash: null,
          createdAt: new Date(Date.now() + seq),
          ...data,
        };
        tokensRows.push(row);
        return { ...row };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of tokensRows) {
          if (where.userId && r.userId !== where.userId) continue;
          if ('consumedAt' in where && r.consumedAt != null) continue;
          Object.assign(r, data);
          count += 1;
        }
        return { count };
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const matches = tokensRows
          .filter((r) => {
            if (where.userId && r.userId !== where.userId) return false;
            if (where.channel && r.channel !== where.channel) return false;
            if ('consumedAt' in where && r.consumedAt != null) return false;
            if ('otpVerifiedAt' in where && r.otpVerifiedAt != null) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return matches[0] ? { ...matches[0] } : null;
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const row = tokensRows.find((r) => r.resetTokenHash === where.resetTokenHash);
        if (!row) return null;
        return { ...row, ...(include?.user ? { user: { ...user } } : {}) };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = tokensRows.find((r) => r.id === where.id);
        if (!row) throw new Error('row introuvable');
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in (v as Row)) {
            row[k] = (row[k] ?? 0) + (v as Row).increment;
          } else {
            row[k] = v;
          }
        }
        return { ...row };
      }),
    },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };

  const hashing = {
    hashToken: (t: string) => `h:${t}`,
    generateOpaqueToken: () => {
      const token = `opaque-${++seq}`;
      return { token, hash: `h:${token}` };
    },
    safeEqualHex: (a: string, b: string) => a === b,
    hashPassword: async (p: string) => `argon:${p}`,
    verifyPassword: async (hash: string, p: string) => hash === `argon:${p}`,
    pseudonymise: (v: string | null | undefined) => (v ? `ps:${v}` : null),
  };

  const redisStore = new Map<string, number>();
  const redis = {
    incr: vi.fn(async (k: string) => {
      const n = (redisStore.get(k) ?? 0) + 1;
      redisStore.set(k, n);
      return n;
    }),
    expire: vi.fn(async () => 1),
  };

  const sms = { name: 'console', send: vi.fn(async () => undefined) };
  const mail = { name: 'console', send: vi.fn(async () => undefined) };
  const tokens = { revokeAllForUser: vi.fn(async () => undefined) };
  const audit = { record: vi.fn(async () => undefined) };
  const notifications = { push: vi.fn(async () => undefined) };
  const config = {
    get: vi.fn((k: string) => {
      const map: Record<string, unknown> = {
        PASSWORD_RESET_OTP_TTL_S: 600,
        PASSWORD_RESET_LINK_TTL_S: 1800,
        PASSWORD_RESET_MAX_ATTEMPTS: 5,
        PASSWORD_RESET_REQUESTS_PER_HOUR: 3,
        WEB_APP_URL: 'https://monbail.ci',
      };
      return map[k];
    }),
  };

  const service = new PasswordResetService(
    prisma as never,
    hashing as never,
    tokens as never,
    audit as never,
    notifications as never,
    config as never,
    redis as never,
    sms as never,
    mail as never,
  );

  return { service, prisma, sms, mail, tokens, notifications, audit, tokensRows, user };
}

function otpFrom(sms: { send: { mock: { calls: any[][] } } }): string {
  const body = String(sms.send.mock.calls.at(-1)?.[0]?.body ?? '');
  return body.match(/\b(\d{6})\b/)?.[1] ?? '';
}

describe('PasswordResetService — canal SMS', () => {
  it('envoie un OTP, le vérifie et pose le nouveau mot de passe', async () => {
    const { service, sms, tokens, notifications, user } = setup();

    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    expect(sms.send).toHaveBeenCalledOnce();
    const code = otpFrom(sms);
    expect(code).toMatch(/^\d{6}$/);

    const { resetToken } = await service.verifierOtp(
      { identifiant: '+2250700000000', code },
      CTX,
    );
    expect(resetToken).toMatch(/^opaque-/);

    await service.reinitialiser({ resetToken, password: 'nouveau-mdp1' }, CTX);
    expect(user?.passwordHash).toBe('argon:nouveau-mdp1');
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('u1');
    expect(notifications.push).toHaveBeenCalledWith('u1', 'MOT_DE_PASSE_REINITIALISE', {}, 'IN_APP');
  });

  it('rejette un OTP faux et incrémente le compteur d’essais', async () => {
    const { service, sms, tokensRows } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    void sms;

    await expect(
      service.verifierOtp({ identifiant: '+2250700000000', code: '000000' }, CTX),
    ).rejects.toThrow(/incorrect ou expiré/);
    expect(tokensRows[0]?.attempts).toBe(1);
  });

  it('brûle le jeton après trop d’essais', async () => {
    const { service, tokensRows } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    tokensRows[0]!.attempts = 5;
    await expect(
      service.verifierOtp({ identifiant: '+2250700000000', code: '123456' }, CTX),
    ).rejects.toThrow(/Trop d’essais/);
    expect(tokensRows[0]?.consumedAt).not.toBeNull();
  });

  it('refuse de réinitialiser avec un jeton SMS dont l’OTP n’a pas été vérifié', async () => {
    const { service, tokensRows } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    // on force un resetTokenHash sans passer par verifierOtp
    tokensRows[0]!.resetTokenHash = 'h:triche';
    await expect(
      service.reinitialiser({ resetToken: 'triche', password: 'peu-importe1' }, CTX),
    ).rejects.toThrow(/invalide ou expiré/);
  });

  it('refuse un nouveau mot de passe identique à l’ancien', async () => {
    const { service, sms } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    const { resetToken } = await service.verifierOtp(
      { identifiant: '+2250700000000', code: otpFrom(sms) },
      CTX,
    );
    await expect(
      service.reinitialiser({ resetToken, password: 'ancien1' }, CTX),
    ).rejects.toThrow(/différent de l’ancien/);
  });
});

describe('PasswordResetService — anti-énumération & abus', () => {
  it('ne lève rien et n’envoie rien quand le compte est inconnu', async () => {
    const { service, sms, mail, prisma } = setup({ user: null });
    await expect(
      service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX),
    ).resolves.toBeUndefined();
    expect(sms.send).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
  });

  it('cesse d’envoyer au-delà du quota horaire par numéro', async () => {
    const { service, sms } = setup();
    for (let i = 0; i < 3; i += 1) {
      await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    }
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    expect(sms.send).toHaveBeenCalledTimes(3);
  });

  it('invalide les jetons actifs précédents à chaque nouvelle demande', async () => {
    const { service, prisma } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    await service.demander({ identifiant: '+2250700000000', canal: 'SMS' }, CTX);
    expect(prisma.passwordResetToken.updateMany).toHaveBeenCalled();
  });
});

describe('PasswordResetService — canal e-mail', () => {
  it('envoie un lien contenant un jeton opaque, utilisable directement', async () => {
    const { service, mail, tokens } = setup();
    await service.demander({ identifiant: '+2250700000000', canal: 'EMAIL' }, CTX);
    expect(mail.send).toHaveBeenCalledOnce();
    const body = String(mail.send.mock.calls[0]?.[0]?.text ?? '');
    const token = body.match(/token=([^\s&]+)/)?.[1];
    expect(token).toBeTruthy();

    await service.reinitialiser({ resetToken: decodeURIComponent(token!), password: 'via-mail-01' }, CTX);
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('u1');
  });

  it('ne fait rien si le canal e-mail est choisi mais qu’aucune adresse n’est connue', async () => {
    const { service, mail } = setup({
      user: {
        id: 'u1',
        phone: '+2250700000000',
        email: null,
        passwordHash: 'argon:x1',
        isSuspended: false,
      },
    });
    await service.demander({ identifiant: '+2250700000000', canal: 'EMAIL' }, CTX);
    expect(mail.send).not.toHaveBeenCalled();
  });
});
