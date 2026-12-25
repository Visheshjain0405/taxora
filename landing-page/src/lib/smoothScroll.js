// Shared access to the active Lenis instance so any component (navbar, footer,
// back-to-top button) can trigger the same eased scroll used for the wheel.

let lenisInstance = null;

export const NAV_OFFSET = 72;

export function setLenis(instance) {
  lenisInstance = instance;
}

export function getLenis() {
  return lenisInstance;
}

/**
 * Scroll to an element id (or 0 for top). Falls back to native scrolling when
 * Lenis is disabled (reduced motion) or not mounted yet.
 */
export function scrollToTarget(target, { offset = -NAV_OFFSET, immediate = false } = {}) {
  if (typeof window === 'undefined') return false;

  const el = typeof target === 'string' ? document.getElementById(target) : null;
  if (typeof target === 'string' && !el) return false;

  if (lenisInstance) {
    lenisInstance.scrollTo(el ?? target, {
      offset: el ? offset : 0,
      duration: immediate ? 0 : 1.4,
      immediate,
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    });
    return true;
  }

  const top = el ? el.getBoundingClientRect().top + window.scrollY + offset : Number(target) || 0;
  window.scrollTo({ top, behavior: immediate ? 'auto' : 'smooth' });
  return true;
}

/** Click handler for in-page links written as "/#section" or "#section". */
export function handleAnchorClick(event, href) {
  if (typeof window === 'undefined' || window.location.pathname !== '/') return;
  const hashIndex = href.indexOf('#');
  if (hashIndex === -1) return;
  const id = href.slice(hashIndex + 1);
  if (scrollToTarget(id)) {
    event.preventDefault();
    window.history.replaceState(null, '', `#${id}`);
  }
}
