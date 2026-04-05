/**
 * Centralized responsive hook — replaces scattered MUI useMediaQuery calls.
 * Uses window.matchMedia with Tailwind-aligned breakpoints.
 * Re-renders ONLY on breakpoint boundary crossings, not every pixel.
 */
import { useState, useEffect } from 'react';

type Breakpoint = 'mobile' | 'tablet' | 'desktop' | 'wide';

interface ResponsiveState {
  /** Current breakpoint name */
  breakpoint: Breakpoint;
  /** < 768px */
  isMobile: boolean;
  /** 768px - 1023px */
  isTablet: boolean;
  /** 1024px - 1535px */
  isDesktop: boolean;
  /** >= 1536px */
  isWide: boolean;
  /** < 1024px (replaces MUI down('md')) */
  isMobileOrTablet: boolean;
  /** >= 1024px */
  isDesktopUp: boolean;
}

const BREAKPOINTS = {
  md: 768,
  lg: 1024,
  '2xl': 1536,
} as const;

function getBreakpoint(width: number): Breakpoint {
  if (width < BREAKPOINTS.md) return 'mobile';
  if (width < BREAKPOINTS.lg) return 'tablet';
  if (width < BREAKPOINTS['2xl']) return 'desktop';
  return 'wide';
}

function buildState(bp: Breakpoint): ResponsiveState {
  return {
    breakpoint: bp,
    isMobile: bp === 'mobile',
    isTablet: bp === 'tablet',
    isDesktop: bp === 'desktop',
    isWide: bp === 'wide',
    isMobileOrTablet: bp === 'mobile' || bp === 'tablet',
    isDesktopUp: bp === 'desktop' || bp === 'wide',
  };
}

export function useResponsive(): ResponsiveState {
  const [state, setState] = useState<ResponsiveState>(() =>
    buildState(getBreakpoint(typeof window !== 'undefined' ? window.innerWidth : 1024))
  );

  useEffect(() => {
    const mqMd = window.matchMedia(`(min-width: ${BREAKPOINTS.md}px)`);
    const mqLg = window.matchMedia(`(min-width: ${BREAKPOINTS.lg}px)`);
    const mqXxl = window.matchMedia(`(min-width: ${BREAKPOINTS['2xl']}px)`);

    function update() {
      const bp = getBreakpoint(window.innerWidth);
      setState(prev => (prev.breakpoint === bp ? prev : buildState(bp)));
    }

    mqMd.addEventListener('change', update);
    mqLg.addEventListener('change', update);
    mqXxl.addEventListener('change', update);

    // Sync on mount in case SSR initial guess was wrong
    update();

    return () => {
      mqMd.removeEventListener('change', update);
      mqLg.removeEventListener('change', update);
      mqXxl.removeEventListener('change', update);
    };
  }, []);

  return state;
}
