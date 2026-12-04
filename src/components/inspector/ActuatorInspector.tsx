import { useMemo, useState } from 'react';
import type { Node } from '@xyflow/react';
import { Cog, Info, PlugZap, RotateCw, StickyNote, Trash2, TriangleAlert, X } from 'lucide-react';
import type { ActuatorLive } from '../../app/mapModel';
import type { LiveStatus } from '../../app/types';
import type { HistoryPoint } from '../../app/useTelemetry';
import { EMPTY, MODEL_OPTIONS, formatClock, formatModel, formatNumber } from '../../lib/format';
import type { DiagnosticAlert } from '../../utils/motorDiagnostics';
import type { Advice } from '../../utils/portAdvisor';
import {
  loadMotorProfiles,
  nominalGearRatio,
  saveMotorProfiles,
  type GearStage,
  type MotorProfile,
} from '../../utils/motorProfiles';
import type {
  ActuatorHistory,
  MaintenanceStatus,
  MaintenanceType,
} from '../../utils/projectStorage';
import { LevelBar, PowerBar, Sparkline, Tabs, type TabItem } from '../ui/primitives';
import AdviceList from './AdviceList';
import MotorAssemblyPreview from './MotorAssemblyPreview';
import { RecordForm, RecordList } from './RecordList';

type TabId = 'overview' | 'signal' | 'profile' | 'issues' | 'maintenance';

type Props = {
  node: Node;
  hubName: string;
  history: ActuatorHistory | undefined;
  live: ActuatorLive;
  status: LiveStatus;
  updatedAt: number | null;
  rpmHistory: HistoryPoint[];
  alert: DiagnosticAlert | undefined;
  availableNames: string[];
  onUpdate: (patch: { name?: string; configName?: string; model?: string }) => void;
  /** Conflitos e boas práticas para o nome em edição. */
  advise?: (draft: { name: string; configName: string }) => Advice[];
  onAddNote?: () => void;
  onRemove: () => void;
  onClose: () => void;
  onConnect: () => void;
  onAddRecord: (input: { type: MaintenanceType; title: string; description: string; relatedIssueId?: string }) => void;
  onRecordStatus: (recordId: string, status: MaintenanceStatus) => void;
  onDeleteRecord: (recordId: string) => void;
};

export default function ActuatorInspector(props: Props) {
  const { node, hubName, history, live, alert } = props;
  const kind: 'motor' | 'servo' = node.type === 'servo' ? 'servo' : 'motor';
  const name = String(node.data.name ?? '');
  const configName = String(node.data.configName ?? '');
  const model = typeof node.data.model === 'string' ? node.data.model : undefined;
  const port = Number(node.data.port ?? 0);
  const code = `${kind === 'motor' ? 'M' : 'S'}${port}`;
  const actuatorId = typeof node.data.actuatorId === 'string' ? node.data.actuatorId : '';

  const [tab, setTab] = useState<TabId>('overview');
  const records = useMemo(() => history?.maintenance ?? [], [history]);
  const issues = useMemo(
    () => records.filter((r) => r.type === 'problem').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [records]
  );
  const interventions = useMemo(
    () => records.filter((r) => r.type !== 'problem').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [records]
  );
  const openIssues = issues.filter((r) => r.status !== 'resolved').length;
  const openInterventions = interventions.filter((r) => r.status !== 'resolved').length;

  const tabs: TabItem<TabId>[] = [
    { id: 'overview', label: 'Geral' },
    { id: 'signal', label: kind === 'motor' ? 'Encoder' : 'Sinal' },
    ...(kind === 'motor' ? [{ id: 'profile' as const, label: 'Perfil' }] : []),
    { id: 'issues', label: 'Ocorrências', count: openIssues },
    { id: 'maintenance', label: 'Manutenção', count: openInterventions },
  ];

  return (
    <aside className="inspector" aria-label={`Ficha de ${name || code}`}>
      <header className="inspector__header">
        <span className={`inspector__glyph${live.state === 'live' ? ' is-live' : ''}`} aria-hidden="true">
          {kind === 'motor' ? <Cog /> : <RotateCw />}
        </span>
        <div className="inspector__heading">
          <h2>{name || (kind === 'motor' ? 'Motor' : 'Servo')}</h2>
          <p>
            <span className="port-chip">{code}</span> {hubName}
          </p>
        </div>
        {props.onAddNote && (
          <button type="button" className="icon-btn" aria-label="Adicionar nota sobre este componente" title="Adicionar nota (lembrete)" onClick={props.onAddNote}>
            <StickyNote />
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="Fechar ficha" title="Fechar (Esc)" onClick={props.onClose}>
          <X />
        </button>
      </header>

      <Tabs items={tabs} value={tab} onChange={setTab} label="Seções da ficha" />

      <div className="inspector__body">
        {tab === 'overview' && (
          <Overview
            {...props}
            kind={kind}
            name={name}
            configName={configName}
            model={model}
            code={code}
            actuatorId={actuatorId}
            onShowIssues={() => setTab('issues')}
            openIssues={openIssues}
          />
        )}
        {tab === 'signal' && <Signal kind={kind} live={live} status={props.status} updatedAt={props.updatedAt} rpmHistory={props.rpmHistory} configName={configName} />}
        {tab === 'profile' && kind === 'motor' && <TechnicalProfile profileKey={actuatorId || `${hubName}:${port}:${configName}`} liveTicksPerRev={live.motor?.ticksPerRev} />}
        {tab === 'issues' && (
          <section className="inspector__section">
            <RecordForm kind="issue" issues={issues} onSubmit={props.onAddRecord} />
            <RecordList kind="issue" records={issues} issues={issues} onStatus={props.onRecordStatus} onDelete={props.onDeleteRecord} />
          </section>
        )}
        {tab === 'maintenance' && (
          <section className="inspector__section">
            <RecordForm kind="intervention" issues={issues} onSubmit={props.onAddRecord} />
            <RecordList
              kind="intervention"
              records={interventions}
              issues={issues}
              onStatus={props.onRecordStatus}
              onDelete={props.onDeleteRecord}
            />
          </section>
        )}
      </div>
      {alert?.active && tab !== 'overview' && (
        <div className="inspector__alert">
          <TriangleAlert /> {alert.message}
        </div>
      )}
    </aside>
  );
}

function LiveSummary({ kind, live }: { kind: 'motor' | 'servo'; live: ActuatorLive }) {
  if (kind === 'motor' && live.motor) {
    return (
      <div className="live-panel">
        <div className="live-panel__row">
          <div className="readout readout--lg">
            <span className="readout__label">Rotação</span>
            <span className="readout__value">
              {formatNumber(live.motor.rpm, 0)}
              <span className="readout__unit">rpm</span>
            </span>
          </div>
          <div className="readout">
            <span className="readout__label">Potência comandada</span>
            <span className="readout__value">{formatNumber(live.motor.power, 2)}</span>
          </div>
        </div>
        <PowerBar value={live.motor.power} label="Potência comandada" />
      </div>
    );
  }
  if (kind === 'servo' && live.servo) {
    const standard = live.servo.type === 'standard';
    const value = standard ? live.servo.position : live.servo.power;
    return (
      <div className="live-panel">
        <div className="readout readout--lg">
          <span className="readout__label">{standard ? 'Posição comandada' : 'Potência (rotação contínua)'}</span>
          <span className="readout__value">{formatNumber(value, 2)}</span>
        </div>
        {standard ? <LevelBar value={value} label="Posição" /> : <PowerBar value={value} label="Potência" />}
      </div>
    );
  }
  return null;
}

function Overview(
  props: Props & {
    kind: 'motor' | 'servo';
    name: string;
    configName: string;
    model: string | undefined;
    code: string;
    actuatorId: string;
    openIssues: number;
    onShowIssues: () => void;
  }
) {
  const { kind, live, alert, configName, model } = props;
  const [draft, setDraft] = useState({ name: props.name, configName, model: model ?? '' });
  const changed = draft.name !== props.name || draft.configName !== configName || draft.model !== (model ?? '');
  const modelOptions = MODEL_OPTIONS[kind].includes(model ?? '') || !model ? MODEL_OPTIONS[kind] : [model, ...MODEL_OPTIONS[kind]];

  return (
    <section className="inspector__section">
      {alert?.active && (
        <div className="callout callout--warn">
          <TriangleAlert />
          <span>
            <strong>Possível travamento.</strong> {alert.message}
          </span>
        </div>
      )}

      <LiveSummary kind={kind} live={live} />

      {live.state === 'offline' && (
        <div className="callout callout--info">
          <PlugZap />
          <span>
            Conecte ao robô (ou ao simulador) para ver {kind === 'motor' ? 'RPM e potência' : 'posição e potência'} ao vivo.{' '}
            <button type="button" className="link-btn" onClick={props.onConnect}>
              Abrir conexão
            </button>
          </span>
        </div>
      )}
      {live.state === 'unnamed' && (
        <div className="callout callout--warn">
          <Info />
          <span>Preencha o nome FTC abaixo: é por ele que a telemetria encontra este componente.</span>
        </div>
      )}
      {live.state === 'missing' && (
        <div className="callout callout--danger">
          <Info />
          <span>
            Nenhuma leitura com o nome <strong>{configName}</strong>.{' '}
            {props.availableNames.length
              ? `Recebidos agora: ${props.availableNames.join(', ')}.`
              : 'O robô não está enviando componentes deste tipo.'}
          </span>
        </div>
      )}
      {live.state === 'duplicate' && (
        <div className="callout callout--danger">
          <Info />
          <span>Duas leituras usam o nome {configName}. Não é possível associar com segurança.</span>
        </div>
      )}

      {props.openIssues > 0 && (
        <button type="button" className="callout callout--warn callout--button" onClick={props.onShowIssues}>
          <TriangleAlert />
          <span>
            <strong>
              {props.openIssues} {props.openIssues === 1 ? 'ocorrência aberta' : 'ocorrências abertas'}.
            </strong>{' '}
            Ver ocorrências
          </span>
        </button>
      )}

      <form
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.name.trim() || !changed) return;
          props.onUpdate({ name: draft.name, configName: draft.configName, model: draft.model });
        }}
      >
        <label className="field">
          <span className="field__label">Nome do componente</span>
          <input
            className="input"
            required
            value={draft.name}
            onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
          />
        </label>
        <label className="field">
          <span className="field__label">Nome na configuração FTC</span>
          <input
            className="input"
            value={draft.configName}
            placeholder={kind === 'motor' ? 'Ex.: intakeMotor' : 'Ex.: clawServo'}
            onChange={(event) => setDraft((d) => ({ ...d, configName: event.target.value }))}
          />
          <span className="field__hint">Igual ao usado no hardwareMap. Liga este componente à telemetria.</span>
        </label>
        {props.advise && <AdviceList advice={props.advise(draft)} />}
        <label className="field">
          <span className="field__label">Modelo</span>
          <select className="select" value={draft.model} onChange={(event) => setDraft((d) => ({ ...d, model: event.target.value }))}>
            <option value="">Não informado</option>
            {modelOptions.map((option) => (
              <option key={option} value={option}>
                {formatModel(option, kind)}
              </option>
            ))}
          </select>
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={!changed || !draft.name.trim()}>
            Salvar alterações
          </button>
          {changed && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setDraft({ name: props.name, configName, model: model ?? '' })}
            >
              Descartar
            </button>
          )}
        </div>
      </form>

      <dl className="data-list">
        <dt>Tipo</dt>
        <dd>{kind === 'motor' ? 'Motor DC' : 'Servo'}</dd>
        <dt>Conexão</dt>
        <dd>
          {props.hubName}, porta {props.code}
        </dd>
        <dt>Modelo</dt>
        <dd>{formatModel(model, kind)}</dd>
        <dt>Origem</dt>
        <dd>{props.node.data.source === 'ftc-import' ? 'Configuração FTC importada' : 'Cadastro manual'}</dd>
        <dt>Identidade</dt>
        <dd title={props.actuatorId}>{props.actuatorId ? props.actuatorId.slice(0, 17) + '…' : EMPTY}</dd>
      </dl>

      <div className="danger-zone">
        <div>
          <strong>Remover do mapa</strong>
          <p>O histórico de ocorrências e manutenções é preservado pela identidade do atuador.</p>
        </div>
        <button type="button" className="btn btn--danger btn--sm" onClick={props.onRemove}>
          <Trash2 /> Remover
        </button>
      </div>
    </section>
  );
}

function Signal({
  kind,
  live,
  status,
  updatedAt,
  rpmHistory,
  configName,
}: {
  kind: 'motor' | 'servo';
  live: ActuatorLive;
  status: LiveStatus;
  updatedAt: number | null;
  rpmHistory: HistoryPoint[];
  configName: string;
}) {
  if (status !== 'connected' || live.state !== 'live') {
    return (
      <section className="inspector__section">
        <div className="callout">
          <Info />
          <span>
            Sem leitura ao vivo de <strong>{configName || 'este componente'}</strong>. As leituras aparecem aqui quando o
            robô (ou o simulador) envia telemetria com este nome FTC.
          </span>
        </div>
      </section>
    );
  }
  if (kind === 'motor' && live.motor) {
    const motor = live.motor;
    return (
      <section className="inspector__section">
        <div className="chart-block">
          <div className="chart-block__head">
            <span>RPM, últimas {rpmHistory.length} leituras</span>
            <strong className="tabular">{formatNumber(motor.rpm, 1)}</strong>
          </div>
          <Sparkline values={rpmHistory.map((p) => p.rpm)} height={72} symmetric label="Histórico de RPM" />
        </div>
        <dl className="data-list">
          <dt>Ticks</dt>
          <dd>{formatNumber(motor.ticks, 0)}</dd>
          <dt>Ticks por segundo</dt>
          <dd>{formatNumber(motor.ticksPerSecond, 1)}</dd>
          <dt>Ticks por volta (SDK)</dt>
          <dd>{formatNumber(motor.ticksPerRev, 1)}</dd>
          <dt>RPM</dt>
          <dd>{formatNumber(motor.rpm, 2)}</dd>
          <dt>Potência comandada</dt>
          <dd>{formatNumber(motor.power, 2)}</dd>
          <dt>Porta informada pelo hub</dt>
          <dd>M{motor.port}</dd>
          <dt>Última leitura</dt>
          <dd>{formatClock(updatedAt)}</dd>
        </dl>
        <p className="subtle small">Leituras temporárias: não entram no histórico de manutenção. Para guardar, grave uma sessão de teste.</p>
      </section>
    );
  }
  const servo = live.servo;
  return (
    <section className="inspector__section">
      <dl className="data-list">
        <dt>Tipo</dt>
        <dd>{servo?.type === 'continuous' ? 'Rotação contínua' : 'Posicional'}</dd>
        <dt>{servo?.type === 'continuous' ? 'Potência' : 'Posição'}</dt>
        <dd>{formatNumber(servo?.type === 'continuous' ? servo.power : servo?.position, 3)}</dd>
        <dt>Porta informada pelo hub</dt>
        <dd>{servo ? `S${servo.port}` : EMPTY}</dd>
        <dt>Última leitura</dt>
        <dd>{formatClock(updatedAt)}</dd>
      </dl>
      <p className="subtle small">Servos informam o valor comandado; não há medição da posição real do eixo.</p>
    </section>
  );
}

function TechnicalProfile({ profileKey, liveTicksPerRev }: { profileKey: string; liveTicksPerRev?: number }) {
  const [profile, setProfile] = useState<MotorProfile | null>(() => loadMotorProfiles()[profileKey] ?? null);

  function update(stages: GearStage[] | null) {
    const profiles = loadMotorProfiles();
    if (stages === null) delete profiles[profileKey];
    else profiles[profileKey] = { kind: 'hd-hex-ultraplanetary', stages };
    saveMotorProfiles(profiles);
    setProfile(stages === null ? null : profiles[profileKey]);
  }

  const ratio = profile ? nominalGearRatio(profile.stages) : 1;
  return (
    <section className="inspector__section">
      <p className="muted small">Configuração informativa: não comanda o motor nem altera o FTC SDK.</p>
      <label className="field">
        <span className="field__label">Motor e transmissão</span>
        <select className="select" value={profile ? 'hd' : 'none'} onChange={(event) => update(event.target.value === 'hd' ? [] : null)}>
          <option value="none">Não configurado</option>
          <option value="hd">REV HD Hex + UltraPlanetary</option>
        </select>
      </label>
      {profile && (
        <>
          <MotorAssemblyPreview stages={profile.stages} />
          <fieldset className="stage-picker">
            <legend className="field__label">Módulos de redução instalados</legend>
            {([3, 4, 5] as GearStage[]).map((stage) => (
              <label key={stage} className="stage-picker__option">
                <input
                  type="checkbox"
                  checked={profile.stages.includes(stage)}
                  onChange={(event) =>
                    update(event.target.checked ? [...profile.stages, stage] : profile.stages.filter((s) => s !== stage))
                  }
                />
                {stage}:1
              </label>
            ))}
          </fieldset>
          <dl className="data-list">
            <dt>Redução nominal</dt>
            <dd>{ratio}:1</dd>
            <dt>RPM sem carga estimado</dt>
            <dd>{formatNumber(6000 / ratio, 1)}</dd>
            <dt>Ticks por volta estimados na saída</dt>
            <dd>{formatNumber(28 * ratio, 0)}</dd>
            {liveTicksPerRev !== undefined && (
              <>
                <dt>Ticks por volta informados pelo SDK</dt>
                <dd>{formatNumber(liveTicksPerRev, 1)}</dd>
              </>
            )}
          </dl>
          <p className="subtle small">
            Valores nominais ilustrativos. Confira a relação real das engrenagens e a configuração do motor no SDK antes de
            comparar RPM ou encoder.
          </p>
        </>
      )}
    </section>
  );
}
