import { useMemo, useRef, useState } from 'preact/hooks';
import type { Lebensmittel } from '../../domain/types';

/**
 * Lebensmittel-Eingabe mit Autovervollständigung aus den Stammdaten.
 * Unbekannte Namen können direkt als neues Lebensmittel angelegt werden.
 */
export function IngredientInput(props: {
  name: string;
  lebensmittel: Lebensmittel[];
  invalid?: boolean;
  onPick: (lm: Lebensmittel) => void;
  onInput: (name: string) => void;
  onCreate: (name: string) => void;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const q = props.name.trim().toLocaleLowerCase('de');
  const treffer = useMemo(() => {
    if (!q) return props.lebensmittel.slice(0, 8);
    const starts: Lebensmittel[] = [];
    const contains: Lebensmittel[] = [];
    for (const l of props.lebensmittel) {
      const n = l.name.toLocaleLowerCase('de');
      if (n.startsWith(q)) starts.push(l);
      else if (n.includes(q)) contains.push(l);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [q, props.lebensmittel]);
  const exakt = props.lebensmittel.some((l) => l.name.toLocaleLowerCase('de') === q);
  const optionen: ({ type: 'lm'; lm: Lebensmittel } | { type: 'neu' })[] = [
    ...treffer.map((lm) => ({ type: 'lm' as const, lm })),
    ...(q && !exakt ? [{ type: 'neu' as const }] : []),
  ];

  const choose = (i: number) => {
    const o = optionen[i];
    if (!o) return;
    if (o.type === 'lm') props.onPick(o.lm);
    else props.onCreate(props.name.trim());
    setOpen(false);
  };

  return (
    <div class="autocomplete">
      <input
        class={`input ${props.invalid ? 'input-invalid' : ''}`}
        type="text"
        value={props.name}
        placeholder="Lebensmittel"
        aria-label="Lebensmittel"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="sentences"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        data-testid={props.testId}
        onFocus={() => {
          clearTimeout(blurTimer.current);
          setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setOpen(false), 150);
        }}
        onInput={(e) => {
          props.onInput((e.currentTarget as HTMLInputElement).value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(optionen.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && optionen.length > 0) {
            e.preventDefault();
            choose(active);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && optionen.length > 0 && (
        <ul class="autocomplete-list" role="listbox">
          {optionen.map((o, i) => (
            <li key={o.type === 'lm' ? o.lm.id : '__neu'}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                class={o.type === 'neu' ? 'new' : ''}
                // mousedown statt click, damit der Blur des Inputs nicht zuerst schließt
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
              >
                {o.type === 'lm' ? (
                  <>
                    {o.lm.name} <span class="muted small">· {o.lm.kategorie}</span>
                  </>
                ) : (
                  <>+ „{props.name.trim()}“ neu anlegen</>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
