'use client';

import { forwardRef } from 'react';
import type { ComponentPropsWithoutRef, ElementRef, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

const Overlay = forwardRef<
  ElementRef<typeof Dialog.Overlay>,
  ComponentPropsWithoutRef<typeof Dialog.Overlay>
>(function Overlay({ className, ...props }, ref) {
  return (
    <Dialog.Overlay
      ref={ref}
      className={cn(
        'fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px]',
        'data-[state=open]:animate-in data-[state=open]:fade-in-0',
        'data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
        'duration-slow ease-out',
        className,
      )}
      {...props}
    />
  );
});

export const SheetContent = forwardRef<
  ElementRef<typeof Dialog.Content>,
  ComponentPropsWithoutRef<typeof Dialog.Content> & {
    side?: 'right' | 'left';
    title: string;
    children: ReactNode;
  }
>(function SheetContent({ className, side = 'right', title, children, ...props }, ref) {
  return (
    <Dialog.Portal>
      <Overlay />
      <Dialog.Content
        ref={ref}
        className={cn(
          'glass fixed inset-y-0 z-50 flex w-[86%] max-w-sm flex-col gap-6 p-6 shadow-glass',
          'ring-1 ring-inset ring-ink/[0.06]',
          side === 'right' &&
            'right-0 data-[state=open]:animate-slide-in-right data-[state=closed]:animate-slide-out-right',
          side === 'left' &&
            'left-0 data-[state=open]:animate-slide-in-left data-[state=closed]:animate-slide-out-left',
          className,
        )}
        {...props}
      >
        <Dialog.Title className="text-sm font-semibold tracking-tight text-ink">
          {title}
        </Dialog.Title>
        <Dialog.Close
          className="absolute right-5 top-5 rounded-full p-1 text-muted transition-colors duration-fast ease-out hover:bg-ink/[0.05] hover:text-ink"
          aria-label="Fermer"
        >
          <X className="h-4 w-4" />
        </Dialog.Close>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
});
