import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { SectionHeading } from '../common/SectionHeading';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

/* ---------- Tile shell ---------- */

function Tile({ className = '', title, description, children }) {
  return (
    <article
      className={`feature-tile flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors duration-300 hover:border-slate-300 ${className}`}
    >
      <div className="p-6 pb-0 sm:p-7 sm:pb-0">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">{description}</p>
      </div>
      <div className="mt-6 flex-1 px-6 pb-6 sm:px-7 sm:pb-7">
        <div className="h-full rounded-xl border border-slate-200 bg-slate-50 p-4">{children}</div>
      </div>
    </article>
  );
}

/* ---------- Mini product views (illustrative data) ---------- */

function LibraryView() {
  const tree = [
    { label: 'Anil Mehta', depth: 0, open: true },
    { label: 'FY 2024-25', depth: 1, open: true },
    { label: 'Income Tax', depth: 2, active: true },
    { label: 'Bank Statements', depth: 2 },
    { label: 'FY 2023-24', depth: 1 },
    { label: 'Sharma Traders', depth: 0 },
    { label: 'Patel Exports', depth: 0 },
  ];
  const files = [
    { name: 'ITR-V Acknowledgement.pdf', meta: 'ITR · Shared with client' },
    { name: 'Form 16 - Employer.pdf', meta: 'Form 16 · Received 12 Jun' },
    { name: 'Computation of Income.pdf', meta: 'ITR · Internal' },
    { name: 'Form 26AS.pdf', meta: 'Other · Received 3 Jun' },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
      <div className="hidden space-y-0.5 text-xs sm:block">
        {tree.map((n) => (
          <div
            key={n.label}
            className={`flex items-center gap-1.5 rounded-md py-1 pr-2 ${n.active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-200' : 'text-slate-600'}`}
            style={{ paddingLeft: 6 + n.depth * 14 }}
          >
            {n.open ? (
              <FolderOpen className="h-3.5 w-3.5 text-blue-800" strokeWidth={1.75} />
            ) : (
              <Folder className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
            )}
            {n.label}
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center gap-1 border-b border-slate-100 px-3 py-2 text-[11px] text-slate-500">
          Anil Mehta <ChevronRight className="h-3 w-3" /> FY 2024-25 <ChevronRight className="h-3 w-3" />
          <span className="font-medium text-slate-900">Income Tax</span>
        </div>
        {files.map((f) => (
          <div key={f.name} className="ft-file flex items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-b-0">
            <FileText className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-900">{f.name}</p>
              <p className="text-[11px] text-slate-500">{f.meta}</p>
            </div>
            <Eye className="h-3.5 w-3.5 text-slate-300" />
            <Download className="h-3.5 w-3.5 text-slate-300" />
          </div>
        ))}
      </div>
    </div>
  );
}

function RequestView() {
  const items = [
    { label: 'Form 16 (FY 2024-25)', done: true },
    { label: 'Bank statements, Apr–Mar', done: true },
    { label: 'Rent receipts', done: false },
  ];
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-900">ITR documents · Anil Mehta</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
            <Clock className="h-3 w-3" /> Due 15 Jul
          </p>
        </div>
        <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Pending</span>
      </div>
      <div className="mt-3 space-y-2">
        {items.map((it) => (
          <div key={it.label} className="flex items-center gap-2 text-xs">
            <CheckCircle2
              className={`h-3.5 w-3.5 ${it.done ? 'text-emerald-600' : 'text-slate-300'}`}
              strokeWidth={2}
            />
            <span className={it.done ? 'text-slate-700' : 'text-slate-500'}>{it.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-3.5">
        <div className="flex justify-between text-[11px] text-slate-500">
          <span>2 of 3 received</span>
          <span>Reminder in 2 days</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="ft-progress h-full w-2/3 origin-left rounded-full bg-blue-800" />
        </div>
      </div>
    </div>
  );
}

function PortalView() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5">
      <p className="text-[11px] text-slate-500">Client portal</p>
      <p className="text-sm font-semibold text-slate-900">Welcome back, Anil</p>
      <div className="mt-3 flex items-center justify-between rounded-md bg-blue-50 px-2.5 py-2 text-xs">
        <span className="font-medium text-blue-900">1 document requested</span>
        <span className="inline-flex items-center gap-1 font-semibold text-blue-900">
          <Upload className="h-3 w-3" /> Upload
        </span>
      </div>
      <p className="mt-3 text-[11px] font-medium text-slate-500">Shared with you</p>
      {['ITR-V Acknowledgement', 'Computation of Income'].map((d) => (
        <div key={d} className="mt-1.5 flex items-center gap-2 text-xs text-slate-700">
          <FileText className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} /> {d}
        </div>
      ))}
    </div>
  );
}

function ReviewView() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
        <p className="truncate text-xs font-semibold text-slate-900">Rent_receipts.pdf</p>
      </div>
      <div className="mt-3 space-y-1.5 rounded-md bg-slate-50 p-3" aria-hidden="true">
        <div className="h-1.5 w-3/4 rounded bg-slate-200" />
        <div className="h-1.5 w-full rounded bg-slate-200" />
        <div className="h-1.5 w-5/6 rounded bg-slate-200" />
        <div className="h-1.5 w-2/3 rounded bg-slate-200" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-semibold">
        <span className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 py-1.5 text-slate-700">
          <RotateCcw className="h-3 w-3" /> Request revision
        </span>
        <span className="ft-approve inline-flex items-center justify-center gap-1 rounded-md bg-blue-900 py-1.5 text-white">
          <CheckCircle2 className="h-3 w-3" /> Approve
        </span>
      </div>
    </div>
  );
}

function NotificationView() {
  const notes = [
    { title: 'Anil Mehta uploaded Form 16', time: '2 min ago' },
    { title: 'Reminder sent to Patel Exports', time: '1 hr ago' },
    { title: 'Request due tomorrow · R. Iyer', time: 'Today' },
  ];
  return (
    <div className="space-y-2">
      {notes.map((n) => (
        <div key={n.title} className="ft-note flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-900">{n.title}</p>
            <p className="text-[11px] text-slate-500">{n.time}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ActivityView() {
  const log = [
    { who: 'CA Priya S.', what: 'approved Form 16 for Anil Mehta', time: '10:42' },
    { who: 'Anil Mehta', what: 'uploaded Form 16 via client portal', time: '10:31' },
    { who: 'CA Priya S.', what: 'previewed Balance Sheet · Patel Exports', time: '09:58' },
    { who: 'System', what: 'sent reminder for GST invoices · Sharma Traders', time: '09:00' },
  ];
  return (
    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {log.map((l) => (
        <div key={l.what} className="ft-log flex items-center gap-3 px-3 py-2.5 text-xs">
          <span className="w-10 shrink-0 font-mono text-[11px] text-slate-400">{l.time}</span>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-800" />
          <p className="min-w-0 truncate text-slate-600">
            <span className="font-medium text-slate-900">{l.who}</span> {l.what}
          </p>
        </div>
      ))}
    </div>
  );
}

/* ---------- Section ---------- */

export function FeaturesSection() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.set('.feature-tile', { y: 40, opacity: 0 });
      ScrollTrigger.batch('.feature-tile', {
        start: 'top 88%',
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, stagger: 0.12, ease: 'power3.out', clearProps: 'transform,opacity' }),
      });

      // Small "live" moments inside each tile when it comes into view.
      const inView = (trigger, fn) => ScrollTrigger.create({ trigger, start: 'top 80%', once: true, onEnter: fn });

      inView('.ft-files', () =>
        gsap.from('.ft-file', { x: 16, opacity: 0, duration: 0.5, stagger: 0.08, delay: 0.3, ease: 'power2.out' })
      );
      inView('.ft-requests', () =>
        gsap.from('.ft-progress', { scaleX: 0, duration: 1.2, delay: 0.4, ease: 'power2.out' })
      );
      inView('.ft-review', () =>
        gsap.fromTo('.ft-approve', { scale: 1 }, { scale: 1.06, duration: 0.25, yoyo: true, repeat: 1, delay: 0.9 })
      );
      inView('.ft-notes', () =>
        gsap.from('.ft-note', { y: -12, opacity: 0, duration: 0.5, stagger: 0.15, delay: 0.3, ease: 'power2.out' })
      );
      inView('.ft-activity', () =>
        gsap.from('.ft-log', { opacity: 0, y: 8, duration: 0.45, stagger: 0.1, delay: 0.3, ease: 'power2.out' })
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <section id="features" ref={sectionRef} className="bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Capabilities"
          title="Everything your practice needs to run on documents"
          subtitle="One workspace for client records, document collection, review and approval, replacing scattered chats, inboxes and pen drives."
        />

        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Tile
            className="ft-files md:col-span-4"
            title="Centralized document library"
            description="Every client's ITRs, GST returns, balance sheets and notices, organized by client, financial year and category."
          >
            <LibraryView />
          </Tile>
          <Tile
            className="ft-requests md:col-span-2"
            title="Document requests"
            description="Ask for exactly what you need with due dates and automatic email reminders."
          >
            <RequestView />
          </Tile>
          <Tile
            className="md:col-span-2"
            title="Client portal"
            description="Clients sign in to see shared files and upload what you've requested."
          >
            <PortalView />
          </Tile>
          <Tile
            className="ft-review md:col-span-2"
            title="Review and approval"
            description="Preview submissions, approve them into the library or ask for a revision."
          >
            <ReviewView />
          </Tile>
          <Tile
            className="ft-notes md:col-span-2"
            title="Notifications"
            description="In-app and email updates when documents are shared, requested or reviewed."
          >
            <NotificationView />
          </Tile>
          <Tile
            className="ft-activity md:col-span-6"
            title="Activity tracking"
            description="A firm-wide audit trail of logins, uploads, previews, downloads and reviews, so you always know who did what."
          >
            <ActivityView />
          </Tile>
        </div>
      </div>
    </section>
  );
}
