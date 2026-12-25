/**
 * Splits text into individually animatable words. Screen readers get the
 * plain text through the parent's aria-label; the split copy is hidden.
 *
 * mask=true wraps each word in a clip box so it can slide up into view.
 */
export function SplitWords({ text, wordClassName = '', mask = true, highlight = [] }) {
  const words = text.split(' ');
  return (
    <span aria-hidden="true">
      {words.map((word, i) => {
        const isHighlighted = highlight.includes(i);
        const inner = (
          <span className={`${wordClassName} ${isHighlighted ? 'text-accent' : ''}`}>{word}</span>
        );
        return (
          <span key={`${word}-${i}`}>
            {mask ? <span className="word-mask">{inner}</span> : inner}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </span>
  );
}
