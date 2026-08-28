'use client';

import Link from 'next/link';
import { Alert, Badge, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyScore } from '@/lib/queries';
import { SCORE_BADGE_LABEL } from '@/lib/labels';

function Jauge({ score }: { score: number }) {
  const tone = score >= 80 ? 'bg-emerald-500' : score >= 65 ? 'bg-brand' : score >= 35 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-bold">{score}</span>
        <span className="text-sm text-slate-400">/ 100</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${tone}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

function Content() {
  const { data, isLoading, error } = useMyScore();

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Mon monbail Score</h1>
        <p className="mt-1 text-sm text-slate-500">
          Une réputation portable, calculée de façon transparente. Elle informe les autres usagers ;
          elle ne bloque jamais l’accès à la plateforme.
        </p>
      </div>

      {error && <Alert tone="error">Score indisponible.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <>
          <Card className="space-y-3">
            <Jauge score={data.score} />
            {data.badges.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {data.badges.map((b) => (
                  <Badge key={b} tone={b === 'A_SURVEILLER' ? 'danger' : 'success'}>
                    {SCORE_BADGE_LABEL[b] ?? b}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-slate-400">
              Base neutre : {data.base}.{' '}
              {data.calculeLe && `Dernier calcul : ${new Date(data.calculeLe).toLocaleString('fr-FR')}.`}
            </p>
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Ce qui compose votre score</h2>
            {data.lignes.length === 0 ? (
              <p className="text-sm text-slate-500">
                Rien encore. Vérifiez votre identité et menez une première transaction à terme.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.lignes.map((l) => (
                  <li key={l.reason} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-slate-700">
                      {l.libelle}
                      {l.occurrences > 1 && (
                        <span className="text-slate-400"> ×{l.occurrences}</span>
                      )}
                    </span>
                    <span
                      className={
                        l.contribution >= 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'
                      }
                    >
                      {l.contribution >= 0 ? '+' : ''}
                      {l.contribution}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-xs text-slate-400">
            Comment améliorer votre score ?{' '}
            <Link href="/aide/verifier-mon-identite-kyc" className="text-brand hover:underline">
              Vérifiez votre identité
            </Link>
            , répondez vite dans la messagerie, menez vos transactions à terme, évitez les litiges.
          </p>
        </>
      )}
    </main>
  );
}

export default function ScorePage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
