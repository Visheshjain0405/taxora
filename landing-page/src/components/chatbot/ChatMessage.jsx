import { ArrowDownRight } from 'lucide-react';

export function ChatMessage({ message, onNavigateToSection }) {
  const isUser = message.sender === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap ${
          isUser
            ? 'rounded-br-sm bg-blue-600 text-white shadow-xs'
            : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700 shadow-xs'
        }`}
      >
        <p>{message.text}</p>

        {!isUser && message.cta && (
          <button
            type="button"
            onClick={() => onNavigateToSection(message.cta.targetId)}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span>{message.cta.label}</span>
            <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
