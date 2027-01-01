import { useEffect, useMemo, useRef, useState } from 'react';

export interface CommandPaletteAction {
  id: string;
  label: string;
  hint?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  enabled: boolean;
  actions: readonly CommandPaletteAction[];
}

export function CommandPalette({ enabled, actions }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (action) =>
        action.label.toLowerCase().includes(q) || (action.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [actions, query]);

  useEffect(() => {
    if (!enabled) {
      setOpen(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
        setQuery('');
        setActiveIndex(0);
      } else if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  if (!enabled || !open) return null;

  const runAction = (action: CommandPaletteAction | undefined) => {
    if (!action) return;
    setOpen(false);
    setQuery('');
    action.onSelect();
  };

  return (
    <div
      className="cmd-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        className="cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Admin command palette"
      >
        <input
          ref={inputRef}
          type="search"
          className="cmd-input"
          placeholder="Jump to panel or action… (Esc to close)"
          aria-label="Search admin commands"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => Math.max(0, prev - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              runAction(filtered[activeIndex]);
            }
          }}
        />
        <ul className="cmd-list" role="listbox" aria-label="Matching commands">
          {filtered.length === 0 ? (
            <li className="cmd-empty" role="option" aria-selected="false">
              No matching command for “{query}”.
            </li>
          ) : (
            filtered.map((action, index) => (
              <li
                key={action.id}
                role="option"
                aria-selected={index === activeIndex}
                className={index === activeIndex ? 'cmd-item active' : 'cmd-item'}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runAction(action)}
              >
                <span>{action.label}</span>
                {action.hint ? <span className="cmd-hint">{action.hint}</span> : null}
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
