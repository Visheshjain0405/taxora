import { useEffect, useState } from 'react';

function detectWebGL() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export function useMotionPreferences() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  const [supportsWebGL] = useState(() => detectWebGL());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobileQuery = window.matchMedia('(max-width: 767px)');

    const handleMotionChange = (e) => setPrefersReducedMotion(e.matches);
    const handleMobileChange = (e) => setIsMobile(e.matches);

    motionQuery.addEventListener('change', handleMotionChange);
    mobileQuery.addEventListener('change', handleMobileChange);

    return () => {
      motionQuery.removeEventListener('change', handleMotionChange);
      mobileQuery.removeEventListener('change', handleMobileChange);
    };
  }, []);

  const canRender3D = supportsWebGL && !prefersReducedMotion && !isMobile;

  return {
    prefersReducedMotion,
    isMobile,
    supportsWebGL,
    canRender3D,
  };
}
