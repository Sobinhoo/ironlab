import { useEffect, useState } from 'react';
import { ArrowLeft, LoaderCircle, Save, ShieldAlert, ShieldOff } from 'lucide-react';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { ROLE_LABELS } from '../auth/authApi';
import { initials } from '../auth/AuthContext';
import { DeviceList } from '../auth/DeviceList';
import {
  adminResetMfa,
  adminRevokeDevice,
  securityOverview,
  setSecurity,
  setTeamDeviceLimit,
  teamDevices,
  type SecurityOverview,
  type TeamDeviceMember,
  type TeamDevices,
} from '../auth/adminApi';
import { formatRelative, pluralize } from '../lib/format';
import { errorMessage } from './format';

const validLimit = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 20;

/**
 * Segurança das contas: aparelhos conectados por equipe (regra de limite por
 * conta), exigência de aparelho registrado e verificação em duas etapas.
 */
export default function SecurityTab({ token }: { token: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeamDevices | null>(null);
  const [defaultLimit, setDefaultLimit] = useState('');
  const [teamLimit, setTeamLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    securityOverview(token)
      .then((data) => {
        if (cancelled) return;
        setOverview(data);
        setDefaultLimit(String(data.settings.default_device_limit));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, 'Não foi possível carregar a segurança.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, reload]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    teamDevices(token, selected)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setTeamLimit(String(data.device_limit));
      })
      .catch((err: unknown) => {
        if (!cancelled) toast({ title: 'Equipe não carregada', description: errorMessage(err, ''), tone: 'danger' });
      });
    return () => {
      cancelled = true;
    };
  }, [token, selected, reload, toast]);

  async function act(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await run();
      toast({ title: success, tone: 'success' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Ação não concluída', description: errorMessage(err, ''), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleRequire() {
    if (!overview) return;
    const enabling = !overview.settings.require_device;
    if (enabling) {
      const ok = await confirm({
        title: 'Exigir aparelho registrado?',
        description: (
          <>
            Sessões sem aparelho registrado passam a ser recusadas — inclusive de quem ainda usa o app para computador
            anterior à versão 0.40. Nos últimos 7 dias, {pluralize(overview.unregistered_7d, 'conta entrou', 'contas entraram')}{' '}
            assim.
          </>
        ),
        confirmLabel: 'Exigir registro',
      });
      if (!ok) return;
    }
    await act(
      () => setSecurity(token, enabling, overview.settings.default_device_limit),
      enabling ? 'Registro de aparelho exigido' : 'Registro de aparelho deixou de ser exigido'
    );
  }

  async function revokeDevice(member: TeamDeviceMember, deviceId: string, label: string) {
    const ok = await confirm({
      title: `Desconectar ${label}?`,
      description: `A sessão de ${member.display_name} nesse aparelho termina na hora. Para voltar, a pessoa entra de novo com a senha (e conta no limite de aparelhos).`,
      confirmLabel: 'Desconectar',
      tone: 'danger',
    });
    if (ok) await act(() => adminRevokeDevice(token, deviceId), 'Aparelho desconectado');
  }

  async function resetMfa(member: TeamDeviceMember) {
    const ok = await confirm({
      title: `Remover a verificação em duas etapas de ${member.display_name}?`,
      description:
        'Use só depois de confirmar a identidade da pessoa (por exemplo, com o técnico da equipe). A conta volta a entrar só com a senha até a pessoa ativar de novo em Minha conta → Segurança.',
      confirmLabel: 'Remover verificação',
      tone: 'danger',
    });
    if (ok) await act(() => adminResetMfa(token, member.id), 'Verificação em duas etapas removida');
  }

  if (error) return <p className="auth-form__notice auth-form__notice--danger">{error}</p>;
  if (!overview) {
    return (
      <p className="muted">
        <LoaderCircle className="spinner" /> Carregando segurança…
      </p>
    );
  }

  if (selected && detail && detail.team.id === selected) {
    const custom = detail.custom_limit !== null;
    return (
      <section className="admin__detail">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            setSelected(null);
            setDetail(null);
          }}
        >
          <ArrowLeft /> Todas as equipes
        </button>
        <h3 className="section-title">
          {detail.team.name} · FTC {detail.team.ftc_number}{' '}
          <span className="pill pill--info">{pluralize(detail.device_limit, 'aparelho', 'aparelhos')} por conta</span>
        </h3>

        <div className="admin__actions">
          <label className="field admin__seats">
            <span className="field__label">Aparelhos por conta</span>
            <input className="input" type="number" min={1} max={20} value={teamLimit} onChange={(e) => setTeamLimit(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busy || !validLimit(teamLimit) || (custom && Number(teamLimit) === detail.custom_limit)}
            onClick={() => void act(() => setTeamDeviceLimit(token, detail.team.id, Number(teamLimit)), 'Limite de aparelhos da equipe atualizado')}
          >
            <Save /> Salvar limite
          </button>
          {custom && (
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={() => void act(() => setTeamDeviceLimit(token, detail.team.id, null), 'A equipe voltou ao limite padrão')}
            >
              Usar o padrão ({detail.default_limit})
            </button>
          )}
        </div>
        <p className="subtle">
          Cada conta pode ficar conectada em até {detail.device_limit} {detail.device_limit === 1 ? 'aparelho' : 'aparelhos'} ao mesmo tempo
          {custom ? ' (limite próprio da equipe)' : ' (padrão geral)'}. Abrir esta lista fica registrado na auditoria; as redes
          aparecem com o fim do IP oculto.
        </p>

        <ul className="security-members">
          {detail.members.map((member) => (
            <li key={member.id} className={`security-member${member.active ? '' : ' security-member--suspended'}`}>
              <div className="security-member__head">
                <span className="avatar" aria-hidden="true">
                  {initials(member.display_name)}
                </span>
                <div className="member__who">
                  <strong>
                    {member.display_name}
                    <span className="pill">{ROLE_LABELS[member.role]}</span>
                    {member.mfa ? <span className="pill pill--ok">Duas etapas</span> : <span className="pill">Só senha</span>}
                    {!member.active && <span className="pill pill--warn">Suspenso</span>}
                  </strong>
                  <small>
                    {member.last_access ? `Último acesso ${formatRelative(member.last_access)}` : 'Sem acessos registrados'}
                    {' · '}
                    {pluralize(member.networks_7d, 'rede', 'redes')} em 7 dias
                    {member.refused_30d > 0 && ` · ${pluralize(member.refused_30d, 'aparelho barrado', 'aparelhos barrados')} em 30 dias`}
                  </small>
                </div>
                {member.networks_7d >= 5 && (
                  <span className="pill pill--warn" title="Muitas redes diferentes em 7 dias: pode indicar conta compartilhada.">
                    <ShieldAlert /> Muitas redes
                  </span>
                )}
                {member.mfa && !member.protected && (
                  <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void resetMfa(member)}>
                    <ShieldOff /> Remover duas etapas
                  </button>
                )}
              </div>
              <DeviceList
                devices={member.devices}
                empty="Nenhum aparelho registrado."
                action={(device) => (
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={busy}
                    onClick={() => void revokeDevice(member, device.id, device.label)}
                  >
                    Desconectar
                  </button>
                )}
              />
            </li>
          ))}
          {!detail.members.length && <li className="muted">Equipe sem integrantes.</li>}
        </ul>
      </section>
    );
  }

  const settings = overview.settings;
  return (
    <div className="admin__security">
      <section className="security__section">
        <h3 className="section-title">Regras gerais</h3>
        <label className="switch">
          <span className="switch__text">
            Exigir aparelho registrado
            <small>
              Recusa sessões que não registraram o aparelho (versões do app anteriores à 0.40). Ligue depois que as equipes
              atualizarem o app para computador.
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.require_device}
            disabled={busy || (!settings.require_device && !overview.current_device)}
            onChange={() => void toggleRequire()}
          />
        </label>
        {!overview.current_device && (
          <div className="callout callout--warn">
            <ShieldAlert />
            <span>
              Esta sessão da Administração não está num aparelho registrado, então a exigência não pode ser ligada daqui. Entre
              de novo pela versão atual do IRONLab.
            </span>
          </div>
        )}
        {overview.unregistered_7d > 0 && (
          <p className="subtle">
            {pluralize(overview.unregistered_7d, 'conta entrou', 'contas entraram')} sem registrar o aparelho nos últimos 7 dias
            {settings.require_device ? '.' : ' — essas sessões serão recusadas quando o registro for exigido.'}
          </p>
        )}
        <div className="admin__actions">
          <label className="field admin__seats">
            <span className="field__label">Aparelhos por conta (padrão)</span>
            <input className="input" type="number" min={1} max={20} value={defaultLimit} onChange={(e) => setDefaultLimit(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busy || !validLimit(defaultLimit) || Number(defaultLimit) === settings.default_device_limit}
            onClick={() => void act(() => setSecurity(token, settings.require_device, Number(defaultLimit)), 'Limite padrão atualizado')}
          >
            <Save /> Salvar padrão
          </button>
        </div>
      </section>

      <div className="admin__table-wrap">
        <table className="admin__table">
          <thead>
            <tr>
              <th>Equipe</th>
              <th>Aparelhos por conta</th>
              <th>Duas etapas</th>
              <th>Aparelhos ativos</th>
              <th>No limite</th>
              <th>Barrados (30 dias)</th>
              <th>Muitas redes (7 dias)</th>
            </tr>
          </thead>
          <tbody>
            {overview.teams.map((t) => (
              <tr key={t.id} onClick={() => setSelected(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(t.id)}>
                <td>
                  <strong>{t.name}</strong> <small className="subtle">FTC {t.ftc_number}</small>
                  {t.status === 'suspended' && <span className="pill pill--warn">Suspensa</span>}
                </td>
                <td>
                  {t.device_limit} {t.custom_limit && <span className="pill pill--info">próprio</span>}
                </td>
                <td>
                  {t.mfa}/{t.members}
                </td>
                <td>{t.devices}</td>
                <td>{t.at_limit || '—'}</td>
                <td>{t.refused_30d ? <span className="pill pill--warn">{t.refused_30d}</span> : '—'}</td>
                <td>{t.many_networks ? <span className="pill pill--warn">{t.many_networks}</span> : '—'}</td>
              </tr>
            ))}
            {!overview.teams.length && (
              <tr>
                <td colSpan={7} className="muted">
                  Nenhuma equipe aprovada ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="subtle">
        Clique numa equipe para ver os aparelhos de cada integrante. “Muitas redes”: integrante que entrou de 5 ou mais redes
        diferentes em 7 dias — pode indicar conta compartilhada.
      </p>
    </div>
  );
}
