export function QuickReplies({ options, onSelect }) {
  if (!options || options.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Suggested questions">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onSelect(option)}
          className="rounded-full border border-blue-200 bg-blue-50/70 px-3 py-1 text-left text-xs font-medium text-blue-700 transition hover:border-blue-300 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
