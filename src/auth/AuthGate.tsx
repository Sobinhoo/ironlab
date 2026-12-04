import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from '../components/ui/feedbackContext';
import AccountDialog, { type AccountTab } from './AccountDialog';
import {
  AuthError,
  NetworkError,
  SECURITY_EVENT,
  authConfigured,
  fetchMe,
  getUser,
  needsMfaCode,
  refreshSession,
  signOutRemote,
  type Me,
  type Role,
  type SecurityHint,
  type Session,
  type Team,
} from './authApi';
import { AuthContext, type AuthContextValue, type AuthMode } from './AuthContext';
import { takeInitialRedirect } from './authRedirect';
import {
  AuthLayout,
  AuthSplash,
  ConfigMissing,
  DeviceLimitScreen,
  LoginForm,
  MfaForm,
  SetPasswordForm,
} from './AuthScreens';
import { currentDevice } from './device';
import { deviceCheckin, deviceSignout, type Device } from './securityApi';
import { clearServerCaches } from '../team/useServerData';
import { offlineProfileFor, readCachedProfile, readStoredSession, storeCachedProfile, storeSession } from './session';
import RequestAccessForm from './request/RequestAccessForm';
import AdminPanel from '../admin/AdminPanel';
import { listRequests } from './adminApi';
import TeamDialog from './TeamDialog';
import TermsScreen from './TermsScreen';

type Notice = { tone: 'danger' | 'ok' | 'info'; text: string };

type PasswordFlow = 'invite' | 'recovery';

type Phase =
  | { name: 'checking'; session: Session }
  | { name: 'signed-out'; notice?: Notice }
  | { name: 'set-password'; session: Session; flow: PasswordFlow }
  /** Código do aplicativo autenticador. `resume`: volta para a troca de senha depois. */
  | { name: 'mfa'; session: Session; role: Role | null; resume?: PasswordFlow }
  | { name: 'device-limit'; session: Session; limit: number; devices: Device[] }
  | { name: 'terms'; session: Session; me: Me }
  | { name: 'request-access' }
  | { name: 'ready'; session: Session; me: Me; mode: Exclude<AuthMode, 'dev'> };

const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true';
const REFRESH_MARGIN_MS = 90_000;
const OFFLINE_RETRY_MS = 60_000;
/** Enquanto o app está aberto, o aparelho avisa o servidor que continua em uso. */
const HEARTBEAT_MS = 10 * 60_000;
const DEVICE_REVOKED_NOTICE = 'Este aparelho foi desconectado da sua conta. Entre novamente para continuar.';

type Gate = { kind: 'open' } | { kind: 'mfa' } | { kind: 'device-limit'; limit: number; devices: Device[] };

type Validation = {
  session: Session;
  me: Me;
  mode: 'online' | 'offline';
  gate: Gate;
  /** O registro do aparelho falhou (o servidor ainda decide se a sessão vale). */
  checkinError?: string;
};

type Registration = { kind: 'ok' } | { kind: 'mfa' } | { kind: 'limit'; limit: number; devices: Device[] } | { kind: 'failed'; error: string };

/** Registra este aparelho na sessão. Aparelho desconectado encerra a sessão. */
async function registerDevice(token: string): Promise<Registration> {
  let result;
  try {
    result = await deviceCheckin(token, currentDevice());
  } catch (error) {
    if (error instanceof AuthError && error.hint === 'mfa_required') return { kind: 'mfa' };
    // Falhar ao registrar não bloqueia aqui: quando a Administração exige aparelho
    // registrado, o próprio servidor recusa a sessão.
    return { kind: 'failed', error: error instanceof Error ? error.message : 'Erro desconhecido.' };
  }
  if (result.status === 'limit') return { kind: 'limit', limit: result.limit, devices: result.devices ?? [] };
  if (result.status === 'revoked') throw new AuthError(DEVICE_REVOKED_NOTICE, 403);
  return { kind: 'ok' };
}

/** Valida a sessão no servidor; sem rede, aceita o perfil em cache dentro do prazo. */
async function validateSession(session: Session): Promise<Validation> {
  try {
    let current = session;
    if (current.expires_at * 1000 < Date.now() + REFRESH_MARGIN_MS) {
      current = await refreshSession(current);
      storeSession(current);
    }
    const user = await getUser(current.access_token);
    if (user.id !== current.user.id) throw new AuthError('A identidade da sessão não corresponde.', 401);
    if (user.email && !current.user.email) current = { ...current, user: { ...current.user, email: user.email } };
    const me = await fetchMe(current.access_token);
    if (!me.profile.active) throw new AuthError('Seu acesso está suspenso. Fale com o técnico da sua equipe.', 403);
    if (me.team?.status === 'suspended') {
      throw new AuthError('O acesso da sua equipe está suspenso. O técnico foi informado pela Administração do IRONLab.', 403);
    }
    if (needsMfaCode(me)) return { session: current, me, mode: 'online', gate: { kind: 'mfa' } };
    const registration = await registerDevice(current.access_token);
    if (registration.kind === 'mfa') return { session: current, me, mode: 'online', gate: { kind: 'mfa' } };
    if (registration.kind === 'limit') {
      return { session: current, me, mode: 'online', gate: { kind: 'device-limit', limit: registration.limit, devices: registration.devices } };
    }
    // Com termos pendentes não há acesso offline: o cache só guarda contas liberadas.
    storeCachedProfile(me.pending_terms.length === 0 ? { userId: user.id, me, validatedAt: Date.now() } : null);
    return {
      session: current,
      me,
      mode: 'online',
      gate: { kind: 'open' },
      ...(registration.kind === 'failed' ? { checkinError: registration.error } : {}),
    };
  } catch (error) {
    if (error instanceof NetworkError) {
      const cached = offlineProfileFor(session);
      if (cached) return { session, me: cached.me, mode: 'offline', gate: { kind: 'open' } };
      throw new Error(
        'Sem conexão com o servidor e sem acesso offline válido neste computador. Conecte-se à internet para entrar.'
      );
    }
    throw error;
  }
}

/** Próxima tela depois de validar a sessão. */
function phaseAfter(result: Validation): Phase {
  const { session, me } = result;
  if (result.gate.kind === 'mfa') return { name: 'mfa', session, role: me.profile.role };
  if (result.gate.kind === 'device-limit') {
    return { name: 'device-limit', session, limit: result.gate.limit, devices: result.gate.devices };
  }
  if (me.pending_terms.length > 0) return { name: 'terms', session, me };
  return { name: 'ready', session, me, mode: result.mode };
}

function initialPhase(): Phase {
  const redirect = takeInitialRedirect();
  if (redirect?.kind === 'session') {
    storeSession(redirect.session);
    if (redirect.flow === 'invite' || redirect.flow === 'recovery') {
      return { name: 'set-password', session: redirect.session, flow: redirect.flow };
    }
    return { name: 'checking', session: redirect.session };
  }
  if (redirect?.kind === 'error') return { name: 'signed-out', notice: { tone: 'danger', text: redirect.message } };
  if (takeRequestAccessLink()) return { name: 'request-access' };
  return sessionOrSignedOut();
}

function sessionOrSignedOut(): Phase {
  const stored = readStoredSession();
  return stored ? { name: 'checking', session: stored } : { name: 'signed-out' };
}

/** Link direto para o formulário de adesão (?solicitar), usado pelo app desktop. Limpa o parâmetro. */
function takeRequestAccessLink(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('solicitar')) return false;
  url.searchParams.delete('solicitar');
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  return true;
}

function SupabaseAuth({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [dialog, setDialog] = useState<'team' | 'admin' | 'account' | null>(null);
  const [accountTab, setAccountTab] = useState<AccountTab>('conta');
  /** Erro do último registro de aparelho (null = registrado). */
  const checkinFailure = useRef<string | null>(null);
  const lastDeviceRecheck = useRef(0);

  /**
   * Encerra a sessão. Com token, libera a vaga deste aparelho e encerra só esta
   * sessão no servidor (os outros aparelhos continuam conectados).
   */
  const signOut = useCallback((token: string | null, notice?: Notice) => {
    if (token) void deviceSignout(token).then(() => signOutRemote(token, 'local'));
    storeSession(null);
    storeCachedProfile(null);
    clearServerCaches();
    setDialog(null);
    setPhase({ name: 'signed-out', notice });
  }, []);

  // Validação inicial (ou após login / definição de senha).
  useEffect(() => {
    if (phase.name !== 'checking') return;
    let cancelled = false;
    validateSession(phase.session)
      .then((result) => {
        if (cancelled) return;
        if (result.mode === 'online') checkinFailure.current = result.checkinError ?? null;
        setPhase(phaseAfter(result));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        storeSession(null);
        clearServerCaches();
        setPhase({
          name: 'signed-out',
          notice: { tone: 'danger', text: error instanceof Error ? error.message : 'Não foi possível validar a sessão.' },
        });
      });
    return () => {
      cancelled = true;
    };
  }, [phase]);

  // Renova o token antes de expirar enquanto o app está aberto.
  const readySession = phase.name === 'ready' ? phase.session : null;
  const readyMode = phase.name === 'ready' ? phase.mode : null;
  useEffect(() => {
    if (!readySession || readyMode !== 'online') return;
    const delay = Math.max(5_000, readySession.expires_at * 1000 - Date.now() - REFRESH_MARGIN_MS);
    const timer = window.setTimeout(() => {
      refreshSession(readySession)
        .then((next) => {
          storeSession(next);
          setPhase((p) => (p.name === 'ready' ? { ...p, session: next } : p));
        })
        .catch((error: unknown) => {
          if (error instanceof NetworkError) {
            setPhase((p) => (p.name === 'ready' ? { ...p, mode: 'offline' } : p));
          } else {
            signOut(null, { tone: 'info', text: 'Sua sessão expirou. Entre novamente.' });
          }
        });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [readySession, readyMode, signOut]);

  // Offline: tenta revalidar quando a rede volta e a cada minuto.
  useEffect(() => {
    if (!readySession || readyMode !== 'offline') return;
    let cancelled = false;
    const attempt = () => {
      validateSession(readySession)
        .then((result) => {
          if (cancelled || result.mode !== 'online') return;
          checkinFailure.current = result.checkinError ?? null;
          setPhase(phaseAfter(result));
          toast({ title: 'Conexão com o servidor restabelecida', tone: 'success' });
        })
        .catch((error: unknown) => {
          if (cancelled || error instanceof NetworkError) return;
          if (error instanceof AuthError) {
            signOut(null, { tone: 'danger', text: error.message });
          }
        });
    };
    const interval = window.setInterval(attempt, OFFLINE_RETRY_MS);
    window.addEventListener('online', attempt);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('online', attempt);
    };
  }, [readySession, readyMode, signOut, toast]);

  // Aparelho em uso: atualiza o "visto por último" e descobre se foi desconectado.
  useEffect(() => {
    if (!readySession || readyMode !== 'online') return;
    const token = readySession.access_token;
    const timer = window.setInterval(() => {
      deviceCheckin(token, currentDevice())
        .then((result) => {
          if (result.status === 'revoked') signOut(null, { tone: 'danger', text: DEVICE_REVOKED_NOTICE });
          else if (result.status === 'limit') {
            setDialog(null);
            setPhase((p) =>
              p.name === 'ready' ? { name: 'device-limit', session: p.session, limit: result.limit, devices: result.devices ?? [] } : p
            );
          } else checkinFailure.current = null;
        })
        .catch(() => undefined);
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [readySession, readyMode, signOut]);

  // O servidor recusou a sessão por segurança (em qualquer chamada do app).
  useEffect(() => {
    if (phase.name !== 'ready' || phase.mode !== 'online') return;
    const { session, me } = phase;
    const onSecurity = (event: Event) => {
      const hint = (event as CustomEvent<{ hint: SecurityHint }>).detail?.hint;
      if (hint === 'device_revoked') {
        signOut(null, { tone: 'danger', text: DEVICE_REVOKED_NOTICE });
      } else if (hint === 'mfa_required') {
        // A verificação em duas etapas foi ativada em outro aparelho: falta o código nesta sessão.
        setDialog(null);
        setPhase({ name: 'mfa', session, role: me.profile.role });
      } else if (hint === 'device_required') {
        const failure = checkinFailure.current;
        if (failure || Date.now() - lastDeviceRecheck.current < 60_000) {
          signOut(session.access_token, {
            tone: 'danger',
            text: `Não foi possível registrar este aparelho${failure ? ` (${failure})` : ''}. Atualize o IRONLab e entre novamente.`,
          });
          return;
        }
        lastDeviceRecheck.current = Date.now();
        setDialog(null);
        setPhase({ name: 'checking', session });
      }
    };
    window.addEventListener(SECURITY_EVENT, onSecurity);
    return () => window.removeEventListener(SECURITY_EVENT, onSecurity);
  }, [phase, signOut]);

  const readyMe = phase.name === 'ready' ? phase.me : null;

  /** Sessão nova (código confirmado) ou verificação em duas etapas ligada/desligada em Minha conta. */
  const updateSecurity = useCallback((change: { session?: Session; mfa: boolean }) => {
    if (change.session) storeSession(change.session);
    setPhase((p) => {
      if (p.name !== 'ready') return p;
      const session = change.session ?? p.session;
      const aal = change.session ? 'aal2' : p.me.security?.aal ?? 'aal1';
      return { ...p, session, me: { ...p.me, security: { mfa: change.mfa, aal } } };
    });
  }, []);

  /** Equipe atualizada (ex.: cores do mapa): vale na hora e também no acesso offline. */
  const updateTeam = useCallback((team: Team) => {
    setPhase((p) => {
      if (p.name !== 'ready' || JSON.stringify(p.me.team) === JSON.stringify(team)) return p;
      return { ...p, me: { ...p.me, team } };
    });
    const cached = readCachedProfile();
    if (cached && cached.me.team?.id === team.id) storeCachedProfile({ ...cached, me: { ...cached.me, team } });
  }, []);

  // Contador de pedidos pendentes para a Administração geral.
  const [pendingRequests, setPendingRequests] = useState(0);
  const [pendingTick, setPendingTick] = useState(0);
  const readyIsAdmin = readyMe?.profile.role === 'admin_geral';
  useEffect(() => {
    if (!readySession || readyMode !== 'online' || !readyIsAdmin) return;
    let cancelled = false;
    listRequests(readySession.access_token)
      .then((rows) => {
        if (!cancelled) setPendingRequests(rows.length);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [readySession, readyMode, readyIsAdmin, pendingTick]);
  const context = useMemo<AuthContextValue | null>(() => {
    if (!readyMe || !readySession || !readyMode) return null;
    const needsInternet = (what: string) =>
      toast({ title: `${what} indisponível offline`, description: 'Conecte-se à internet para continuar.', tone: 'warning' });
    const manages = readyMe.profile.role === 'admin_geral' || readyMe.profile.role === 'tecnico';
    return {
      profile: readyMe.profile,
      team: readyMe.team,
      email: readySession.user.email ?? null,
      mode: readyMode,
      isAdminGeral: readyMe.profile.role === 'admin_geral',
      isTecnico: readyMe.profile.role === 'tecnico',
      signOut: () => signOut(readySession.access_token),
      openTeam: () => (readyMode === 'offline' ? needsInternet('Minha equipe') : setDialog('team')),
      openAdmin: () => (readyMode === 'offline' ? needsInternet('Administração') : setDialog('admin')),
      openAccount: (tab: AccountTab = 'conta') => {
        setAccountTab(tab);
        setDialog('account');
      },
      pendingRequests: readyIsAdmin ? pendingRequests : 0,
      accessToken: readySession.access_token,
      securityNudge: readyMode === 'online' && manages && readyMe.security?.mfa === false,
    };
  }, [readyMe, readySession, readyMode, signOut, toast, readyIsAdmin, pendingRequests]);

  if (phase.name === 'checking') return <AuthSplash text="Verificando sua sessão…" />;

  if (phase.name === 'set-password') {
    return (
      <AuthLayout>
        <SetPasswordForm
          session={phase.session}
          flow={phase.flow}
          onDone={() => setPhase({ name: 'checking', session: phase.session })}
          onCancel={() => signOut(phase.session.access_token)}
          onNeedsMfa={() => setPhase({ name: 'mfa', session: phase.session, role: null, resume: phase.flow })}
        />
      </AuthLayout>
    );
  }

  if (phase.name === 'mfa') {
    return (
      <AuthLayout>
        <MfaForm
          session={phase.session}
          role={phase.role ?? 'estudante'}
          onVerified={(next) => {
            storeSession(next);
            setPhase(phase.resume ? { name: 'set-password', session: next, flow: phase.resume } : { name: 'checking', session: next });
          }}
          onSignOut={(message) => signOut(phase.session.access_token, message ? { tone: 'info', text: message } : undefined)}
        />
      </AuthLayout>
    );
  }

  if (phase.name === 'device-limit') {
    return (
      <AuthLayout>
        <DeviceLimitScreen
          token={phase.session.access_token}
          limit={phase.limit}
          devices={phase.devices}
          onRetry={() => setPhase({ name: 'checking', session: phase.session })}
          onSignOut={() => signOut(phase.session.access_token)}
        />
      </AuthLayout>
    );
  }

  if (phase.name === 'terms') {
    return (
      <AuthLayout>
        <TermsScreen
          me={phase.me}
          token={phase.session.access_token}
          onAccepted={() => setPhase({ name: 'checking', session: phase.session })}
          onSignOut={() => signOut(phase.session.access_token)}
        />
      </AuthLayout>
    );
  }

  if (phase.name === 'request-access') {
    return (
      <AuthLayout>
        <RequestAccessForm onBack={() => setPhase(sessionOrSignedOut())} />
      </AuthLayout>
    );
  }

  if (phase.name === 'signed-out' || !context || phase.name !== 'ready') {
    return (
      <AuthLayout>
        <LoginForm
          initialNotice={phase.name === 'signed-out' ? phase.notice : null}
          onRequestAccess={() => setPhase({ name: 'request-access' })}
          onSignedIn={(session) => {
            storeSession(session);
            setPhase({ name: 'checking', session });
          }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthContext.Provider value={context}>
      {children}
      {dialog === 'team' && phase.me.team && (
        <TeamDialog
          token={phase.session.access_token}
          me={phase.me.profile}
          team={phase.me.team}
          onTeamChanged={updateTeam}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'admin' && context.isAdminGeral && (
        <AdminPanel
          token={phase.session.access_token}
          pending={pendingRequests}
          onPendingChanged={() => setPendingTick((n) => n + 1)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'account' && (
        <AccountDialog
          profile={phase.me.profile}
          email={context.email}
          mode={phase.mode}
          session={phase.mode === 'online' ? phase.session : null}
          security={phase.me.security ?? null}
          initialTab={accountTab}
          onSecurityChange={updateSecurity}
          onSignOut={() => signOut(phase.session.access_token)}
          onClose={() => setDialog(null)}
        />
      )}
    </AuthContext.Provider>
  );
}

/** Somente em `npm run dev` com VITE_DEV_AUTH_BYPASS=true. Removido do build de produção. */
function DevAuth({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const profile: Me['profile'] = useMemo(
    () => ({ id: 'dev-local', display_name: 'Desenvolvimento local', role: 'admin_geral', active: true, protected: false }),
    []
  );
  const context = useMemo<AuthContextValue>(
    () => ({
      profile,
      email: 'dev@localhost',
      mode: 'dev',
      team: null,
      isAdminGeral: true,
      isTecnico: false,
      signOut: () =>
        toast({ title: 'Modo de desenvolvimento', description: 'Remova VITE_DEV_AUTH_BYPASS para usar o login real.' }),
      openTeam: () =>
        toast({ title: 'Equipe indisponível sem Supabase', description: 'O modo de desenvolvimento local não acessa o banco.', tone: 'warning' }),
      openAdmin: () =>
        toast({ title: 'Administração indisponível sem Supabase', description: 'O modo de desenvolvimento local não acessa o banco.', tone: 'warning' }),
      openAccount: () => setDialog(true),
      pendingRequests: 0,
      accessToken: null,
      securityNudge: false,
    }),
    [profile, toast]
  );
  return (
    <AuthContext.Provider value={context}>
      {children}
      {dialog && (
        <AccountDialog
          profile={profile}
          email={context.email}
          mode="dev"
          session={null}
          security={null}
          onSignOut={context.signOut}
          onClose={() => setDialog(false)}
        />
      )}
    </AuthContext.Provider>
  );
}

export default function AuthGate({ children }: { children: ReactNode }) {
  if (DEV_BYPASS) return <DevAuth>{children}</DevAuth>;
  if (!authConfigured) return <ConfigMissing />;
  return <SupabaseAuth>{children}</SupabaseAuth>;
}
