import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Label({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={cn('text-[13px] font-medium text-ink', className)}>{children}</span>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      {label && <Label>{label}</Label>}
      {children}
      {hint && !error && <span className="block text-xs text-muted">{hint}</span>}
      {error && <span className="block text-xs font-medium text-critical">{error}</span>}
    </label>
  );
}
