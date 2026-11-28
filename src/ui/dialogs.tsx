import { useEffect, useState } from 'preact/hooks';

/**
 * Globale Dialoge (Bestätigung) und Toasts als Promise-API,
 * damit Features keine eigene Overlay-Logik brauchen.
 * Kein <dialog>-Element (erst ab Safari 15.4).
 */

interface ConfirmRequest {
  id: number;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive: boolean;
  resolve: (ok: boolean) => void;
}

interface ToastItem {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  timeout: number;
}

let nextId = 1;
let confirms: ConfirmRequest[] = [];
let toasts: ToastItem[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function confirmDialog(opts: {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    confirms = [
      ...confirms,
      {
        id: nextId++,
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? 'OK',
        cancelLabel: opts.cancelLabel ?? 'Abbrechen',
        destructive: opts.destructive ?? false,
        resolve,
      },
    ];
    emit();
  });
}

export function toast(text: string, opts: { action?: ToastItem['action']; timeout?: number } = {}): void {
  const item: ToastItem = { id: nextId++, text, action: opts.action, timeout: opts.timeout ?? 3500 };
  toasts = [...toasts, item];
  emit();
  if (item.timeout > 0) setTimeout(() => dismissToast(item.id), item.timeout);
}

export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function DialogHost() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const s = () => setTick((t) => t + 1);
    subs.add(s);
    return () => {
      subs.delete(s);
    };
  }, []);

  const current = confirms[0];
  const close = (ok: boolean) => {
    if (!current) return;
    confirms = confirms.slice(1);
    current.resolve(ok);
    emit();
  };

  return (
    <>
      {current && (
        <div class="overlay dialog-overlay" style={{ alignItems: 'center' }} onClick={(e) => e.target === e.currentTarget && close(false)}>
          <div class="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-title">
            <div class="alert-body">
              <h2 id="alert-title">{current.title}</h2>
              {current.message && <p>{current.message}</p>}
            </div>
            <div class="alert-actions">
              <button type="button" onClick={() => close(false)}>
                {current.cancelLabel}
              </button>
              <button
                type="button"
                class={current.destructive ? 'destructive strong' : 'strong'}
                onClick={() => close(true)}
                data-testid="confirm-ok"
              >
                {current.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      <div class="toast-host" aria-live="polite">
        {toasts.map((t) => (
          <div class="toast" key={t.id} role="status">
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  dismissToast(t.id);
                  t.action?.run();
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
