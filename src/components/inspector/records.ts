import type { MaintenanceStatus, MaintenanceType } from '../../utils/projectStorage';

export type InterventionType = Exclude<MaintenanceType, 'problem'>;

export const ISSUE_STATUS: Record<MaintenanceStatus, string> = {
  open: 'Aberta',
  monitoring: 'Em observação',
  resolved: 'Resolvida',
};

export const INTERVENTION_STATUS: Record<MaintenanceStatus, string> = {
  open: 'Pendente',
  monitoring: 'Em andamento',
  resolved: 'Concluída',
};

export const INTERVENTION_LABEL: Record<InterventionType, string> = {
  inspection: 'Inspeção',
  maintenance: 'Manutenção ou reparo',
  replacement: 'Substituição',
};

export function statusTone(status: MaintenanceStatus): string {
  return status === 'resolved' ? 'pill--ok' : status === 'monitoring' ? 'pill--info' : 'pill--warn';
}
