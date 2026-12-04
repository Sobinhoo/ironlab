import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useToast } from '../components/ui/feedbackContext';
import AccountDialog from './AccountDialog';
import {
  AuthError,
  NetworkError,
  authConfigured,
  fetchMe,
  getUser,
  refreshSession,
  signOutRemote,
  type Me,
  type Session,
  type Team,
} from './authApi';
import { AuthContext, type AuthContextValue, type AuthMode } from './AuthContext';
import { takeInitialRedirect } from './authRedirect';
import { AuthLayout, AuthSplash, ConfigMissing, LoginForm, SetPasswordForm } from './AuthScreens';
import { offlineProfileFor, readCachedProfile, readStoredSession, storeCachedProfile, storeSession } from './session';
import RequestAccessForm from './request/RequestAccessForm';
import AdminPanel from '../admin/AdminPanel';
import { listRequests } from './adminApi';
import TeamDialog from './TeamDialog';
import TermsScreen from './TermsScreen';

type Notice = { tone: 'danger' | 'ok' | 'info'; text: string };

type Phase =
  | { name: 'checking'; session: Session }
  | { name: 'signed-out'; notice?: Notice }
  | { name: 'set-password'; session: Session; flow: 'invite' | 'recovery' }
  | { name: 'terms'; session: Session; me: Me }
  | { name: 'request-access' }
  | { name: 'ready'; session: Session; me: Me; mode: Exclude<AuthMode, 'dev'> };

const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true';
const REFRESH_MARGIN_MS = 90_000;
const OFFLINE_RETRY_MS = 60_000;

type Validation = { session: Session; me: Me; mode: 'online' | 'offline' };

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
    // Com termos pendentes não há acesso offline: o cache só guarda contas liberadas.
    storeCachedProfile(me.pending_terms.length === 0 ? { userId: user.id, me, validatedAt: Date.now() } : null);
    return { session: current, me, mode: 'online' };
  } catch (error) {
    if (error instanceof NetworkError) {
      const cached = offlineProfileFor(session);
      if (cached) return { session, me: cached.me, mode: 'offline' };
      throw new Error(
        'Sem conexão com o servidor e sem acesso offline válido neste computador. Conecte-se à internet para entrar.'
      );
    }
    throw error;
  }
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

  /** Encerra a sessão. Com token, também revoga o refresh token no servidor. */
  const signOut = useCallback((token: string | null, notice?: Notice) => {
    if (token) void signOutRemote(token);
    storeSession(null);
    storeCachedProfile(null);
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
        if (result.me.pending_terms.length > 0) setPhase({ name: 'terms', session: result.session, me: result.me });
        else setPhase({ name: 'ready', ...result });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        storeSession(null);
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
          if (result.me.pending_terms.length > 0) setPhase({ name: 'terms', session: result.session, me: result.me });
          else setPhase({ name: 'ready', ...result });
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

  const readyMe = phase.name === 'ready' ? phase.me : null;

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
      openAccount: () => setDialog('account'),
      pendingRequests: readyIsAdmin ? pendingRequests : 0,
      accessToken: readySession.access_token,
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
          token={phase.mode === 'online' ? phase.session.access_token : null}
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
          token={null}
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
