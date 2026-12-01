import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { normalizeSearch } from '../../lib/format';

export type Command = {
  id: string;
  title: string;
  group: string;
  keywords?: string;
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
  run: () => void;
};

type Props = {
  commands: Command[];
  onClose: () => void;
};

function score(command: Command, tokens: string[], raw: string): number {
  if (!tokens.length) return 1;
  const title = normalizeSearch(command.title);
  const haystack = `${title} ${normalizeSearch(command.group)} ${normalizeSearch(command.keywords ?? '')}`;
  if (!tokens.every((token) => haystack.includes(token))) return 0;
  if (title.startsWith(raw)) return 3;
  if (title.includes(raw)) return 2;
  return 1;
}

export default function CommandPalette({ commands, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const results = useMemo(() => {
    const raw = normalizeSearch(query);
    const tokens = raw.split(/\s+/).filter(Boolean);
    return commands
      .filter((command) => !command.disabled)
      .map((command, index) => ({ command, index, score: score(command, tokens, raw) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, 60)
      .map((entry) => entry.command);
  }, [commands, query]);

  const current = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  function execute(command: Command | undefined) {
    if (!command) return;
    onClose();
    // Executa depois de fechar, para que diálogos abertos pelo comando fiquem por cima.
    window.setTimeout(command.run, 0);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current + 1) % Math.max(1, results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current - 1 + results.length) % Math.max(1, results.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      execute(results[current]);
    }
  }

  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="Paleta de comandos"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="palette__surface">
        <div className="palette__search">
          <Search aria-hidden="true" />
          <input
            autoFocus
            value={query}
            placeholder="Buscar comandos, componentes ou projetos"
            aria-label="Buscar comandos"
            aria-controls="palette-results"
            aria-activedescendant={results[current] ? `cmd-${results[current].id}` : undefined}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <kbd className="kbd">Esc</kbd>
        </div>
        <ul className="palette__list" id="palette-results" role="listbox" ref={listRef}>
          {results.length === 0 && <li className="palette__empty">Nada encontrado para “{query}”.</li>}
          {results.map((command, index) => {
            const header = index === 0 || results[index - 1].group !== command.group ? command.group : null;
            return (
              <li key={command.id} role="presentation">
                {header && !query && <div className="palette__group">{header}</div>}
                <div
                  id={`cmd-${command.id}`}
                  role="option"
                  aria-selected={index === current}
                  data-index={index}
                  className="palette__item"
                  onMouseMove={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => execute(command)}
                >
                  <span className="palette__icon">{command.icon}</span>
                  <span className="palette__title">{command.title}</span>
                  {query && <span className="palette__meta">{command.group}</span>}
                  {command.hint && <span className="palette__hint">{command.hint}</span>}
                  {index === current && <CornerDownLeft className="palette__enter" aria-hidden="true" />}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
