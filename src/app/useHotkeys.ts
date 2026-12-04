import { useEffect, useRef } from 'react';

export type HotkeyHandlers = {
  palette: () => void;
  save: () => void;
  undo: () => void;
  redo: () => void;
  remove: () => void;
  fit: () => void;
  /** Tecla numérica (0–9) pressionada fora de campos de texto. */
  view: (key: string) => void;
  help: () => void;
  escape: () => void;
};

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Atalhos globais. Teclas simples só valem fora de campos de texto e diálogos. */
export function useHotkeys(handlers: HotkeyHandlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const h = ref.current;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const inDialog = document.querySelector('dialog[open]') !== null;

      if (mod && key === 'k') {
        event.preventDefault();
        if (!inDialog) h.palette();
        return;
      }
      if (mod && key === 's') {
        event.preventDefault();
        h.save();
        return;
      }
      if (inDialog || isTyping(event.target)) return;
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) h.redo();
        else h.undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        h.redo();
        return;
      }
      if (mod || event.altKey) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        h.remove();
      } else if (key === 'f') {
        h.fit();
      } else if (/^[0-9]$/.test(event.key)) {
        h.view(event.key);
      } else if (event.key === '?') {
        h.help();
      } else if (event.key === 'Escape') {
        h.escape();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
