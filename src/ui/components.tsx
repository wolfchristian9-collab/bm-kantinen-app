import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { formatNumber, parseNumber } from '../domain/units';
import { IconChevronLeft, IconClose, IconMinus, IconPlus, IconSearch } from './icons';

/** Seite mit iOS-artiger Navigationsleiste und eigenem Scroll-Bereich. */
export function Page(props: {
  title: string;
  back?: { label?: string; onClick: () => void };
  actions?: ComponentChildren;
  extra?: ComponentChildren;
  narrow?: boolean;
  class?: string;
  children: ComponentChildren;
}) {
  return (
    <div class={`scroll ${props.class ?? ''}`}>
      <header class="page-header">
        <div class="page-header-row">
          {props.back && (
            <button type="button" class="btn btn-plain" onClick={props.back.onClick} aria-label={props.back.label ?? 'Zurück'}>
              <IconChevronLeft />
              <span>{props.back.label ?? 'Zurück'}</span>
            </button>
          )}
          <h1>{props.title}</h1>
          {props.actions && <div class="header-actions">{props.actions}</div>}
        </div>
        {props.extra && <div class="page-header-extra">{props.extra}</div>}
      </header>
      <div class={`page-body ${props.narrow ? 'narrow' : ''}`}>{props.children}</div>
    </div>
  );
}

/** Bottom-Sheet (iPhone) bzw. zentriertes Modal (iPad). */
export function Sheet(props: {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
  headerAction?: ComponentChildren;
  testId?: string;
}) {
  const { onClose } = props;
  const overlayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // iPhone: Die Bildschirmtastatur verkleinert nur den sichtbaren Bereich. Das Sheet wird daran ausgerichtet,
  // damit die Bestätigen-Schaltfläche unten nicht hinter der Tastatur verschwindet.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = overlayRef.current;
    if (!vv || !el) return;
    const update = () => {
      const tastatur = window.innerHeight - vv.height > 80;
      el.classList.toggle('keyboard-open', tastatur);
      el.style.top = tastatur ? `${vv.offsetTop}px` : '';
      el.style.height = tastatur ? `${vv.height}px` : '';
      el.style.bottom = tastatur ? 'auto' : '';
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  // Als Portal direkt in <body>: Innerhalb des scrollenden Seitenbereichs lag das Sheet auf dem iPhone
  // unter der Tab-Leiste, die dann die unteren Schaltflächen (z. B. „Entfernen“) verdeckte.
  return createPortal(
    <div class="overlay" ref={overlayRef} onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={props.title} data-testid={props.testId}>
        <div class="sheet-header">
          <h2>{props.title}</h2>
          {props.headerAction}
          <button type="button" class="btn icon-btn" onClick={props.onClose} aria-label="Schließen">
            <IconClose />
          </button>
        </div>
        <div class="sheet-body">{props.children}</div>
        {props.footer && <div class="sheet-footer">{props.footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState(props: { icon: JSX.Element; title: string; text?: string; action?: ComponentChildren }) {
  return (
    <div class="empty">
      {props.icon}
      <h2>{props.title}</h2>
      {props.text && <p style={{ margin: 0, maxWidth: '34em' }}>{props.text}</p>}
      {props.action}
    </div>
  );
}

/** Zahleneingabe mit +/− (Personen, Portionen). Direkt editierbar, numerische Tastatur. */
export function Stepper(props: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  small?: boolean;
  testId?: string;
}) {
  const min = props.min ?? 1;
  const max = props.max ?? 9999;
  const step = props.step ?? 1;
  const [text, setText] = useState(String(props.value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(props.value));
  }, [props.value]);

  const commit = (v: number) => {
    const c = Math.min(max, Math.max(min, Math.round(v)));
    setText(String(c));
    if (c !== props.value) props.onChange(c);
  };

  const bump = (dir: 1 | -1) => {
    // größere Schritte bei großen Zahlen
    const s = props.value >= 100 ? 10 * step : props.value >= 20 ? 5 * step : step;
    const next = dir === 1 ? Math.floor(props.value / s) * s + s : Math.ceil(props.value / s) * s - s;
    commit(next);
  };

  return (
    <div class={`stepper ${props.small ? 'small' : ''}`} role="group" aria-label={props.label}>
      <button type="button" onClick={() => bump(-1)} aria-label={`${props.label} verringern`} disabled={props.value <= min}>
        <IconMinus width={20} height={20} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={text}
        aria-label={props.label}
        data-testid={props.testId}
        onFocus={(e) => {
          focused.current = true;
          (e.currentTarget as HTMLInputElement).select();
        }}
        onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        onBlur={() => {
          focused.current = false;
          const n = parseNumber(text);
          if (Number.isFinite(n)) commit(n);
          else setText(String(props.value));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
        }}
      />
      <button type="button" onClick={() => bump(1)} aria-label={`${props.label} erhöhen`} disabled={props.value >= max}>
        <IconPlus width={20} height={20} />
      </button>
    </div>
  );
}

/** Dezimal-Eingabe (deutsches Format), z. B. für Mengen. */
export function DecimalInput(props: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  label: string;
  placeholder?: string;
  invalid?: boolean;
  class?: string;
  testId?: string;
}) {
  const fmt = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? '' : formatNumber(v, 3).replace(/\./g, ''));
  const [text, setText] = useState(fmt(props.value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(props.value));
  }, [props.value]);
  return (
    <input
      class={`input ${props.invalid ? 'input-invalid' : ''} ${props.class ?? ''}`}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      placeholder={props.placeholder}
      aria-label={props.label}
      data-testid={props.testId}
      onFocus={() => (focused.current = true)}
      onInput={(e) => {
        const t = (e.currentTarget as HTMLInputElement).value;
        setText(t);
        const n = parseNumber(t);
        props.onChange(Number.isFinite(n) ? n : undefined);
      }}
      onBlur={() => {
        focused.current = false;
        setText(fmt(props.value));
      }}
    />
  );
}

export function SearchField(props: { value: string; onInput: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (props.autoFocus) ref.current?.focus();
  }, [props.autoFocus]);
  return (
    <div class="search">
      <IconSearch />
      <input
        ref={ref}
        class="input"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        value={props.value}
        placeholder={props.placeholder}
        aria-label={props.placeholder}
        onInput={(e) => props.onInput((e.currentTarget as HTMLInputElement).value)}
      />
    </div>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label class="toggle">
      <input
        type="checkbox"
        role="switch"
        checked={props.checked}
        aria-label={props.label}
        onChange={(e) => props.onChange((e.currentTarget as HTMLInputElement).checked)}
      />
      <span />
    </label>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="segmented" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === props.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner() {
  return <div class="spinner" role="progressbar" aria-label="Lädt" />;
}
