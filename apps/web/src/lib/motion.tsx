'use client';

import type { ReactNode } from 'react';
import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  type Transition,
  type Variants,
} from 'framer-motion';

/** Courbe « ralentissement élégant » — miroir de --ease-out. */
export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const SPRING: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 };

/** Fade & Slide Up — transition de page et d'apparition de bloc. */
export const fadeSlideUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: EASE_OUT },
  },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2, ease: EASE_OUT } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.28, ease: EASE_OUT } },
};

/** Conteneur qui décale l'entrée de ses enfants. */
export const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

/** Re-export du composant animé léger (via LazyMotion). */
export { m as Motion };

/**
 * Fournit les fonctionnalités d'animation (chargées à la demande) et les
 * réglages globaux : respect de `prefers-reduced-motion`, courbe et durée
 * par défaut alignées sur la charte.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: EASE_OUT }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

/** Bloc qui apparaît en Fade & Slide Up dès qu'il entre dans le champ de vision. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <m.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '-64px' }}
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay } },
      }}
    >
      {children}
    </m.div>
  );
}
