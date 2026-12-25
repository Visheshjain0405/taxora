import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  Activity,
  CheckCircle2,
  FileText,
  FolderOpen,
  Inbox,
  LayoutDashboard,
  Search,
  Sparkles,
  UploadCloud,
  Users,
} from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

// Illustrative sample data (fictional firm and clients).
const NAV = [
  { icon: LayoutDashboard, label: 'Dashboard' },
  { icon: Users, label: 'Clients' },
  { icon: FolderOpen, label: 'Documents' },
  { icon: Inbox, label: 'Requests', badge: '3' },
  { icon: UploadCloud, label: 'Bulk upload', active: true },
  { icon: Activity, label: 'Activity' },
];

const STATS = [
  { label: 'Files uploaded', short: 'Uploaded', value: 100 },
  { label: 'Matched by Taxora AI', short: 'Matched', value: 96 },
  { label: 'Need your review', short: 'To review', value: 4, tone: 'text-amber-700' },
];

const ROWS = [
  { file: 'scan_0423.pdf', client: 'Sharma Traders', type: 'GST Return', year: 'FY 2025-26' },
  { file: 'IMG_20250612.jpg', client: 'Anil Mehta', type: 'Form 16', year: 'FY 2024-25' },
  { file: 'whatsapp_doc_17.pdf', client: 'Patel Exports', type: 'Balance Sheet', year: 'FY 2024-25' },
  { file: 'download (3).pdf', client: 'Sharma Traders?', type: 'ITR', year: 'AY 2025-26', review: true },
  { file: 'notice_final.pdf', client: 'R. Iyer', type: 'Tax Notice', year: 'AY 2025-26' },
  { file: 'bank_stmt_mar.pdf', client: 'Anil Mehta', type: 'Bank Statement', year: 'FY 2024-25' },
];

/** Realistic, static-looking product screen of the Taxora bulk-upload page. */
export function HeroProductMockup() {
  const ref = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !ref.current) return undefined;

    const ctx = gsap.context(() => {
      const statEls = gsap.utils.toArray('.pm-stat');
      const values = STATS.map(() => ({ n: 0 }));
      const tl = gsap.timeline({ delay: 0.9 });

      tl.from('.pm-row', { opacity: 0, y: 8, duration: 0.4, stagger: 0.07, ease: 'power2.out' })
        .set('.pm-result', { opacity: 0 }, 0)
        .set('.pm-reading', { opacity: 1 }, 0);

      STATS.forEach((s, i) => {
        tl.to(
          values[i],
          {
            n: s.value,
            duration: 1.4,
            ease: 'power2.out',
            onUpdate: () => {
              statEls[i].textContent = Math.round(values[i].n);
            },
          },
          0.3
        );
      });

      ROWS.forEach((_, i) => {
        const at = 0.7 + i * 0.22;
        tl.to(`.pm-row-${i} .pm-reading`, { opacity: 0, duration: 0.15 }, at).to(
          `.pm-row-${i} .pm-result`,
          { opacity: 1, duration: 0.3 },
          at + 0.05
        );
      });
    }, ref);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <div ref={ref} className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left">
      {/* Window bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </div>
        <p className="text-xs font-medium text-slate-500">Taxora · Sharma &amp; Associates</p>
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-900 text-[10px] font-semibold text-white">
          SA
        </span>
      </div>

      <div className="grid md:grid-cols-[210px_1fr]">
        {/* Sidebar */}
        <aside className="hidden border-r border-slate-200 bg-slate-50/60 p-3 md:block">
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-400">
            <Search className="h-3.5 w-3.5" />
            Search clients
          </div>
          <nav className="space-y-0.5">
            {NAV.map(({ icon: Icon, label, active, badge }) => (
              <div
                key={label}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] ${
                  active ? 'bg-white font-semibold text-slate-900 shadow-xs ring-1 ring-slate-200' : 'text-slate-600'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-blue-800' : 'text-slate-400'}`} strokeWidth={1.75} />
                {label}
                {badge && (
                  <span className="ml-auto rounded-md bg-slate-200 px-1.5 text-[10px] font-semibold text-slate-600">
                    {badge}
                  </span>
                )}
                {active && (
                  <span className="ml-auto rounded-md bg-blue-50 px-1.5 text-[10px] font-semibold text-blue-800">AI</span>
                )}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main */}
        <div className="min-w-0 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-400">Bulk upload · Batch #24</p>
              <h3 className="mt-0.5 text-lg font-semibold text-slate-900">Documents sorted by Taxora AI</h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve 96 documents
            </span>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            {STATS.map((s) => (
              <div key={s.label} className="rounded-lg border border-slate-200 px-3 py-2.5">
                <p className="truncate text-[11px] text-slate-500"><span className="sm:hidden">{s.short}</span><span className="hidden sm:inline">{s.label}</span></p>
                <p className={`pm-stat mt-0.5 text-xl font-semibold tabular-nums ${s.tone || 'text-slate-900'}`}>
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
            <div className="grid grid-cols-[1.4fr_1.2fr_1fr] gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500 sm:grid-cols-[1.4fr_1.1fr_1fr_0.9fr_1fr]">
              <span>File</span>
              <span>Client</span>
              <span className="hidden sm:block">Type</span>
              <span className="hidden sm:block">Year</span>
              <span>Status</span>
            </div>
            {ROWS.map((r, i) => (
              <div
                key={r.file}
                className={`pm-row pm-row-${i} grid grid-cols-[1.4fr_1.2fr_1fr] items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-xs last:border-b-0 sm:grid-cols-[1.4fr_1.1fr_1fr_0.9fr_1fr]`}
              >
                <span className="flex min-w-0 items-center gap-2 text-slate-600">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
                  <span className="truncate font-mono text-[11px]">{r.file}</span>
                </span>
                <span className={`truncate font-medium ${r.review ? 'text-amber-700' : 'text-slate-900'}`}>{r.client}</span>
                <span className="hidden truncate text-slate-600 sm:block">{r.type}</span>
                <span className="hidden text-slate-500 sm:block">{r.year}</span>
                <span className="relative">
                  <span className="pm-reading absolute inset-0 flex items-center gap-1 text-[11px] text-slate-400 opacity-0">
                    <Sparkles className="h-3 w-3" />
                    Reading…
                  </span>
                  <span
                    className={`pm-result inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      r.review ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {r.review ? 'Needs review' : 'Matched'}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
