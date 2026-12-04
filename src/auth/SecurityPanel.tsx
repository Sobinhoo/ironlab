import { useEffect, useState } from 'react';
import { Copy, ExternalLink, History, LoaderCircle, LogOut, MonitorSmartphone, ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { AUDIT_ACTIONS } from '../admin/format';
import { formatDate, formatDateTime } from '../lib/format';
import {
  enrollTotp,
  getUser,
  signOutRemote,
  unenrollFactor,
  verifiedTotpFactors,
  verifyTotp,
  type AuthUser,
  type Role,
  type Session,
  type TotpEnrollment,
} from './authApi';
import { CodeInput } from './AuthScreens';
import { eventDetail, groupAccesses } from './accessHistory';
import { deviceApp } from './device';
import { DeviceList } from './DeviceList';
import { myAccessLog, myDevices, revokeMyDevice, revokeMyOtherDevices, type AccessLog, type MyDevices } from './securityApi';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Chave base32 em grupos de 4 para digitar no aplicativo. */
function groupSecret(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}

const onPhone = () => deviceApp() !== 'desktop' && /Android|iPhone|iPad/i.test(navigator.userAgent);

export type SecurityChange = { session?: Session; mfa: boolean };

function TwoFactorSection({
  session,
  role,
  onChange,
}: {
  session: Session;
  role: Role;
  onChange: (change: SecurityChange) => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const token = session.access_token;
  const [user, setUser] = useState<AuthUser | null>(null);
  const [setup, setSetup] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getUser(token)
      .then((next) => {
        if (!cancelled) setUser(next);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err, 'Não foi possível consultar a verificação em duas etapas.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, reload]);

  const factor = user ? verifiedTotpFactors(user)[0] : undefined;
  const manages = role === 'tecnico' || role === 'admin_geral';

  async function start() {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      setSetup(await enrollTotp(token, user));
      setCode('');
    } catch (err) {
      setError(errorText(err, 'Não foi possível iniciar a configuração.'));
    } finally {
      setBusy(false);
    }
  }

  async function finish(digits: string) {
    if (!setup || busy || digits.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      const next = await verifyTotp(token, setup.factorId, digits, session);
      setSetup(null);
      setCode('');
      onChange({ session: next, mfa: true });
      toast({
        title: 'Verificação em duas etapas ativada',
        description: 'Nos próximos logins o IRONLab vai pedir o código do aplicativo. Os outros aparelhos pedem o código no próximo acesso.',
        tone: 'success',
        durationMs: 8000,
      });
    } catch (err) {
      setError(errorText(err, 'Código não aceito.'));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    const pending = setup;
    setSetup(null);
    setCode('');
    setError('');
    if (pending) await unenrollFactor(token, pending.factorId).catch(() => undefined);
  }

  async function disable() {
    if (!factor) return;
    const ok = await confirm({
      title: 'Desativar a verificação em duas etapas?',
      description: manages
        ? 'Sua conta volta a pedir só a senha. Para quem gerencia uma equipe, isso deixa o acesso bem mais vulnerável.'
        : 'Sua conta volta a pedir só a senha.',
      confirmLabel: 'Desativar',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      await unenrollFactor(token, factor.id);
      onChange({ mfa: false });
      setReload((n) => n + 1);
      toast({ title: 'Verificação em duas etapas desativada', tone: 'warning' });
    } catch (err) {
      setError(errorText(err, 'Não foi possível desativar.'));
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      toast({ title: 'Chave copiada', tone: 'success' });
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Selecione a chave e copie manualmente.', tone: 'warning' });
    }
  }

  return (
    <section className="security__section" aria-labelledby="security-mfa">
      <header className="security__head">
        <span className="security__icon" aria-hidden="true">
          <ShieldCheck />
        </span>
        <div>
          <h3 className="section-title" id="security-mfa">
            Verificação em duas etapas
          </h3>
          <p className="subtle">
            Além da senha, o IRONLab pede um código de 6 dígitos do aplicativo autenticador do seu celular a cada novo login.
          </p>
        </div>
        {user && <span className={`pill ${factor ? 'pill--ok' : 'pill--warn'}`}>{factor ? 'Ativada' : 'Desativada'}</span>}
      </header>

      {!user && !error && (
        <p className="muted security__loading">
          <LoaderCircle className="spinner" /> Consultando…
        </p>
      )}

      {user && !factor && !setup && (
        <>
          {manages && (
            <div className="callout callout--warn">
              <ShieldAlert />
              <span>
                <strong>Recomendado para a sua função.</strong>{' '}
                {role === 'admin_geral'
                  ? 'A conta da Administração aprova equipes e vê dados de todas elas.'
                  : 'A conta do técnico convida e gerencia os estudantes da equipe.'}{' '}
                Uma senha vazada não basta para entrar quando a verificação está ativa.
              </span>
            </div>
          )}
          <div>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void start()}>
              {busy ? <LoaderCircle className="spinner" /> : <Smartphone />}
              Ativar verificação em duas etapas
            </button>
          </div>
          <p className="subtle security__note">
            Funciona com Google Authenticator, Microsoft Authenticator, Authy, 2FAS ou o gerenciador de senhas do celular.
          </p>
        </>
      )}

      {setup && (
        <div className="totp-setup">
          <ol className="totp-setup__steps">
            <li>Instale um aplicativo autenticador no celular, se ainda não tiver um.</li>
            <li>No aplicativo, toque em adicionar (+) e leia o QR code abaixo.</li>
            <li>Digite o código de 6 dígitos que aparecer para o IRONLab.</li>
          </ol>
          <div className="totp-setup__body">
            <img className="totp-setup__qr" src={setup.qrImage} alt="QR code para cadastrar o IRONLab no aplicativo autenticador" />
            <div className="totp-setup__manual">
              <span className="field__label">Não consegue ler o QR code?</span>
              <span className="subtle">Digite esta chave no aplicativo (tipo: baseada em tempo).</span>
              <code className="totp-setup__secret">{groupSecret(setup.secret)}</code>
              <div className="security__actions">
                <button type="button" className="btn btn--sm" onClick={() => void copySecret()}>
                  <Copy /> Copiar chave
                </button>
                {onPhone() && setup.uri && (
                  <a className="btn btn--sm" href={setup.uri}>
                    <ExternalLink /> Abrir no aplicativo
                  </a>
                )}
              </div>
            </div>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="totp-setup-code">
              Código de 6 dígitos
            </label>
            <CodeInput
              id="totp-setup-code"
              autoFocus
              value={code}
              disabled={busy}
              onChange={(digits) => {
                setCode(digits);
                if (digits.length === 6) void finish(digits);
              }}
            />
          </div>
          <div className="security__actions">
            <button type="button" className="btn btn--primary" disabled={busy || code.length !== 6} onClick={() => void finish(code)}>
              {busy && <LoaderCircle className="spinner" />}
              Confirmar e ativar
            </button>
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void cancel()}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {factor && (
        <div className="security__row">
          <span>
            Aplicativo autenticador · ativado em {formatDate(factor.updated_at ?? factor.created_at)}
            <small className="subtle">Perdeu o celular? A Administração do IRONLab pode remover a verificação da sua conta.</small>
          </span>
          <button type="button" className="btn btn--sm btn--danger" disabled={busy} onClick={() => void disable()}>
            Desativar
          </button>
        </div>
      )}

      {error && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function DevicesSection({ token }: { token: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<MyDevices | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    myDevices(token)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err, 'Não foi possível carregar os aparelhos.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, reload]);

  const others = data?.devices.filter((d) => !d.current) ?? [];
  const counted = data?.devices.filter((d) => d.active).length ?? 0;

  async function disconnect(id: string, label: string) {
    const ok = await confirm({
      title: `Desconectar ${label}?`,
      description: 'O aparelho sai da sua conta na hora e precisa da senha para entrar de novo.',
      confirmLabel: 'Desconectar',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await revokeMyDevice(token, id);
      toast({ title: 'Aparelho desconectado', tone: 'success' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Não foi possível desconectar', description: errorText(err, ''), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function disconnectOthers() {
    const ok = await confirm({
      title: 'Sair de todos os outros aparelhos?',
      description:
        'Todos os aparelhos, menos este, saem da sua conta na hora. Use se perdeu um aparelho ou não reconhece algum acesso — e troque a senha em seguida.',
      confirmLabel: 'Sair dos outros aparelhos',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const count = await revokeMyOtherDevices(token);
      // Também encerra sessões de versões antigas do app, que não registram o aparelho.
      await signOutRemote(token, 'others');
      toast({
        title: count ? `${count} ${count === 1 ? 'aparelho desconectado' : 'aparelhos desconectados'}` : 'Outras sessões encerradas',
        tone: 'success',
      });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Não foi possível concluir', description: errorText(err, ''), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="security__section" aria-labelledby="security-devices">
      <header className="security__head">
        <span className="security__icon" aria-hidden="true">
          <MonitorSmartphone />
        </span>
        <div>
          <h3 className="section-title" id="security-devices">
            Aparelhos conectados
          </h3>
          <p className="subtle">
            {data
              ? `Sua conta pode ficar conectada em até ${data.limit} ${data.limit === 1 ? 'aparelho' : 'aparelhos'} ao mesmo tempo. Aparelhos sem uso há 30 dias deixam de contar.`
              : 'Computadores, celulares e navegadores em que a sua conta está conectada.'}
          </p>
        </div>
        {data && (
          <span className={`pill ${counted >= data.limit ? 'pill--warn' : 'pill--info'}`}>
            {counted}/{data.limit}
          </span>
        )}
      </header>
      {!data && !error && (
        <p className="muted security__loading">
          <LoaderCircle className="spinner" /> Carregando aparelhos…
        </p>
      )}
      {error && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          <DeviceList
            devices={data.devices}
            action={(device) =>
              device.current ? null : (
                <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void disconnect(device.id, device.label)}>
                  Desconectar
                </button>
              )
            }
          />
          <div>
            <button type="button" className="btn btn--sm btn--danger" disabled={busy} onClick={() => void disconnectOthers()}>
              <LogOut /> Sair de todos os outros aparelhos
            </button>
          </div>
          {!others.length && <p className="subtle security__note">Só este aparelho está conectado à sua conta.</p>}
        </>
      )}
    </section>
  );
}

/** Aba "Segurança" de Minha conta. */
export function SecurityPanel({
  session,
  role,
  onChange,
}: {
  session: Session;
  role: Role;
  onChange: (change: SecurityChange) => void;
}) {
  return (
    <div className="security">
      <TwoFactorSection session={session} role={role} onChange={onChange} />
      <DevicesSection token={session.access_token} />
    </div>
  );
}

/** Aba "Acessos" de Minha conta: últimos acessos e eventos de segurança (90 dias). */
export function AccessHistoryPanel({ token }: { token: string }) {
  const [log, setLog] = useState<AccessLog | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    myAccessLog(token)
      .then((next) => {
        if (!cancelled) setLog(next);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err, 'Não foi possível carregar o histórico.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error) {
    return (
      <p className="auth-form__notice auth-form__notice--danger" role="alert">
        {error}
      </p>
    );
  }
  if (!log) {
    return (
      <p className="muted security__loading">
        <LoaderCircle className="spinner" /> Carregando histórico…
      </p>
    );
  }

  const groups = groupAccesses(log.accesses);
  return (
    <div className="security">
      <section className="security__section" aria-labelledby="access-list">
        <header className="security__head">
          <span className="security__icon" aria-hidden="true">
            <History />
          </span>
          <div>
            <h3 className="section-title" id="access-list">
              Últimos acessos
            </h3>
            <p className="subtle">Cada vez que o IRONLab confirmou a sua sessão nos últimos 90 dias.</p>
          </div>
        </header>
        <ul className="access-list">
          {groups.map((group) => (
            <li key={`${group.at}-${group.device}`} className="access">
              <span className="access__when">
                {formatDateTime(group.at)}
                {group.count > 1 && (
                  <small>
                    {group.count} acessos desde {new Date(group.since).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </small>
                )}
              </span>
              <span className="access__what">
                <strong>
                  {group.device}
                  {group.current && <span className="pill pill--accent">Esta sessão</span>}
                </strong>
                <small>{group.ip ? `IP ${group.ip}` : 'IP não registrado'}</small>
              </span>
            </li>
          ))}
          {!groups.length && <li className="access access--empty">Nenhum acesso registrado.</li>}
        </ul>
      </section>

      <section className="security__section" aria-labelledby="access-events">
        <h3 className="section-title" id="access-events">
          Eventos de segurança
        </h3>
        <ul className="admin__audit">
          {log.events.map((event, index) => (
            <li key={`${event.at}-${index}`}>
              <span>{formatDateTime(event.at)}</span>
              <strong>{AUDIT_ACTIONS[event.action] ?? event.action}</strong>
              <small>{eventDetail(event)}</small>
            </li>
          ))}
          {!log.events.length && <li className="muted">Nenhum evento nos últimos 90 dias.</li>}
        </ul>
        <div className="callout callout--info">
          <ShieldAlert />
          <span>
            Não reconhece um acesso? Troque a senha na aba Conta, ative a verificação em duas etapas e use{' '}
            <strong>Sair de todos os outros aparelhos</strong> na aba Segurança.
          </span>
        </div>
      </section>
    </div>
  );
}
