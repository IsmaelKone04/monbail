import Link from 'next/link';
import { Container } from '@/components/ui';

export default function NotFound() {
  return (
    <Container size="narrow" className="py-32 text-center">
      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-faint">Erreur 404</p>
      <h1 className="mt-4 text-3xl font-medium tracking-tight text-ink">Page introuvable</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-muted">
        Le lien est peut-être expiré ou l’annonce a été retirée.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-surface shadow-sm transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-md"
      >
        Retour à l’accueil
      </Link>
    </Container>
  );
}
