import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FileText } from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

const DOC_TYPES = [
  'ITR Filings',
  'GST Returns',
  'Form 16',
  'Balance Sheets',
  'Audit Reports',
  'TDS Certificates',
  'Tax Notices',
  'Bank Statements',
  'Purchase Registers',
  'Profit & Loss',
  'Form 26AS',
  'Invoices',
];

function Row({ items, className = '' }) {
  return (
    <div className={`flex shrink-0 items-center gap-14 pr-14 ${className}`}>
      {items.map((label) => (
        <span
          key={label}
          className="inline-flex items-center gap-2.5 whitespace-nowrap text-base font-medium text-slate-500"
        >
          <FileText className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
          {label}
        </span>
      ))}
    </div>
  );
}

/**
 * A slow row of document types. Its speed briefly
 * increases with scroll velocity, which makes the page feel responsive.
 */
export function DocumentMarquee() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    let boost = 0;
    let tweens = [];

    const ctx = gsap.context(() => {
      tweens = [
        gsap.fromTo('.marquee-a', { xPercent: 0 }, { xPercent: -50, duration: 60, ease: 'none', repeat: -1 }),
      ];

      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          boost = Math.min(Math.abs(self.getVelocity()) / 250, 6);
        },
      });
    }, sectionRef);

    const tick = () => {
      boost *= 0.92;
      tweens.forEach((t) => t.timeScale(1 + boost));
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      ctx.revert();
    };
  }, [prefersReducedMotion]);

  return (
    <section
      id="documents"
      ref={sectionRef}
      aria-label="Document types Taxora organizes"
      className="relative overflow-hidden border-b border-slate-200/70 bg-white py-12"
    >
      <p className="mb-8 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
        Every document your practice handles, organized in one place
      </p>
      <div className="relative [mask-image:linear-gradient(to_right,transparent,#000_10%,#000_90%,transparent)]">
        <div className="marquee-a flex w-max">
          <Row items={DOC_TYPES} />
          <Row items={DOC_TYPES} />
        </div>
      </div>
    </section>
  );
}
