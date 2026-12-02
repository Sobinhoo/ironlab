import { useState } from 'react';
import Dialog from '../components/ui/Dialog';
import { Tabs } from '../components/ui/primitives';
import AuditTab from './AuditTab';
import RequestsTab from './RequestsTab';
import TeamsTab from './TeamsTab';

type Tab = 'requests' | 'teams' | 'audit';

/** Painel da Administração geral: pedidos, equipes, auditoria e termos. */
export default function AdminPanel({
  token,
  pending,
  onPendingChanged,
  onClose,
}: {
  token: string;
  pending: number;
  onPendingChanged: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>(pending > 0 ? 'requests' : 'teams');
  return (
    <Dialog title="Administração do IRONLab" description="Equipes, vagas, pedidos de adesão, auditoria e termos." size="xl" onClose={onClose}>
      <div className="admin">
        <Tabs<Tab>
          label="Seções da administração"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'requests', label: 'Pedidos', count: pending },
            { id: 'teams', label: 'Equipes' },
            { id: 'audit', label: 'Auditoria e termos' },
          ]}
        />
        {tab === 'requests' && <RequestsTab token={token} onChanged={onPendingChanged} />}
        {tab === 'teams' && <TeamsTab token={token} />}
        {tab === 'audit' && <AuditTab token={token} />}
      </div>
    </Dialog>
  );
}
