import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { HeroProductMockup } from '../hero/HeroProductMockup';
import { SplitWords } from '../common/SplitWords';
import { handleAnchorClick } from '../../lib/smoothScroll';

gsap.registerPlugin(ScrollTrigger);

const HEADLINE = 'Your financial documents. One secure place.';

export function HeroSection() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion, isMobile } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      // Entrance
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('.hero-badge', { y: 12, opacity: 0, duration: 0.6 })
        .from('.hero-word', { yPercent: 110, duration: 0.95, stagger: 0.05, ease: 'power4.out' }, '-=0.35')
        .from('.hero-reveal', { y: 16, opacity: 0, duration: 0.7, stagger: 0.08, clearProps: 'transform,opacity' }, '-=0.6')
        .from('.hero-visual', { y: 60, opacity: 0, duration: 1.1, clearProps: 'opacity' }, '-=0.5');

      // Product screen settles into place as the page starts to scroll.
      if (!isMobile) {
        gsap.fromTo(
          '.hero-frame',
          { scale: 0.94, y: 0 },
          {
            scale: 1,
            y: -20,
            ease: 'none',
            scrollTrigger: { trigger: '.hero-visual', start: 'top 85%', end: 'top 15%', scrub: 0.6 },
          }
        );
      }
      gsap.to('.hero-copy', {
        y: -40,
        opacity: 0.4,
        ease: 'none',
        scrollTrigger: { trigger: sectionRef.current, start: 'top top', end: '40% top', scrub: 0.6 },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion, isMobile]);

  return (
    <section id="home" ref={sectionRef} className="relative overflow-hidden bg-white pt-14 sm:pt-20">
      <div className="hero-copy relative mx-auto max-w-4xl px-4 text-center sm:px-6">
        <a
          href="/#ai"
          onClick={(e) => handleAnchorClick(e, '/#ai')}
          className="hero-badge group inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-xs font-medium text-slate-600 transition hover:border-slate-300"
        >
          <span className="rounded-full bg-blue-900 px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
          Taxora AI files hundreds of documents for you
          <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </a>

        <h1
          aria-label={HEADLINE}
          className="mt-7 font-display text-4xl leading-[1.08] text-slate-900 sm:text-6xl sm:leading-[1.04] lg:text-[4.25rem]"
        >
          <SplitWords text={HEADLINE} wordClassName="hero-word" highlight={[3, 4, 5]} />
        </h1>

        <p className="hero-reveal mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
          The document workspace built for CA firms. Collect client files, let Taxora AI sort them into the right
          folders, and stop depending on staff phones and office PCs.
        </p>

        <div className="hero-reveal mt-9 flex flex-wrap items-center justify-center gap-3">
          <a
            href="/#contact"
            onClick={(e) => handleAnchorClick(e, '/#contact')}
            className="group inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            Request free early access
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </a>
          <a
            href="/#how-it-works"
            onClick={(e) => handleAnchorClick(e, '/#how-it-works')}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:border-slate-400"
          >
            See how it works
          </a>
        </div>

        <div className="hero-reveal mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-slate-500">
          {['Built for CA firms', 'Firm-level data isolation', 'Free during early access'].map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* Product screen on a soft band */}
      <div className="hero-visual relative mt-14 sm:mt-16">
        <div className="absolute inset-x-0 bottom-0 top-1/3 border-t border-slate-200/70 bg-slate-50" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
          <div className="hero-frame origin-top rounded-2xl border border-slate-200 bg-slate-100/80 p-1.5 shadow-[0_40px_80px_-40px_rgba(15,28,49,0.35)] sm:p-2">
            <HeroProductMockup />
          </div>
        </div>
      </div>
    </section>
  );
}
