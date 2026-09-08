import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

const tones = {
  info: { wrap: 'bg-sunken text-ink ring-ink/[0.06]', icon: 'text-muted', Icon: Info },
  success: {
    wrap: 'bg-brand-light text-brand-dark ring-brand/15',
    icon: 'text-brand',
    Icon: CheckCircle2,
  },
  warning: {
    wrap: 'bg-accent/10 text-accent ring-accent/20',
    icon: 'text-accent',
    Icon: AlertTriangle,
  },
  error: {
    wrap: 'bg-critical-wash text-critical ring-critical/15',
    icon: 'text-critical',
    Icon: XCircle,
  },
} as const;

export function Alert({
  tone = 'info',
  title,
  children,
}: {
  tone?: keyof typeof tones;
  title?: string;
  children?: ReactNode;
}) {
  const { wrap, icon, Icon } = tones[tone];
  return (
    <div className={cn('flex gap-3 rounded-sm px-4 py-3 text-sm ring-1 ring-inset', wrap)} role="alert">
      <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', icon)} />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold tracking-tight">{title}</p>}
        {children && <div className="[&_a]:underline [&_a]:underline-offset-2">{children}</div>}
      </div>
    </div>
  );
}
