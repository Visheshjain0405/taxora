import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrollToTarget, setLenis } from '../lib/smoothScroll';

gsap.registerPlugin(ScrollTrigger);

export function useSmoothScroll({ enabled = true } = {}) {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let lenis = null;
    let tick = null;

    if (enabled) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.2,
      });

      lenis.on('scroll', ScrollTrigger.update);
      tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      setLenis(lenis);
    }

    // Pinned sections depend on final layout: re-measure once fonts and
    // lazy assets have settled, then honour a #hash in the URL.
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready?.then(refresh);
    window.addEventListener('load', refresh);

    const hash = window.location.hash.slice(1);
    let hashTimer;
    if (hash) {
      hashTimer = window.setTimeout(() => scrollToTarget(hash, { immediate: true }), 350);
    }

    return () => {
      window.removeEventListener('load', refresh);
      window.clearTimeout(hashTimer);
      if (tick) gsap.ticker.remove(tick);
      if (lenis) lenis.destroy();
      setLenis(null);
    };
  }, [enabled]);
}
