import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Imprime o documento (o "Salvar como PDF" é escolhido na janela de impressão).
 * Durante a impressão, só a cópia em `.print-root` aparece no papel.
 */
export function usePrint(): { printing: boolean; print: () => void; portal: (doc: ReactNode) => ReactNode } {
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printing) return;
    // Espera o portal e a imagem do logo entrarem na página antes de abrir a impressão.
    const timer = window.setTimeout(() => {
      const done = () => setPrinting(false);
      window.addEventListener('afterprint', done, { once: true });
      window.print();
      // Alguns navegadores não disparam afterprint; window.print() já bloqueou até aqui.
      window.setTimeout(done, 500);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [printing]);

  return {
    printing,
    print: () => setPrinting(true),
    portal: (doc) => (printing ? createPortal(<div className="print-root">{doc}</div>, document.body) : null),
  };
}
