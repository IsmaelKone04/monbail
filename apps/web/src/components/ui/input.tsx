'use client';

import { forwardRef } from 'react';
import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const base = cn(
  'w-full rounded-sm bg-sunken px-3.5 text-sm text-ink transition-[box-shadow,background-color]',
  'duration-fast ease-out placeholder:text-faint',
  'ring-1 ring-inset ring-transparent',
  'focus:bg-surface focus:outline-none focus:ring-brand/45',
  'disabled:cursor-not-allowed disabled:opacity-50',
);

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(base, 'h-11', className)} {...props} />;
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 4, ...props }, ref) {
    return <textarea ref={ref} rows={rows} className={cn(base, 'resize-y py-2.5', className)} {...props} />;
  },
);
