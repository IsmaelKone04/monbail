import type {
  HTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

/**
 * Tableau « Silent Luxury » — aucun filet vertical, séparateurs horizontaux
 * quasi invisibles, en-têtes en petites capitales espacées. Le conteneur gère
 * le débordement horizontal ; la page ne défile jamais latéralement.
 */
export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-sm', className)} {...props} />
    </div>
  );
}

export function THead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}

export function TR({
  className,
  interactive = false,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return (
    <tr
      className={cn(
        'border-b border-ink/[0.05] last:border-0',
        interactive && 'transition-colors duration-fast ease-out hover:bg-ink/[0.02]',
        className,
      )}
      {...props}
    />
  );
}

export function TH({
  className,
  numeric = false,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      className={cn(
        'border-b border-ink/[0.07] pb-2 pr-3 align-bottom text-[11px] font-medium uppercase tracking-[0.12em] text-faint last:pr-0',
        numeric ? 'text-right' : 'text-left',
        className,
      )}
      {...props}
    />
  );
}

export function TD({
  className,
  numeric = false,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        'py-2.5 pr-3 align-top text-ink last:pr-0',
        numeric && 'tabular whitespace-nowrap text-right',
        className,
      )}
      {...props}
    />
  );
}
