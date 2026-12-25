import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitWords } from './SplitWords';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

export function SectionHeading({ eyebrow, title, subtitle, align = 'center', dark = false }) {
  const ref = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();
  const alignment = align === 'left' ? 'text-left' : 'mx-auto text-center';

  useEffect(() => {
    if (prefersReducedMotion || !ref.current) return undefined;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
      });
      tl.from('.sh-eyebrow', { y: 12, opacity: 0, duration: 0.5, ease: 'power2.out' })
        .from(
          '.sh-word',
          { yPercent: 110, duration: 0.8, stagger: 0.035, ease: 'power4.out' },
          '-=0.3'
        )
        .from(
          '.sh-subtitle',
          { y: 14, opacity: 0, duration: 0.6, ease: 'power2.out', clearProps: 'transform,opacity' },
          '-=0.55'
        );
    }, ref);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <div ref={ref} className={`max-w-2xl ${alignment}`}>
      {eyebrow && (
        <p
          className={`sh-eyebrow inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${
            dark ? 'text-blue-300' : 'text-blue-800'
          }`}
        >
          <span className={`h-px w-6 ${dark ? 'bg-blue-300' : 'bg-blue-800'}`} aria-hidden="true" />
          {eyebrow}
        </p>
      )}
      <h2
        aria-label={title}
        className={`mt-3 font-display text-3xl leading-[1.15] sm:text-4xl sm:leading-[1.12] ${
          dark ? 'text-white' : 'text-slate-900'
        }`}
      >
        <SplitWords text={title} wordClassName="sh-word" />
      </h2>
      {subtitle && (
        <p
          className={`sh-subtitle mt-4 text-base leading-relaxed sm:text-lg ${
            dark ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
