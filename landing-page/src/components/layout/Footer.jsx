import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { BrandLogo } from '../common/BrandLogo';
import { handleAnchorClick } from '../../lib/smoothScroll';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

export function Footer() {
  const year = new Date().getFullYear();
  const footerRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !footerRef.current) return undefined;
    const ctx = gsap.context(() => {
      // Wordmark rises out of the bottom edge as the footer comes into view.
      gsap.fromTo(
        '.footer-mark',
        { yPercent: 30, opacity: 0.4 },
        {
          yPercent: 0,
          opacity: 1,
          ease: 'none',
          scrollTrigger: { trigger: footerRef.current, start: 'top bottom', end: 'bottom bottom', scrub: 0.5 },
        }
      );
    }, footerRef);
    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <footer ref={footerRef} className="overflow-hidden bg-slate-950 text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <BrandLogo showTagline dark />
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-500">
              Built for Chartered Accountants, CA firms, and tax consultants. Currently available
              for free early access.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 text-sm">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Platform
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <a href="/#features" onClick={(e) => handleAnchorClick(e, '/#features')} className="hover:text-white">
                    Features
                  </a>
                </li>
                <li>
                  <a href="/#how-it-works" onClick={(e) => handleAnchorClick(e, '/#how-it-works')} className="hover:text-white">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="/#security" onClick={(e) => handleAnchorClick(e, '/#security')} className="hover:text-white">
                    Security
                  </a>
                </li>
                <li>
                  <a href="/#faq" onClick={(e) => handleAnchorClick(e, '/#faq')} className="hover:text-white">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Company &amp; Legal
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <a href="/#about" onClick={(e) => handleAnchorClick(e, '/#about')} className="hover:text-white">
                    About Taxora
                  </a>
                </li>
                <li>
                  <a href="/#contact" onClick={(e) => handleAnchorClick(e, '/#contact')} className="hover:text-white">
                    Request Early Access
                  </a>
                </li>
                <li>
                  <Link to="/privacy-policy" className="hover:text-white">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms-of-service" className="hover:text-white">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="text-xs text-slate-400">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Early Access Support
            </h3>
            <p className="mt-3 leading-relaxed text-slate-500">
              Use the early-access enquiry form to request onboarding for your CA practice.
              Onboarding details are shared directly after review.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {year} Taxora. All rights reserved.</p>
          <p>Free Early Access for CA Firms</p>
        </div>
      </div>

      <div className="pointer-events-none mx-auto max-w-7xl select-none overflow-hidden px-4 sm:px-6 lg:px-8" aria-hidden="true">
        <p className="footer-mark pb-[3vw] pt-[1vw] text-center text-[24vw] font-semibold leading-[0.85] tracking-[-0.055em] text-blue-900 xl:pb-10 xl:pt-2 xl:text-[19rem]">
          Taxora
        </p>
      </div>
    </footer>
  );
}
