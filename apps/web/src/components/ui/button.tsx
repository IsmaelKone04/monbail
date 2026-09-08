'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const button = cva(
  [
    'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap',
    'rounded-full font-medium transition-[transform,box-shadow,background-color,color,opacity]',
    'duration-fast ease-out will-change-transform',
    'active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45',
    'focus-visible:outline-none',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-ink text-surface shadow-sm hover:shadow-md hover:-translate-y-px hover:bg-ink/90',
        secondary:
          'bg-surface text-ink shadow-xs ring-1 ring-inset ring-ink/[0.09] hover:shadow-sm hover:-translate-y-px hover:ring-ink/[0.16]',
        ghost: 'text-muted hover:bg-ink/[0.04] hover:text-ink',
        brand:
          'bg-brand text-white shadow-sm hover:shadow-md hover:-translate-y-px hover:bg-brand-dark',
        danger:
          'bg-critical text-white shadow-sm hover:shadow-md hover:-translate-y-px hover:brightness-110',
        link: 'text-brand underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-9 px-3.5 text-[13px]',
        md: 'h-11 px-5 text-sm',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button> & {
    loading?: boolean;
    asChild?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, loading = false, disabled, asChild = false, children, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      ref={ref}
      className={cn(button({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && (
            <span
              aria-hidden
              className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
          )}
          {children}
        </>
      )}
    </Comp>
  );
});

export { button as buttonVariants };
