import { RotateCcw, X } from 'lucide-react';

export function ChatbotHeader({ onReset, onClose }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3.5 text-white">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 ring-1 ring-white/10">
          <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 6h16v3.5h-6V19h-4V9.5H4V6z" fill="#3B82F6" />
          </svg>
        </div>
        <div className="leading-tight">
          <h2 className="font-display text-sm font-bold tracking-tight text-white">
            Taxora Assistant
          </h2>
          <p className="text-[11px] text-slate-300">Quick answers for CA firms</p>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset conversation"
          title="Reset conversation"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          title="Close chat"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
