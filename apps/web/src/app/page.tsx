import Link from 'next/link';
import { ArrowRight, Building2, MessagesSquare, ShieldCheck } from 'lucide-react';
import { budgetRange } from '@monbail/domain';
import { Container } from '@/components/ui';
import { Reveal } from '@/lib/motion';

const exemples = [
  { commune: 'Cocody', type: 'Studio meublé', loyer: 120_000 },
  { commune: 'Yopougon', type: '2 pièces', loyer: 75_000 },
  { commune: 'Marcory', type: '3 pièces', loyer: 180_000 },
];

const etapes = [
  {
    icon: Building2,
    titre: 'Publiez ou trouvez',
    texte:
      "Bailleurs et vendeurs vérifiés déposent leur bien. L'assistant budget cherche à ± 10 % de votre cible et sépare ce qui est dans vos moyens.",
  },
  {
    icon: MessagesSquare,
    titre: 'Échangez en direct',
    texte:
      'Messagerie interne : vous discutez, visitez et vous mettez d’accord sans jamais exposer votre numéro personnel.',
  },
  {
    icon: ShieldCheck,
    titre: 'Sécurisez le paiement',
    texte:
      "L'avance et la caution sont placées en séquestre. Les fonds ne sont libérés qu'après votre confirmation, sinon ils vous sont remboursés.",
  },
];

export default function HomePage() {
  const fourchette = budgetRange(100_000);

  return (
    <main>
      {/* Hero */}
      <Container size="wide" className="pb-16 pt-16 sm:pt-24">
        <div className="max-w-3xl">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-faint">
            Particulier à particulier · Côte d’Ivoire
          </p>
          <h1 className="mt-5 text-[34px] font-medium leading-[1.1] tracking-tight text-ink sm:text-[52px]">
            Louer et acheter en direct,
            <br />
            <span className="text-brand">sans intermédiaire abusif.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-muted">
            Logements, cours communes, terrains et locaux commerciaux. monbail met en relation des
            profils vérifiés, sécurise l’avance et la caution dans un séquestre, et garde vos
            numéros privés jusqu’à l’accord.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/annonces"
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] font-medium text-surface shadow-sm transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-md"
            >
              Voir les annonces
              <ArrowRight className="h-4 w-4 transition-transform duration-fast ease-out group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/inscription"
              className="inline-flex h-12 items-center rounded-full bg-surface px-6 text-[15px] font-medium text-ink shadow-xs ring-1 ring-inset ring-ink/[0.09] transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-sm"
            >
              Créer un compte
            </Link>
          </div>
        </div>
      </Container>

      {/* Comment ça marche */}
      <div className="border-y border-ink/[0.06] bg-surface">
        <Container size="wide" className="py-16 sm:py-20">
          <Reveal>
            <h2 className="text-2xl font-medium tracking-tight text-ink">Comment ça marche</h2>
          </Reveal>
          <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-3">
            {etapes.map((e, i) => (
              <Reveal key={e.titre} delay={i * 0.08}>
                <div className="space-y-3">
                  <div className="grid h-11 w-11 place-items-center rounded-sm bg-sunken text-ink">
                    <e.icon className="h-5 w-5" strokeWidth={1.6} />
                  </div>
                  <p className="text-[15px] font-medium tracking-tight text-ink">{e.titre}</p>
                  <p className="text-sm leading-relaxed text-muted">{e.texte}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </div>

      {/* Assistant budget + exemples */}
      <Container size="wide" className="grid gap-12 py-16 sm:py-20 lg:grid-cols-2">
        <Reveal className="space-y-4">
          <h2 className="text-2xl font-medium tracking-tight text-ink">Assistant budget</h2>
          <p className="text-sm leading-relaxed text-muted">
            Pour une cible de {fourchette.cible.toLocaleString('fr-FR')} FCFA, monbail cherche entre{' '}
            <span className="tabular font-medium text-ink">
              {fourchette.min.toLocaleString('fr-FR')}
            </span>{' '}
            et{' '}
            <span className="tabular font-medium text-ink">
              {fourchette.max.toLocaleString('fr-FR')}
            </span>{' '}
            FCFA, distingue les biens dans vos moyens de ceux à portée, et vous rappelle la règle du
            tiers du revenu.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
            <Link
              href="/assistant-budget"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors duration-fast ease-out hover:text-brand-dark"
            >
              Ouvrir l’assistant <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/barometre"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors duration-fast ease-out hover:text-brand-dark"
            >
              Voir le baromètre <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Reveal>

        <Reveal className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-medium tracking-tight text-ink">Quelques biens types</h2>
            <Link
              href="/annonces"
              className="text-sm font-medium text-brand transition-colors duration-fast ease-out hover:text-brand-dark"
            >
              Toutes les annonces
            </Link>
          </div>
          <ul className="overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-ink/[0.06]">
            {exemples.map((e, i) => (
              <li
                key={e.commune}
                className={`flex items-center justify-between px-5 py-4 ${
                  i > 0 ? 'border-t border-ink/[0.06]' : ''
                }`}
              >
                <span className="text-sm text-ink">
                  <span className="font-medium">{e.type}</span>{' '}
                  <span className="text-muted">— {e.commune}</span>
                </span>
                <span className="tabular text-sm font-semibold text-ink-strong">
                  {e.loyer.toLocaleString('fr-FR')} FCFA
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </Container>
    </main>
  );
}
