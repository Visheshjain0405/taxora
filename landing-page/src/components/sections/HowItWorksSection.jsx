import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  LogIn,
  Mail,
  Plus,
  RotateCcw,
  Send,
  Upload,
  UserPlus,
} from 'lucide-react';
import { SectionHeading } from '../common/SectionHeading';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { NO_PIN_QUERY, PIN_QUERY } from '../../lib/breakpoints';

gsap.registerPlugin(ScrollTrigger);

/* ---------- Per-step product views (illustrative data) ---------- */

function Frame({ label, children }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-28px_rgba(15,28,49,0.3)]">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-slate-300" />
        <span className="h-2 w-2 rounded-full bg-slate-300" />
        <span className="h-2 w-2 rounded-full bg-slate-300" />
        <span className="ml-2 text-[11px] font-medium text-slate-500">{label}</span>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </div>
  );
}

function ActivationView() {
  return (
    <Frame label="Email · Taxora">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900 text-white">
          <Mail className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">Your Taxora workspace is ready</p>
          <p className="text-xs text-slate-500">To: partner@yourfirm.in</p>
        </div>
      </div>
      <p className="mt-5 text-sm leading-relaxed text-slate-600">
        Hello CA Rakesh, the workspace for <span className="font-medium text-slate-900">Sharma &amp; Associates</span>{' '}
        has been set up. Use the secure link below to set your password and sign in.
      </p>
      <span className="mt-5 inline-flex rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white">
        Activate workspace
      </span>
      <p className="mt-3 text-[11px] text-slate-400">This link is single-use and expires automatically.</p>
    </Frame>
  );
}

function ClientsView() {
  const clients = [
    { name: 'Anil Mehta', type: 'Individual', pan: 'XXXXX1234F', portal: 'Active' },
    { name: 'Sharma Traders', type: 'Business', pan: 'XXXXX5678K', portal: 'Active' },
    { name: 'Patel Exports', type: 'Business', pan: 'XXXXX9012P', portal: 'Invited', fresh: true },
  ];
  return (
    <Frame label="Clients">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">Clients</p>
        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" /> Add client
        </span>
      </div>
      <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 text-xs">
        <div className="grid grid-cols-[1.3fr_1fr_1fr_0.8fr] gap-3 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500">
          <span>Name</span>
          <span>Type</span>
          <span>PAN</span>
          <span>Portal</span>
        </div>
        {clients.map((c) => (
          <div
            key={c.name}
            className={`grid grid-cols-[1.3fr_1fr_1fr_0.8fr] items-center gap-3 border-t border-slate-100 px-3 py-2.5 ${c.fresh ? 'bg-blue-50/60' : ''}`}
          >
            <span className="font-medium text-slate-900">{c.name}</span>
            <span className="text-slate-600">{c.type}</span>
            <span className="font-mono text-[11px] text-slate-500">{c.pan}</span>
            <span
              className={`w-fit rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                c.portal === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-100 text-blue-900'
              }`}
            >
              {c.portal}
            </span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function RequestView() {
  return (
    <Frame label="New document request">
      <p className="text-[11px] font-medium text-slate-500">Requesting from</p>
      <p className="text-sm font-semibold text-slate-900">Anil Mehta · ITR FY 2024-25</p>
      <div className="mt-4 space-y-2">
        {['Form 16 from employer', 'Bank statements, Apr 2024 – Mar 2025', 'Rent receipts'].map((d) => (
          <div key={d} className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
            <FileText className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} /> {d}
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-4 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Due 15 Jul</span>
          <span>PDF, JPG, PNG</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white">
          <Send className="h-3.5 w-3.5" /> Send request
        </span>
      </div>
    </Frame>
  );
}

function PortalView() {
  return (
    <Frame label="Client portal · Anil Mehta">
      <p className="text-lg font-semibold text-slate-900">Welcome back, Anil</p>
      <p className="text-xs text-slate-500">Sharma &amp; Associates has shared documents and requests with you.</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Pending requests</p>
          <p className="text-xl font-semibold text-slate-900">3</p>
        </div>
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Shared documents</p>
          <p className="text-xl font-semibold text-slate-900">12</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2.5 text-xs">
        <span className="font-medium text-blue-900">ITR documents · Due 15 Jul</span>
        <span className="font-semibold text-blue-900">Open →</span>
      </div>
    </Frame>
  );
}

function UploadView() {
  return (
    <Frame label="Client portal · Upload">
      <div className="rounded-lg border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
        <Upload className="mx-auto h-5 w-5 text-slate-400" strokeWidth={1.75} />
        <p className="mt-2 text-xs font-medium text-slate-700">Drop files or browse</p>
        <p className="text-[11px] text-slate-400">For: Form 16 from employer</p>
      </div>
      <div className="mt-4 rounded-lg border border-slate-200 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 font-medium text-slate-900">
            <FileText className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} /> Form16_FY25.pdf
          </span>
          <span className="text-[11px] font-semibold text-emerald-700">Submitted</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-full rounded-full bg-emerald-600" />
        </div>
      </div>
    </Frame>
  );
}

function ReviewView() {
  return (
    <Frame label="Review submission">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">Form16_FY25.pdf</p>
          <p className="text-xs text-slate-500">Submitted by Anil Mehta · 2 min ago</p>
        </div>
        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">In review</span>
      </div>
      <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-4" aria-hidden="true">
        <div className="h-2 w-1/2 rounded bg-slate-200" />
        <div className="h-2 w-full rounded bg-slate-200" />
        <div className="h-2 w-5/6 rounded bg-slate-200" />
        <div className="h-2 w-2/3 rounded bg-slate-200" />
      </div>
      <div className="mt-4 flex gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-slate-700">
          <RotateCcw className="h-3.5 w-3.5" /> Request revision
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-2 text-white">
          <CheckCircle2 className="h-3.5 w-3.5" /> Approve to library
        </span>
      </div>
    </Frame>
  );
}

const STEPS = [
  {
    icon: Building2,
    title: 'Your firm is onboarded',
    description: 'We set up your firm workspace and your CA Admin gets a secure activation link.',
    view: ActivationView,
  },
  {
    icon: UserPlus,
    title: 'Add your clients',
    description: 'Add individual or business clients and invite them to their own Client Portal.',
    view: ClientsView,
  },
  {
    icon: Send,
    title: 'Share or request documents',
    description: 'Share completed filings, or send a structured request with a due date and reminders.',
    view: RequestView,
  },
  {
    icon: LogIn,
    title: 'Clients open their portal',
    description: 'Clients sign in to see shared records, notifications and pending requests.',
    view: PortalView,
  },
  {
    icon: FileUp,
    title: 'Clients upload the files',
    description: 'Files are uploaded straight against each request. No back-and-forth emails.',
    view: UploadView,
  },
  {
    icon: CheckCircle2,
    title: 'You review and approve',
    description: "Approve into the client's library, or ask for a revision with a clear reason.",
    view: ReviewView,
  },
];

export function HowItWorksSection() {
  const sectionRef = useRef(null);
  const [active, setActive] = useState(0);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add(PIN_QUERY, () => {
        const views = gsap.utils.toArray('.hw-view');
        let current = -1;
        const show = (index) => {
          if (index === current) return;
          views.forEach((v, i) =>
            gsap.to(v, {
              autoAlpha: i === index ? 1 : 0,
              y: i === index ? 0 : i < index ? -24 : 24,
              scale: i === index ? 1 : 0.98,
              duration: 0.5,
              ease: 'power2.out',
              overwrite: true,
            })
          );
          current = index;
          setActive(index);
        };
        gsap.set(views, { autoAlpha: 0, y: 24 });
        gsap.set('.hw-line', { scaleY: 0 });
        show(0);

        ScrollTrigger.create({
          trigger: '.hw-pin',
          start: 'top top',
          end: `+=${STEPS.length * 60}%`,
          pin: true,
          onUpdate: (self) => {
            gsap.set('.hw-line', { scaleY: self.progress });
            show(Math.min(STEPS.length - 1, Math.floor(self.progress * STEPS.length)));
          },
        });
        return () => setActive(0);
      });

      mm.add(NO_PIN_QUERY, () => {
        gsap.utils.toArray('.hw-row').forEach((row) => {
          gsap.from(row.children, {
            y: 30,
            opacity: 0,
            duration: 0.8,
            stagger: 0.12,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: row, start: 'top 82%', once: true },
          });
        });
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  const pinnedLayout = prefersReducedMotion ? 'hidden' : 'hidden pin:flex';
  const stackedLayout = prefersReducedMotion ? '' : 'pin:hidden';

  return (
    <section id="how-it-works" ref={sectionRef} className="relative border-y border-slate-200/70 bg-slate-50">
      {/* Pinned stepper: tall desktop screens */}
      <div className={`hw-pin h-screen items-center pt-12 ${pinnedLayout}`}>
        <div className="mx-auto grid w-full max-w-7xl grid-cols-12 items-center gap-12 px-8">
          <div className="col-span-5">
            <SectionHeading
              align="left"
              eyebrow="Workflow"
              title="From onboarding to approved documents"
              subtitle="Six simple steps connect your team and your clients."
            />
            <ol className="relative mt-8">
              <span className="absolute bottom-5 left-[17px] top-5 w-px bg-slate-200" aria-hidden="true" />
              <span
                className="hw-line absolute bottom-5 left-[17px] top-5 w-px origin-top bg-blue-900"
                aria-hidden="true"
              />
              {STEPS.map(({ icon: Icon, title, description }, i) => {
                const isActive = i === active;
                const isDone = i < active;
                return (
                  <li key={title} className="relative flex gap-4 py-2">
                    <span
                      className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-300 ${
                        isActive
                          ? 'border-blue-900 bg-blue-900 text-white'
                          : isDone
                            ? 'border-blue-900 bg-white text-blue-900'
                            : 'border-slate-300 bg-white text-slate-400'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="h-4 w-4" strokeWidth={2} /> : <Icon className="h-4 w-4" strokeWidth={1.75} />}
                    </span>
                    <div className="pt-1.5">
                      <p
                        className={`text-[15px] font-semibold transition-colors duration-300 ${
                          isActive ? 'text-slate-900' : isDone ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {title}
                      </p>
                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-500 ${
                          isActive ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <p className="overflow-hidden text-sm leading-relaxed text-slate-600">
                          <span className="block pt-1">{description}</span>
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="relative col-span-7 h-[420px]">
            <p className="absolute -top-8 left-0 font-mono text-xs text-slate-400">
              Step {String(active + 1).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}
            </p>
            {STEPS.map(({ title, view: View }) => (
              <div key={title} className="hw-view invisible absolute inset-x-0 top-0">
                <View />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Stacked: mobile, short screens and reduced motion */}
      <div className={`py-20 sm:py-24 ${stackedLayout}`}>
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Workflow"
            title="From onboarding to approved documents"
            subtitle="Six simple steps connect your team and your clients."
          />
          <div className="mt-14 space-y-14">
            {STEPS.map(({ icon: Icon, title, description, view: View }, i) => (
              <div key={title} className="hw-row grid items-center gap-8 md:grid-cols-2 md:gap-12">
                <div className={i % 2 ? 'md:order-2' : ''}>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-900 text-white">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <p className="mt-4 font-mono text-xs text-slate-400">Step {String(i + 1).padStart(2, '0')}</p>
                  <h3 className="mt-1 text-xl font-semibold text-slate-900">{title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-slate-600">{description}</p>
                </div>
                <View />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
