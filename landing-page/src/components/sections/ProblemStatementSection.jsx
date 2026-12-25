import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { HardDrive, Mail, MessageCircle, Smartphone, Usb, UserMinus } from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { NO_PIN_QUERY, PIN_QUERY } from '../../lib/breakpoints';

gsap.registerPlugin(ScrollTrigger);

const PROBLEM =
  'Your staff collect client documents on their personal phones and office PCs. One lost phone or crashed SSD, and years of client records are gone.';
const SOLUTION = 'Taxora keeps every file, request and approval in one secure place your firm owns.';

// Where client documents end up today. They drift away as the story resolves.
const CHAOS = [
  { icon: MessageCircle, label: 'Staff WhatsApp chats', pos: 'left-[5%] top-[16%]' },
  { icon: Mail, label: 'Email threads', pos: 'right-[7%] top-[13%]' },
  { icon: Smartphone, label: 'Lost phone', pos: 'left-[9%] top-[46%]' },
  { icon: HardDrive, label: 'Crashed SSD', pos: 'right-[5%] top-[44%]' },
  { icon: Usb, label: 'Pen drives', pos: 'left-[12%] bottom-[14%]' },
  { icon: UserMinus, label: 'Employee left the firm', pos: 'right-[10%] bottom-[16%]' },
];

function Words({ text, className }) {
  return text.split(' ').map((word, i) => (
    <span key={`${word}-${i}`} className={`ps-word ${className}`}>
      {word}{' '}
    </span>
  ));
}

/**
 * Pinned on tall desktop screens: each word lights up in reading order while
 * the "where documents live today" chips drift away. Elsewhere the same word
 * highlight runs as the paragraph scrolls past.
 */
export function ProblemStatementSection() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add(PIN_QUERY, () => {
        gsap
          .timeline({
            scrollTrigger: { trigger: '.ps-pin', start: 'top top', end: '+=160%', pin: true, scrub: 0.5 },
          })
          .fromTo('.ps-word', { opacity: 0.14 }, { opacity: 1, stagger: 0.1, ease: 'none' }, 0)
          .fromTo('.ps-chip', { opacity: 1 }, {
            opacity: 0,
            scale: 0.85,
            y: (i) => (i % 2 ? -50 : 50),
            stagger: 0.25,
            ease: 'power1.in',
          }, 0.4);
      });

      mm.add(NO_PIN_QUERY, () => {
        gsap.fromTo(
          '.ps-word',
          { opacity: 0.16 },
          {
            opacity: 1,
            stagger: 0.1,
            ease: 'none',
            scrollTrigger: { trigger: '.ps-text', start: 'top 80%', end: 'bottom 45%', scrub: 0.5 },
          }
        );
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <section ref={sectionRef} aria-label="The problem Taxora solves" className="relative bg-slate-950 text-white">
      <div className="ps-pin relative flex min-h-[70vh] items-center overflow-hidden py-24 pin:h-screen pin:py-0">
        {CHAOS.map(({ icon: Icon, label, pos }) => (
          <div
            key={label}
            aria-hidden="true"
            className={`ps-chip absolute hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300 pin:inline-flex ${pos}`}
          >
            <Icon className="h-4 w-4 text-rose-300" strokeWidth={1.75} />
            {label}
          </div>
        ))}

        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <p className="mb-7 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            The problem every CA firm knows
          </p>
          <p className="ps-text text-center text-3xl font-semibold leading-[1.3] tracking-tight sm:text-[2.6rem] sm:leading-[1.25]">
            <Words text={PROBLEM} className="text-white" />
            <span className="mt-4 block sm:mt-6" />
            <Words text={SOLUTION} className="text-blue-300" />
          </p>
        </div>
      </div>
    </section>
  );
}
