import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import Dialog from './Dialog';
import { ConfirmContext, ToastContext, type ConfirmOptions, type ToastInput } from './feedbackContext';

/* ================================================================ toasts */

type ToastItem = ToastInput & { id: number };

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timeout = window.setTimeout(
      () => onDismiss(toast.id),
      toast.durationMs ?? (toast.action ? 8000 : 4500)
    );
    return () => window.clearTimeout(timeout);
  }, [toast, onDismiss]);

  return (
    <div className={`toast toast--${toast.tone ?? 'neutral'}`} role={toast.tone === 'danger' ? 'alert' : 'status'}>
      <div className="toast__body">
        <div className="toast__title">{toast.title}</div>
        {toast.description && <div className="toast__text">{toast.description}</div>}
      </div>
      {toast.action && (
        <button
          type="button"
          className="toast__action"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="icon-btn icon-btn--sm" aria-label="Dispensar" onClick={() => onDismiss(toast.id)}>
        <X />
      </button>
    </div>
  );
}

/* =============================================================== confirmar */

type PendingConfirm = ConfirmOptions & { resolve: (value: boolean) => void };

function ConfirmDialog({ pending, onDone }: { pending: PendingConfirm; onDone: (value: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const matches = !pending.requireText || typed.trim() === pending.requireText.trim();
  return (
    <Dialog
      title={pending.title}
      description={pending.description}
      size="sm"
      onClose={() => onDone(false)}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={() => onDone(false)}>
            {pending.cancelLabel ?? 'Cancelar'}
          </button>
          <button
            type="button"
            className={pending.tone === 'danger' ? 'btn btn--danger-solid' : 'btn btn--primary'}
            disabled={!matches}
            onClick={() => onDone(true)}
            autoFocus={!pending.requireText}
          >
            {pending.confirmLabel ?? 'Confirmar'}
          </button>
        </>
      }
    >
      {pending.requireText && (
        <label className="field">
          <span className="field__label">
            Digite <strong style={{ color: 'var(--c-text)' }}>{pending.requireText}</strong> para confirmar
          </span>
          <input
            className="input"
            value={typed}
            autoFocus
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches) onDone(true);
            }}
          />
        </label>
      )}
    </Dialog>
  );
}

/* =============================================================== provider */

/** Toasts e confirmações para todo o app (inclusive telas de login). */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const nextId = useRef(1);
  const regionRef = useRef<HTMLDivElement>(null);

  // A região usa a Popover API para ficar na camada superior, acima de
  // diálogos modais abertos; reabrir a traz de volta ao topo da pilha.
  useEffect(() => {
    const region = regionRef.current;
    if (!region || typeof region.showPopover !== 'function') return;
    try {
      if (region.matches(':popover-open')) region.hidePopover();
      if (toasts.length) region.showPopover();
    } catch {
      /* navegador sem suporte: a região continua visível em position: fixed */
    }
  }, [toasts]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-3), { ...input, id }]);
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    []
  );

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        {pending && (
          <ConfirmDialog
            key={pending.title}
            pending={pending}
            onDone={(value) => {
              pending.resolve(value);
              setPending(null);
            }}
          />
        )}
        <div ref={regionRef} className="toast-region" popover="manual" aria-live="polite">
          {toasts.map((item) => (
            <ToastView key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
