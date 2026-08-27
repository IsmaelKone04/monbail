import Link from 'next/link';
import { budgetRange } from '@monbail/domain';

const exemples = [
  { commune: 'Cocody', type: 'Studio meublé', loyer: 120_000 },
  { commune: 'Yopougon', type: '2 pièces', loyer: 75_000 },
  { commune: 'Marcory', type: '3 pièces', loyer: 180_000 },
];

export default function HomePage() {
  const fourchette = budgetRange(100_000);

  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <span className="inline-block rounded-full bg-brand-light px-3 py-1 text-sm font-medium text-brand-dark">
        MVP en construction
      </span>
      <h1 className="mt-4 text-3xl font-bold sm:text-4xl">
        Louer et acheter en direct à Abidjan,{' '}
        <span className="text-brand">sans intermédiaire abusif</span>.
      </h1>
      <p className="mt-4 text-slate-600">
        Location et vente entre particuliers : logements, cours communes, terrains et locaux
        commerciaux. monbail met en relation bailleurs, vendeurs et acquéreurs vérifiés, sécurise
        l’avance et la caution dans un séquestre, et garde vos numéros privés jusqu’à l’accord.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/annonces"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Voir les annonces
        </Link>
        <Link
          href="/inscription"
          className="rounded-lg border border-brand px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-light"
        >
          Créer un compte
        </Link>
      </div>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Assistant budget (± 10 %)</h2>
        <p className="mt-1 text-sm text-slate-600">
          Pour un budget cible de {fourchette.cible.toLocaleString('fr-FR')} FCFA, monbail cherche
          entre {fourchette.min.toLocaleString('fr-FR')} et{' '}
          {fourchette.max.toLocaleString('fr-FR')} FCFA, sépare les biens dans vos moyens de ceux à
          portée, et vous conseille sur la règle du tiers du revenu.
        </p>
        <div className="mt-2 flex flex-wrap gap-4">
          <Link
            href="/assistant-budget"
            className="inline-block text-sm font-medium text-brand hover:underline"
          >
            Ouvrir l’assistant budget →
          </Link>
          <Link
            href="/barometre"
            className="inline-block text-sm font-medium text-brand hover:underline"
          >
            Voir le baromètre du marché →
          </Link>
        </div>
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Quelques biens types</h2>
          <Link href="/annonces" className="text-sm font-medium text-brand hover:underline">
            Toutes les annonces →
          </Link>
        </div>
        <ul className="mt-3 divide-y rounded-lg border">
          {exemples.map((e) => (
            <li key={e.commune} className="flex items-center justify-between px-4 py-3">
              <span>
                <span className="font-medium">{e.type}</span> — {e.commune}
              </span>
              <span className="font-semibold text-brand-dark">
                {e.loyer.toLocaleString('fr-FR')} FCFA
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
