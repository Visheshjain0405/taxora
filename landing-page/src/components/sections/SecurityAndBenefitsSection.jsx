import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { BellRing, Eye, FolderTree, Inbox, Users, Workflow } from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

const BENEFITS = [
  { icon: Inbox, title: 'Fewer follow-ups', text: 'Less manual document collection and chasing clients for files.' },
  { icon: FolderTree, title: 'Organised by default', text: 'Client records sorted by category and financial year.' },
  { icon: BellRing, title: 'One place, not ten', text: 'Documents centralised instead of scattered across email and chats.' },
  { icon: Users, title: 'Better collaboration', text: 'A dedicated portal where clients upload against each request.' },
  { icon: Eye, title: 'Faster review', text: 'Clear approval and revision status on every submission.' },
  { icon: Workflow, title: 'Full visibility', text: 'See what is pending, submitted and approved across the practice.' },
];

export function SecurityAndBenefitsSection() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion, isMobile } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      // Zoom in as the panel arrives, hold, then zoom back out as it leaves.
      gsap
        .timeline({
          scrollTrigger: { trigger: '.why-panel', start: 'top bottom', end: 'bottom top', scrub: 0.5 },
        })
        .fromTo(
          '.why-panel',
          { scale: isMobile ? 0.92 : 0.82, borderRadius: isMobile ? 28 : 48 },
          { scale: 1, borderRadius: isMobile ? 20 : 24, ease: 'power2.out', duration: 0.4 }
        )
        .to('.why-panel', { scale: 1, duration: 0.3 })
        .to('.why-panel', { scale: isMobile ? 0.96 : 0.9, borderRadius: isMobile ? 28 : 48, ease: 'power2.in', duration: 0.3 });

      // Content inside zooms the opposite way for depth.
      gsap.fromTo(
        '.why-content',
        { scale: 1.08, opacity: 0.3 },
        {
          scale: 1,
          opacity: 1,
          ease: 'power2.out',
          scrollTrigger: { trigger: '.why-panel', start: 'top bottom', end: 'top 25%', scrub: 0.5 },
        }
      );

      gsap.set('.why-item', { y: 30, opacity: 0 });
      ScrollTrigger.batch('.why-item', {
        start: 'top 90%',
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { y: 0, opacity: 1, duration: 0.7, stagger: 0.07, ease: 'power3.out', clearProps: 'transform,opacity' }),
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion, isMobile]);

  return (
    <section id="about" ref={sectionRef} className="overflow-x-clip bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="why-panel origin-center overflow-hidden rounded-3xl bg-blue-950 text-white will-change-transform">
          <div className="why-content px-6 py-14 sm:px-12 sm:py-20 lg:px-16">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
                  <span className="h-px w-8 bg-blue-300/60" aria-hidden="true" />
                  Why Taxora
                </p>
                <h2 className="font-display mt-4 text-3xl leading-[1.12] text-white sm:text-5xl">
                  Built for the way CA firms actually work
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-base leading-relaxed text-slate-300">
                  Taxora gives Chartered Accountants and tax consultants one structured home for client records,
                  document requests and collaboration. It is free during early access, so your firm can shape
                  the product with direct feedback.
                </p>
              </div>
            </div>

            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map(({ icon: Icon, title, text }, i) => (
                <div key={title} className="why-item bg-blue-950 p-6 sm:p-7">
                  <div className="flex items-center justify-between">
                    <Icon className="h-5 w-5 text-blue-200" strokeWidth={1.75} />
                    <span className="font-mono text-xs text-blue-300/60">{String(i + 1).padStart(2, '0')}</span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
