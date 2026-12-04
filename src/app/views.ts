/**
 * Áreas do IRONLab: ordem no trilho, atalho de teclado e agrupamento.
 * Os atalhos são fixos por área (não pela posição), para não mudarem quando
 * novas áreas entram.
 */
import type { ViewId } from './types';

export type ViewGroup = 'robot' | 'team' | 'docs';

export type ViewMeta = {
  id: ViewId;
  label: string;
  /** Tecla de atalho (0–9). */
  key: string;
  group: ViewGroup;
  /** Aparece direto na barra inferior do celular; as demais ficam em "Mais". */
  primaryOnMobile?: boolean;
};

export const VIEW_META: ViewMeta[] = [
  { id: 'map', label: 'Mapa', key: '1', group: 'robot', primaryOnMobile: true },
  { id: 'ports', label: 'Portas', key: '2', group: 'robot', primaryOnMobile: true },
  { id: 'telemetry', label: 'Telemetria', key: '3', group: 'robot', primaryOnMobile: true },
  { id: 'sessions', label: 'Sessões', key: '4', group: 'robot' },
  { id: 'maintenance', label: 'Manutenção', key: '5', group: 'robot', primaryOnMobile: true },
  { id: 'tasks', label: 'Tarefas', key: '6', group: 'team' },
  { id: 'journal', label: 'Diário', key: '7', group: 'team' },
  { id: 'learning', label: 'Trilha', key: '8', group: 'team' },
  { id: 'report', label: 'Relatório', key: '9', group: 'docs' },
  { id: 'install', label: 'Instalação', key: '0', group: 'docs' },
];

export const VIEWS: ViewId[] = VIEW_META.map((meta) => meta.id);

export const VIEW_GROUP_LABEL: Record<ViewGroup, string> = {
  robot: 'Robô',
  team: 'Equipe',
  docs: 'Documentos',
};

export function viewForKey(key: string): ViewId | null {
  return VIEW_META.find((meta) => meta.key === key)?.id ?? null;
}

export function viewMeta(id: ViewId): ViewMeta {
  return VIEW_META.find((meta) => meta.id === id) ?? VIEW_META[0];
}

/** "1 Mapa · 2 Portas · …" para a ajuda. */
export function shortcutSummary(): string {
  return VIEW_META.map((meta) => `${meta.key} ${meta.label}`).join(' · ');
}
