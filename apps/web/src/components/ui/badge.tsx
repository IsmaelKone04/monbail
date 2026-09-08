import type { ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const badge = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-tight ring-1 ring-inset',
  {
    variants: {
      tone: {
        neutral: 'bg-sunken text-muted ring-ink/[0.06]',
        success: 'bg-brand-light text-brand-dark ring-brand/15',
        warning: 'bg-accent/10 text-accent ring-accent/20',
        danger: 'bg-critical-wash text-critical ring-critical/15',
        brand: 'bg-brand-light text-brand-dark ring-brand/15',
        premium: 'bg-premium-wash text-premium ring-premium/20',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({
  tone,
  className,
  children,
}: VariantProps<typeof badge> & { className?: string; children: ReactNode }) {
  return <span className={cn(badge({ tone }), className)}>{children}</span>;
}
