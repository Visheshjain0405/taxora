import { useEffect, useId, useRef, useState } from 'react';
import { Search, X, ChevronDown, Building2, Check, Loader2, Users } from 'lucide-react';
import { clientService } from '../../services/clientService';

const SEARCH_LIMIT = 15;

export function SearchableClientSelect({
  value = '',
  selectedClient = null,
  onChange,
  disabled = false,
  error = '',
  placeholder = 'Search client by name, email, phone, company, or ID...',
}) {
  const listboxId = useId();
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const requestSeqRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [resolvedClient, setResolvedClient] = useState(selectedClient);

  // Sync external selectedClient prop
  useEffect(() => {
    if (selectedClient) {
      setResolvedClient(selectedClient);
      return;
    }
    if (!value) {
      setResolvedClient(null);
      return;
    }
    if (resolvedClient?.id === value) return;

    let active = true;
    clientService
      .getClientById(value)
      .then((res) => {
        if (active && res.client) setResolvedClient(res.client);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, selectedClient, resolvedClient?.id]);

  // Debounce search query (300ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === debouncedQuery) return;
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, debouncedQuery]);

  // Server-side search when open
  useEffect(() => {
    if (!open || disabled) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setFetchError('');

    clientService
      .getClients(
        {
          page: 1,
          limit: SEARCH_LIMIT,
          search: debouncedQuery,
          status: 'ACTIVE',
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        const list = res.clients || [];
        setResults(list);
        setHighlightedIndex(list.length > 0 ? 0 : -1);
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        if (seq !== requestSeqRef.current) return;
        setFetchError(err.message || 'Failed to search clients.');
        setResults([]);
      })
      .finally(() => {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open, disabled, debouncedQuery]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleSelect = (client) => {
    setResolvedClient(client);
    setQuery('');
    setDebouncedQuery('');
    setOpen(false);
    onChange?.(client.id, client);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    if (disabled) return;
    setResolvedClient(null);
    setQuery('');
    setDebouncedQuery('');
    onChange?.('', null);
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      return;
    }

    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (results.length === 0 ? -1 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        results.length === 0 ? -1 : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && results[highlightedIndex]) {
        e.preventDefault();
        handleSelect(results[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  // Display locked / selected card when a client is chosen and dropdown is closed
  if (resolvedClient && (!open || disabled)) {
    return (
      <div
        ref={containerRef}
        className={`mt-1 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 transition ${
          disabled
            ? 'border-slate-200 bg-slate-50 text-slate-700'
            : error
            ? 'border-rose-300 bg-white'
            : 'border-slate-200 bg-white hover:border-blue-400 cursor-pointer'
        }`}
        onClick={() => {
          if (!disabled) {
            setOpen(true);
            setTimeout(() => inputRef.current?.focus(), 0);
          }
        }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-slate-900">
              {resolvedClient.fullName}
            </span>
            {resolvedClient.clientId && (
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {resolvedClient.clientId}
              </span>
            )}
          </div>
          <p className="truncate text-xs text-slate-500">
            {resolvedClient.email}
            {resolvedClient.companyName ? ` · ${resolvedClient.companyName}` : ''}
          </p>
        </div>

        {!disabled && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Clear selected client"
              title="Change client"
            >
              <X className="h-4 w-4" />
            </button>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative mt-1">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          disabled={disabled}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full rounded-xl border bg-white py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
          }`}
        />
        <div className="absolute top-1/2 right-3 -translate-y-1/2">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              aria-label="Clear search text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </div>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 shadow-lg ring-1 ring-slate-900/5"
        >
          {loading && results.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-4 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Searching active clients...
            </div>
          ) : fetchError ? (
            <div className="px-4 py-4 text-center text-xs text-rose-600">{fetchError}</div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-6 text-center">
              <Users className="h-5 w-5 text-slate-300" />
              <p className="mt-1.5 text-xs font-semibold text-slate-700">
                No active clients match {debouncedQuery ? `"${debouncedQuery}"` : 'your search'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Try searching by name, email, phone, company, or Client ID.
              </p>
            </div>
          ) : (
            results.map((client, idx) => {
              const isSelected = client.id === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={client.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelect(client)}
                  className={`flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                    isHighlighted ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {client.fullName}
                      </span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {client.clientId}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{client.email}</p>
                    {client.companyName && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-400">
                        <Building2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{client.companyName}</span>
                      </p>
                    )}
                  </div>
                  {isSelected && <Check className="mt-1 h-4 w-4 shrink-0 text-blue-600" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
