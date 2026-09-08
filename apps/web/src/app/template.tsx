'use client';

import type { ReactNode } from 'react';
import { Motion } from '@/lib/motion';

/**
 * Enveloppe chaque page : à chaque navigation, le contenu entre en
 * Fade & Slide Up. `template.tsx` (et non `layout.tsx`) car il se remonte
 * à chaque changement de route.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <Motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </Motion.div>
  );
}
