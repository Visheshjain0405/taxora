import { useEffect, useRef, useState } from 'react';

export function Dropdown({
  trigger,
  children,
  align = 'right',
  widthClass = 'w-60',
  closeOnSelect = true,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <div onClick={() => setOpen((prev) => !prev)}>{trigger}</div>

      {open && (
        <div
          onClick={() => {
            if (closeOnSelect) setOpen(false);
          }}
          className={`absolute z-40 mt-2 ${widthClass} ${
            align === 'right' ? 'right-0' : 'left-0'
          } rounded-2xl border border-slate-200/90 bg-white py-1.5 shadow-lg ring-1 ring-slate-900/5`}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}
