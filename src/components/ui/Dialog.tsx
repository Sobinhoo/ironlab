import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Props = {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'center' | 'sheet';
  /** Ação extra no cabeçalho, ao lado do botão de fechar. */
  headerAction?: ReactNode;
};

/**
 * Diálogo modal nativo (<dialog>): foco preso, Esc fecha e o fundo fica inerte.
 * Montar somente quando aberto.
 */
export default function Dialog({
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  variant = 'center',
  headerAction,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${size}${variant === 'sheet' ? ' dialog--sheet' : ''}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog__surface">
        <header className="dialog__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {headerAction}
            <button type="button" className="icon-btn" aria-label="Fechar" title="Fechar (Esc)" onClick={onClose}>
              <X />
            </button>
          </div>
        </header>
        <div className="dialog__body">{children}</div>
        {footer && <footer className="dialog__footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
