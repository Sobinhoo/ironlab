import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useToast } from '../components/ui/feedbackContext';
import AccountDialog from './AccountDialog';
import {
  AuthError,
  NetworkError,
  authConfigured,
  fetchProfile,
  getUser,
  refreshSession,
  signOutRemote,
  type Profile,
  type Session,
} from './authApi';
import { AuthContext, type AuthContextValue, type AuthMode } from './AuthContext';
import { takeInitialRedirect } from './authRedirect';
import { AuthLayout, AuthSplash, ConfigMissing, LoginForm, SetPasswordForm } from './AuthScreens';
import MembersDialog from './MembersDialog';
import { offlineProfileFor, readStoredSession, storeCachedProfile, storeSession } from './session';

type Notice = { tone: 'danger' | 'ok' | 'info'; text: string };

type Phase =
  | { name: 'checking'; session: Session }
  | { name: 'signed-out'; notice?: Notice }
  | { name: 'set-password'; session: Session; flow: 'invite' | 'recovery' }
  | { name: 'ready'; session: Session; profile: Profile; mode: Exclude<AuthMode, 'dev'> };

const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true';
const REFRESH_MARGIN_MS = 90_000;
const OFFLINE_RETRY_MS = 60_000;

type Validation = { session: Session; profile: Profile; mode: 'online' | 'offline' };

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
    const profile = await fetchProfile(current.access_token, user.id);
    if (!profile) throw new AuthError('Esta conta não tem um perfil autorizado no IRONLab.', 403);
    if (!profile.active) throw new AuthError('Seu acesso está suspenso. Fale com a administração da equipe.', 403);
    storeCachedProfile({ userId: user.id, profile, validatedAt: Date.now() });
    return { session: current, profile, mode: 'online' };
  } catch (error) {
    if (error instanceof NetworkError) {
      const cached = offlineProfileFor(session);
      if (cached) return { session, profile: cached.profile, mode: 'offline' };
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
  const stored = readStoredSession();
  return stored ? { name: 'checking', session: stored } : { name: 'signed-out' };
}

function SupabaseAuth({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [dialog, setDialog] = useState<'members' | 'account' | null>(null);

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
        if (!cancelled) setPhase({ name: 'ready', ...result });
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
          setPhase({ name: 'ready', ...result });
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

  const readyProfile = phase.name === 'ready' ? phase.profile : null;
  const context = useMemo<AuthContextValue | null>(() => {
    if (!readyProfile || !readySession || !readyMode) return null;
    return {
      profile: readyProfile,
      email: readySession.user.email ?? null,
      mode: readyMode,
      isStaff: readyProfile.role === 'owner' || readyProfile.role === 'admin',
      signOut: () => signOut(readySession.access_token),
      openMembers: () => {
        if (readyMode === 'offline') {
          toast({
            title: 'Gestão de integrantes indisponível offline',
            description: 'Conecte-se à internet para convidar, suspender ou excluir contas.',
            tone: 'warning',
          });
          return;
        }
        setDialog('members');
      },
      openAccount: () => setDialog('account'),
    };
  }, [readyProfile, readySession, readyMode, signOut, toast]);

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

  if (phase.name === 'signed-out' || !context || phase.name !== 'ready') {
    return (
      <AuthLayout>
        <LoginForm
          initialNotice={phase.name === 'signed-out' ? phase.notice : null}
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
      {dialog === 'members' && context.isStaff && (
        <MembersDialog token={phase.session.access_token} me={phase.profile} onClose={() => setDialog(null)} />
      )}
      {dialog === 'account' && (
        <AccountDialog
          profile={phase.profile}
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
  const profile: Profile = useMemo(
    () => ({ id: 'dev-local', display_name: 'Desenvolvimento local', role: 'owner', active: true }),
    []
  );
  const context = useMemo<AuthContextValue>(
    () => ({
      profile,
      email: 'dev@localhost',
      mode: 'dev',
      isStaff: true,
      signOut: () =>
        toast({ title: 'Modo de desenvolvimento', description: 'Remova VITE_DEV_AUTH_BYPASS para usar o login real.' }),
      openMembers: () =>
        toast({
          title: 'Integrantes indisponíveis sem Supabase',
          description: 'O modo de desenvolvimento local não acessa o banco.',
          tone: 'warning',
        }),
      openAccount: () => setDialog(true),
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
