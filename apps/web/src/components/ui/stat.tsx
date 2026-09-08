import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Chiffre clé — contraste de graisse extrême (label léger, valeur dense). */
export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <p className="text-[13px] font-normal text-muted">{label}</p>
      <p className="tabular text-2xl font-semibold tracking-tight text-ink-strong">{value}</p>
      {hint && <p className="text-xs text-faint">{hint}</p>}
    </div>
  );
}
