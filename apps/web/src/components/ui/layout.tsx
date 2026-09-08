import type { ElementType, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Largeur de contenu unifiée pour toute l'application. */
export function Container({
  size = 'default',
  className,
  as: As = 'div',
  children,
}: {
  size?: 'narrow' | 'default' | 'wide';
  className?: string;
  as?: ElementType;
  children: ReactNode;
}) {
  const width = {
    narrow: 'max-w-2xl',
    default: 'max-w-5xl',
    wide: 'max-w-6xl',
  }[size];
  return <As className={cn('mx-auto w-full px-5 sm:px-6', width, className)}>{children}</As>;
}

/** En-tête de page — surtitre discret, titre éditorial, actions à droite. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="space-y-1.5">
        {eyebrow && (
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">{eyebrow}</p>
        )}
        <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Separator({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-ink/[0.07]', className)} />;
}
