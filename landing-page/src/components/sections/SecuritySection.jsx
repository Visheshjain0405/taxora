import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Building2,
  Check,
  Database,
  Folder,
  HardDrive,
  KeyRound,
  Link2,
  Lock,
  Minus,
  Smartphone,
  Timer,
  UserCog,
  X,
} from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { PIN_QUERY } from '../../lib/breakpoints';
import { scrollToTarget } from '../../lib/smoothScroll';

gsap.registerPlugin(ScrollTrigger);

/* ---------- Small building blocks ---------- */

function CheckRow({ children }) {
  return (
    <div className="flex items-start gap-2 text-sm text-slate-300">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" strokeWidth={2.25} />
      <span>{children}</span>
    </div>
  );
}

function Inset({ children, className = '' }) {
  return (
    <div className={`flex h-full min-h-[15rem] flex-col justify-center rounded-xl border border-white/10 bg-slate-900/60 p-5 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

function Countdown({ running }) {
  const [seconds, setSeconds] = useState(60);
  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setSeconds((s) => (s <= 1 ? 60 : s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return (
    <>
      <span className="tabular-nums">0:{String(seconds).padStart(2, '0')}</span>
      <span className="mt-3 block h-1 w-full overflow-hidden rounded-full bg-white/10">
        <span
          className="block h-full rounded-full bg-emerald-400 transition-[width] duration-1000 ease-linear"
          style={{ width: `${(seconds / 60) * 100}%` }}
        />
      </span>
    </>
  );
}

/* ---------- Visuals (illustrative) ---------- */

function FirmColumn({ name, clients, own }) {
  return (
    <div
      className={`min-w-0 rounded-lg border p-3.5 ${
        own ? 'flex-[1.3] border-white/25 bg-white/[0.06]' : 'flex-1 border-white/10 opacity-60'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={`truncate text-xs font-semibold ${own ? 'text-white' : 'text-slate-400'}`}>{name}</p>
        {own ? (
          <span className="hidden shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-blue-950 sm:inline">Your firm</span>
        ) : (
          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} />
        )}
      </div>
      <div className="mt-3 space-y-1.5">
        {clients.map((c, i) => (
          <div
            key={`${c}-${i}`}
            className={`flex items-center gap-2 rounded px-2 py-1.5 text-xs ${own ? 'bg-white/[0.06] text-slate-200' : 'text-slate-500'}`}
          >
            <Folder className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className={`truncate ${own ? '' : 'select-none blur-[3px]'}`}>{c}</span>
          </div>
        ))}
      </div>
      {!own && <p className="mt-3 text-[11px] font-medium text-slate-500">No access</p>}
    </div>
  );
}

function IsolationVisual() {
  return (
    <Inset>
      <div className="flex items-stretch gap-2.5">
        <FirmColumn own name="Sharma & Associates" clients={['Anil Mehta', 'Sharma Traders', 'Patel Exports']} />
        <span className="w-px shrink-0 bg-white/20" aria-hidden="true" />
        <FirmColumn name="Another CA firm" clients={['Client records', 'Client records', 'Client records']} />
      </div>
      <p className="mt-4 font-mono text-[11px] text-slate-500">firm_id checked on every request</p>
    </Inset>
  );
}

function AuthVisual() {
  return (
    <Inset>
      <div className="mx-auto w-full max-w-xs rounded-lg border border-white/10 bg-slate-950/70 p-4">
        <p className="text-xs font-semibold text-white">Sign in to Taxora</p>
        <div className="mt-3 space-y-2">
          <div className="rounded-md border border-white/10 px-2.5 py-2 text-xs text-slate-300">partner@yourfirm.in</div>
          <div className="rounded-md border border-white/10 px-2.5 py-2 text-xs tracking-[0.3em] text-slate-400">••••••••••</div>
          <div className="rounded-md bg-white py-2 text-center text-xs font-semibold text-blue-950">Sign in</div>
        </div>
      </div>
      <div className="mx-auto mt-4 grid w-full max-w-xs grid-cols-3 gap-2 text-center text-[10px] font-medium text-slate-400">
        {['HTTP-only cookie', 'CSRF verified', 'Token hashed'].map((t) => (
          <span key={t} className="rounded-md border border-emerald-400/25 px-1.5 py-1.5 text-emerald-300">
            {t}
          </span>
        ))}
      </div>
    </Inset>
  );
}

function RolesVisual() {
  const cols = ['Clients', 'Documents', 'Settings'];
  const rows = [
    ['CA Admin', ['all', 'all', 'all']],
    ['Staff', ['all', 'all', 'none']],
    ['Client', ['own', 'own', 'none']],
  ];
  const cell = (v) =>
    v === 'all' ? (
      <Check className="mx-auto h-4 w-4 text-emerald-400" strokeWidth={2.25} />
    ) : v === 'own' ? (
      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-200">Own</span>
    ) : (
      <Minus className="mx-auto h-4 w-4 text-slate-600" />
    );
  return (
    <Inset>
      <div className="overflow-hidden rounded-lg border border-white/10">
        <div className="grid grid-cols-[1.2fr_repeat(3,1fr)] bg-white/[0.04] px-3 py-2.5 text-[11px] font-medium text-slate-400">
          <span>Role</span>
          {cols.map((c) => (
            <span key={c} className="text-center">{c}</span>
          ))}
        </div>
        {rows.map(([role, vals]) => (
          <div key={role} className="grid grid-cols-[1.2fr_repeat(3,1fr)] items-center border-t border-white/10 px-3 py-3 text-xs">
            <span className="font-medium text-white">{role}</span>
            {vals.map((v, i) => (
              <span key={i} className="text-center">{cell(v)}</span>
            ))}
          </div>
        ))}
      </div>
    </Inset>
  );
}

function StorageVisual() {
  return (
    <Inset>
      <div className="grid grid-cols-2 gap-2.5">
        {[
          [Smartphone, 'Staff phone'],
          [HardDrive, 'Office PC SSD'],
        ].map(([Icon, label]) => (
          <div key={label} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-xs text-slate-500">
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className="truncate line-through">{label}</span>
            <X className="ml-auto h-3.5 w-3.5 shrink-0 text-rose-400" />
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-white/20 bg-white/[0.05] p-3.5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Database className="h-4 w-4" strokeWidth={1.75} />
          Taxora private storage
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">Provider</span>
            <span className="text-slate-200">Google Cloud · Private</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">Public access</span>
            <span className="text-slate-200">Off</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">File-type checks</span>
            <span className="text-emerald-400">Every upload</span>
          </div>
        </div>
      </div>
    </Inset>
  );
}

function LinksVisual({ running }) {
  return (
    <Inset>
      <div className="rounded-lg border border-white/10 bg-slate-950/70 p-4">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate font-mono">…/ITR_FY25.pdf?signature=8f3a91c…</span>
        </div>
        <div className="mt-4 flex items-baseline justify-between text-xs">
          <span className="text-slate-400">Link expires in</span>
          <span className="text-2xl font-semibold text-white">
            <Countdown running={running} />
          </span>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        A forwarded or copied link stops working after it expires. Signing in again issues a fresh one.
      </p>
    </Inset>
  );
}

const PANELS = [
  {
    icon: Building2,
    title: 'Firm-level data isolation',
    description:
      'Every CA firm works in its own sealed workspace. Clients, documents, requests and activity logs are scoped to your firm.',
    points: ['Separate storage paths for each firm', 'Firm verified server-side on every request'],
    Visual: IsolationVisual,
  },
  {
    icon: KeyRound,
    title: 'Secure authentication',
    description: 'Every sign-in and every change is verified before anything can be read or modified.',
    points: ['HTTP-only session cookies', 'CSRF protection on every change', 'Hashed invite and reset tokens'],
    Visual: AuthVisual,
  },
  {
    icon: UserCog,
    title: 'Role-based access',
    description: 'Your team runs the practice. Clients only ever see the documents assigned to them.',
    points: ['CA Admin, Staff and Client roles', 'Client portal limited to own records'],
    Visual: RolesVisual,
  },
  {
    icon: Database,
    title: 'Private cloud storage',
    description: 'Files live in private cloud storage, not on a staff phone or a single office PC.',
    points: ['Survives lost phones and crashed drives', 'File type and size checked on upload'],
    Visual: StorageVisual,
  },
  {
    icon: Timer,
    title: 'Expiring access links',
    description: 'Previews and downloads use short-lived signed links that stop working on their own.',
    points: ['Links expire within seconds', 'No permanent public file URLs'],
    Visual: LinksVisual,
  },
];

function Panel({ panel, index, active, countdownOn }) {
  const Icon = panel.icon;
  const { Visual } = panel;
  return (
    <article
      className={`sec-panel grid w-[86vw] shrink-0 snap-start gap-6 rounded-2xl border bg-white/[0.03] p-6 transition-[opacity,border-color] duration-500 sm:w-[34rem] sm:p-8 lg:w-[min(60rem,calc(100vw-10rem))] lg:grid-cols-2 lg:gap-10 ${
        active ? 'border-white/25 opacity-100' : 'border-white/10 pin:opacity-45'
      }`}
    >
      <div className="flex flex-col">
        <div className="flex items-center justify-between">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-blue-950">
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="font-mono text-xs text-slate-500">
            {String(index + 1).padStart(2, '0')} / {String(PANELS.length).padStart(2, '0')}
          </span>
        </div>
        <h3 className="mt-6 text-2xl font-semibold tracking-tight text-white">{panel.title}</h3>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-400">{panel.description}</p>
        <div className="mt-6 space-y-2.5">
          {panel.points.map((p) => (
            <CheckRow key={p}>{p}</CheckRow>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <Visual running={countdownOn} />
      </div>
    </article>
  );
}

export function SecuritySection() {
  const sectionRef = useRef(null);
  const scrollerRef = useRef(null);
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  const pinStRef = useRef(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const { prefersReducedMotion } = useMotionPreferences();

  // Pinned horizontal scroll on large screens.
  useEffect(() => {
    if (!sectionRef.current) return undefined;
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => setInView(self.isActive),
      });

      gsap.from('.sec-head > *', {
        y: 30,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '.sec-head', start: 'top 85%', once: true },
      });

      if (prefersReducedMotion) return;

      const mm = gsap.matchMedia();
      mm.add(PIN_QUERY, () => {
        const track = trackRef.current;
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: '.sec-pin',
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const idx = Math.min(PANELS.length - 1, Math.round(self.progress * (PANELS.length - 1)));
              setActive((prev) => (prev === idx ? prev : idx));
              if (thumbRef.current) {
                gsap.set(thumbRef.current, { xPercent: self.progress * (PANELS.length - 1) * 100 });
              }
            },
          },
        });
        pinStRef.current = tween.scrollTrigger;
        return () => {
          pinStRef.current = null;
        };
      });
    }, sectionRef);
    return () => ctx.revert();
  }, [prefersReducedMotion]);

  // Native horizontal scroll (mobile, short screens, reduced motion): drive the scrollbar from scrollLeft.
  const onNativeScroll = () => {
    const el = scrollerRef.current;
    if (!el || pinStRef.current) return;
    const max = el.scrollWidth - el.clientWidth;
    const p = max > 0 ? el.scrollLeft / max : 0;
    const idx = Math.min(PANELS.length - 1, Math.round(p * (PANELS.length - 1)));
    setActive((prev) => (prev === idx ? prev : idx));
    if (thumbRef.current) thumbRef.current.style.transform = `translateX(${p * (PANELS.length - 1) * 100}%)`;
  };

  const goTo = (i) => {
    const st = pinStRef.current;
    if (st) {
      scrollToTarget(st.start + ((st.end - st.start) * i) / (PANELS.length - 1));
      return;
    }
    const el = scrollerRef.current;
    const panel = trackRef.current?.children[i];
    if (!el || !panel) return;
    if (el.scrollWidth > el.clientWidth) {
      el.scrollTo({ left: panel.offsetLeft - trackRef.current.offsetLeft, behavior: 'smooth' });
    }
  };

  return (
    <section id="security" ref={sectionRef} className="relative overflow-x-clip bg-slate-950 text-white">
      <div className="sec-pin flex flex-col justify-center py-20 sm:py-28 pin:h-screen pin:py-0 pin:pt-16">
        <div className="sec-head mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
              <span className="h-px w-8 bg-blue-300/60" aria-hidden="true" />
              Security
            </p>
            <h2 className="font-display mt-4 text-3xl leading-[1.15] text-white sm:text-4xl">
              Client data that stays inside your firm
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-400">
              Five layers of protection, built in from day one. Scroll to walk through each one.
            </p>
          </div>

          {/* Scrollbar */}
          <div className="w-full max-w-sm">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white">{PANELS[active].title}</span>
              <span className="font-mono text-slate-500">
                {String(active + 1).padStart(2, '0')} / {String(PANELS.length).padStart(2, '0')}
              </span>
            </div>
            <div className="relative mt-3 h-1 rounded-full bg-white/10">
              <div
                ref={thumbRef}
                className="absolute inset-y-0 left-0 rounded-full bg-white will-change-transform"
                style={{ width: `${100 / PANELS.length}%` }}
              />
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1" role="tablist" aria-label="Security layers">
              {PANELS.map((p, i) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={p.title}
                  className={`h-6 text-left font-mono text-[10px] transition-colors ${i === active ? 'text-white' : 'text-slate-600 hover:text-slate-400'}`}
                >
                  {String(i + 1).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          ref={scrollerRef}
          onScroll={onNativeScroll}
          className={`mt-10 snap-x snap-mandatory scroll-px-4 overflow-x-auto sm:scroll-px-6 lg:scroll-px-[max(2rem,calc((100vw-80rem)/2+2rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            prefersReducedMotion ? '' : 'pin:overflow-visible pin:[scroll-snap-type:none]'
          }`}
        >
          <div
            ref={trackRef}
            className="flex w-max gap-5 px-4 sm:px-6 lg:gap-8 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]"
          >
            {PANELS.map((panel, i) => (
              <Panel key={panel.title} panel={panel} index={i} active={i === active} countdownOn={inView && !prefersReducedMotion} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
