import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({
  className,
  interactive = false,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-lg bg-surface p-6 shadow-sm ring-1 ring-inset ring-ink/[0.06]',
        interactive &&
          'transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-0.5 hover:shadow-md',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <h2 className={cn('text-sm font-semibold tracking-tight text-ink', className)}>{children}</h2>
  );
}
