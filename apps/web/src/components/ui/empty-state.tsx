import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** État vide sobre — cadre pointillé discret, message posé, action facultative. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-dashed border-ink/[0.12] px-6 py-14 text-center',
        className,
      )}
    >
      <p className="text-sm font-medium text-ink">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
