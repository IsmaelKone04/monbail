import Link from 'next/link';

const COLUMNS = [
  {
    title: 'Explorer',
    links: [
      { href: '/annonces', label: 'Annonces' },
      { href: '/assistant-budget', label: 'Assistant budget' },
      { href: '/barometre', label: 'Baromètre des loyers' },
      { href: '/services', label: 'Déménagement & ménage' },
    ],
  },
  {
    title: 'Confiance',
    links: [
      { href: '/transparence', label: 'Transparence' },
      { href: '/tarifs', label: 'Tarifs' },
      { href: '/aide', label: "Centre d'aide" },
      { href: '/aide/contact', label: 'Nous contacter' },
    ],
  },
  {
    title: 'Compte',
    links: [
      { href: '/inscription', label: 'Créer un compte' },
      { href: '/connexion', label: 'Se connecter' },
      { href: '/compte/annonces/nouvelle', label: 'Publier une annonce' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-ink/[0.06] bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <p className="text-[17px] font-semibold tracking-tight text-ink">monbail</p>
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            Louer et acheter en direct en Côte d’Ivoire. Sans intermédiaire abusif, avance et
            caution sécurisées dans un séquestre.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
              {col.title}
            </p>
            <ul className="space-y-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-sm text-muted transition-colors duration-fast ease-out hover:text-ink"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-ink/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-xs text-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} monbail. Tous droits réservés.</p>
          <p>Abidjan, Côte d’Ivoire · Paiements Mobile Money</p>
        </div>
      </div>
    </footer>
  );
}
