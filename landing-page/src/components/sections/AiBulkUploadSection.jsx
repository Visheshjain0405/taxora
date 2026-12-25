import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CheckCircle2, Folder, ScanSearch, Sparkles, UploadCloud, UserCheck } from 'lucide-react';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { NO_PIN_QUERY, PIN_QUERY } from '../../lib/breakpoints';

gsap.registerPlugin(ScrollTrigger);

const TOTAL = 100;

const STEPS = [
  {
    icon: UploadCloud,
    title: 'Drop hundreds of files at once',
    body: 'Upload up to 500 PDFs and images in a single batch: scans, downloads, forwarded chat files, anything.',
  },
  {
    icon: ScanSearch,
    title: 'Taxora AI reads every document',
    body: 'It works out the client, the document type and the financial year from the document itself.',
  },
  {
    icon: UserCheck,
    title: 'You review, approve, done',
    body: "Check the suggestions, fix anything in a click, and approve. Each file lands in the right client's folder.",
  },
];

// Illustrative clients and document labels for the animation.
const FOLDERS = [
  { name: 'Sharma Traders', share: 0.32 },
  { name: 'Anil Mehta', share: 0.22 },
  { name: 'Patel Exports', share: 0.27 },
  { name: 'R. Iyer', share: 0.19 },
];

const DOCS = [
  'Form 16', 'GSTR-3B', 'ITR-V', 'Bank Stmt', 'Invoice', '26AS', 'Balance Sheet', 'TDS Cert',
  'P&L', 'Tax Notice', 'GSTR-1', 'Audit Report', 'Form 16A', 'Rent Receipt', 'Ledger', 'Challan',
];

// Vertical layout of the stage (px): pile → scanner → folders.
const PILE_Y = 36;
const SCAN_Y = 214;
const FOLDER_Y = 400;

function seeded(i, spread) {
  const r = Math.sin(i * 12.9898) * 43758.5453;
  return ((r - Math.floor(r)) * 2 - 1) * spread;
}

export function AiBulkUploadSection() {
  const sectionRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      const root = sectionRef.current;
      const stage = root.querySelector('.ai-stage');
      const docs = gsap.utils.toArray('.ai-doc');
      const countEl = root.querySelector('.ai-count');
      const folderCountEls = gsap.utils.toArray('.ai-folder-count');
      const stepEls = gsap.utils.toArray('.ai-step');
      const w = () => stage.clientWidth;
      const folderX = (k) => w() * (0.125 + 0.25 * k) - w() / 2;

      const render = (progress) => {
        const n = Math.round(progress * TOTAL);
        countEl.textContent = n;
        folderCountEls.forEach((el, k) => {
          el.textContent = Math.round(FOLDERS[k].share * n);
        });
        const active = progress < 0.12 ? 0 : progress < 0.85 ? 1 : 2;
        stepEls.forEach((el, i) => el.classList.toggle('ai-step-active', i === active));
      };

      const build = (pin) => {
        gsap.set(docs, {
          x: (i) => seeded(i, 46),
          y: (i) => PILE_Y + seeded(i + 7, 10),
          rotate: (i) => seeded(i + 3, 14),
          opacity: 1,
          scale: 1,
        });
        gsap.set('.ai-doc-tag', { opacity: 0, y: 4 });
        gsap.set('.ai-approved', { opacity: 0, y: 6 });

        const tl = gsap.timeline({
          defaults: { ease: 'power2.inOut' },
          scrollTrigger: {
            trigger: pin ? '.ai-pin' : '.ai-stage',
            start: pin ? 'top top' : 'top 75%',
            end: pin ? '+=220%' : 'bottom 20%',
            pin: pin ? '.ai-pin' : false,
            scrub: 0.6,
            invalidateOnRefresh: true,
            onUpdate: (self) => render(self.progress),
          },
        });

        tl.to('.ai-drop', { borderColor: 'rgba(35,64,111,0.45)', duration: 0.3 }, 0);

        docs.forEach((doc, i) => {
          const k = i % FOLDERS.length;
          const t = 0.2 + i * 0.22;
          tl.to(doc, { x: 0, y: SCAN_Y - 36, rotate: 0, duration: 0.5 }, t)
            .to(doc.querySelector('.ai-doc-tag'), { opacity: 1, y: 0, duration: 0.15 }, t + 0.42)
            .to(doc, { x: () => folderX(k), y: FOLDER_Y, scale: 0.45, opacity: 0, duration: 0.55, ease: 'power2.in' }, t + 0.65)
            .to(`.ai-folder-${k}`, { scale: 1.08, duration: 0.1, yoyo: true, repeat: 1 }, t + 1.1);
        });

        tl.to('.ai-approved', { opacity: 1, y: 0, duration: 0.4, ease: 'back.out(2)' })
          .to({}, { duration: 0.3 });
      };

      const mm = gsap.matchMedia();
      mm.add(PIN_QUERY, () => build(true));
      mm.add(NO_PIN_QUERY, () => build(false));
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <section
      id="ai"
      ref={sectionRef}
      className="relative overflow-hidden border-b border-slate-100 bg-slate-50"
    >
      <div className="ai-pin flex flex-col justify-center py-20 sm:py-28 pin:h-screen pin:py-0 pin:pt-16">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Copy */}
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-800">
              <Sparkles className="h-3.5 w-3.5" />
              Taxora AI · Bulk Upload
            </p>
            <h2 className="mt-5 font-display text-3xl leading-[1.12] text-slate-900 sm:text-4xl">
              Upload 100 documents. <span className="text-accent">Taxora AI files them for you.</span>
            </h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">
              No more opening files one by one to rename and sort them. Drop the whole pile and get
              every document matched to the right client folder.
            </p>

            <ol className="mt-8 space-y-3">
              {STEPS.map(({ icon: Icon, title, body }, i) => (
                <li
                  key={title}
                  className={`ai-step group flex gap-4 rounded-2xl border border-transparent p-3.5 transition-all duration-300 [&.ai-step-active]:bg-white [&.ai-step-active]:border-slate-200 [&.ai-step-active]:shadow-sm ${
                    prefersReducedMotion || i === 0 ? 'ai-step-active' : ''
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition-colors duration-300 group-[.ai-step-active]:bg-blue-900 group-[.ai-step-active]:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[15px] font-semibold text-slate-900">{title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Animated stage */}
          <div className="lg:col-span-7">
            <div className="relative rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">
                  <span className="ai-count text-2xl font-semibold tabular-nums text-blue-900">{TOTAL}</span>
                  <span className="text-slate-400"> / {TOTAL}</span> documents filed
                </p>
                <span className="ai-approved inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Ready for your approval
                </span>
              </div>

              <div className="ai-stage relative h-[500px] overflow-hidden">
                {/* Drop zone */}
                <div className="ai-drop absolute inset-x-[12%] top-0 flex h-[150px] items-end justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 pb-2">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {TOTAL} unsorted files dropped here
                  </span>
                </div>

                {/* AI scanner */}
                <div className="absolute inset-x-0" style={{ top: SCAN_Y + 34 }}>
                  <div className="relative h-px bg-slate-300">
                  </div>
                  <div className="absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700">
                    <Sparkles className="mr-1 inline h-3 w-3 text-blue-800" />
                    Taxora AI: client · type · year
                  </div>
                </div>

                {/* Client folders */}
                <div className="absolute inset-x-0 grid grid-cols-4 gap-2 sm:gap-3" style={{ top: FOLDER_Y - 20 }}>
                  {FOLDERS.map((f, k) => (
                    <div
                      key={f.name}
                      className={`ai-folder-${k} rounded-xl bg-blue-950 px-2 py-3 text-center text-white`}
                    >
                      <Folder className="mx-auto h-6 w-6 text-blue-300" />
                      <p className="mt-1.5 truncate text-[10px] font-medium text-slate-300 sm:text-xs">{f.name}</p>
                      <p className="ai-folder-count text-lg font-semibold tabular-nums">
                        {Math.round(f.share * TOTAL)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Flying documents */}
                {!prefersReducedMotion &&
                  DOCS.map((label, i) => (
                    <div
                      key={label}
                      className="ai-doc absolute left-1/2 top-0 -ml-8 flex h-[76px] w-16 flex-col rounded-lg border border-slate-200 bg-white p-1.5 shadow-md"
                      style={{ zIndex: DOCS.length - i }}
                      aria-hidden="true"
                    >
                      <span className="h-1 w-8 rounded bg-slate-300" />
                      <span className="mt-1 h-1 w-10 rounded bg-slate-200" />
                      <span className="mt-1 h-1 w-6 rounded bg-slate-200" />
                      <span className="mt-1 h-1 w-9 rounded bg-slate-200" />
                      <span className="ai-doc-tag mt-auto truncate rounded bg-blue-900 px-1 py-0.5 text-center text-[8px] font-bold text-white">
                        {label}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">
              Illustration. Taxora AI suggests; nothing is filed until you approve.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
