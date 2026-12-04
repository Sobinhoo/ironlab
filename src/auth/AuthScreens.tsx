import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, Cable, CloudOff, Eye, EyeOff, LoaderCircle, LogOut, ShieldCheck, Wrench } from 'lucide-react';
import { APP_VERSION } from '../lib/ids';
import {
  AuthError,
  NetworkError,
  getUser,
  requestPasswordRecovery,
  signInWithPassword,
  updatePassword,
  verifiedTotpFactors,
  verifyTotp,
  type Role,
  type Session,
} from './authApi';
import { DeviceList } from './DeviceList';
import { revokeMyDevice, type Device } from './securityApi';
import { OFFLINE_GRACE_MS } from './session';
import { isDesktopApp, openRequestAccessInBrowser, requestAccessUrl } from '../lib/platform';

function errorText(error: unknown): string {
  if (error instanceof NetworkError) {
    return 'Sem conexão com o servidor. Conecte-se à internet para entrar; depois o IRONLab funciona no Wi-Fi do robô.';
  }
  if (error instanceof AuthError || error instanceof Error) return error.message;
  return 'Ocorreu um erro inesperado.';
}

/** Ilustração da marca: o Control Hub real com cabos saindo das portas de motor. */
function HubIllustration() {
  return (
    <div className="auth-hub" aria-hidden="true">
      <svg className="auth-hub__cables" viewBox="0 0 520 380" preserveAspectRatio="none">
        <path d="M 30 150 C -40 150, -60 88, -140 88" />
        <path className="is-live" d="M 30 198 C -30 198, -70 196, -140 196" />
        <path d="M 30 248 C -40 248, -60 304, -140 304" />
      </svg>
      <img src="/control-hub.png" alt="" draggable={false} />
      <span className="auth-hub__chip" style={{ top: '20%' }}>
        <b>M0</b> frontLeft
      </span>
      <span className="auth-hub__chip is-live" style={{ top: '48%' }}>
        <b>M1</b> 312 rpm
      </span>
      <span className="auth-hub__chip" style={{ top: '77%' }}>
        <b>M2</b> armMotor
      </span>
    </div>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth">
      <section className="auth__brand">
        <img className="auth__logo" src="/branding/ironlab-logo.png" alt="IRONLab — MCI Lab" />
        <p className="auth__tagline">Mapa elétrico, telemetria ao vivo e histórico de manutenção do robô, num só lugar.</p>
        <HubIllustration />
        <ul className="auth__features">
          <li>
            <Cable /> Portas do Control Hub e dos Expansion Hubs
          </li>
          <li>
            <Activity /> RPM, potência e bateria pelo Wi-Fi do robô
          </li>
          <li>
            <Wrench /> Ocorrências e intervenções por atuador
          </li>
        </ul>
        <small className="auth__version">
          MCI Lab · versão {APP_VERSION}
          {!isDesktopApp() && (
            <>
              {' · '}
              <a href="/baixar/">Baixar para Windows ou celular</a>
            </>
          )}
        </small>
      </section>
      <section className="auth__panel">{children}</section>
    </main>
  );
}

function PasswordInput({
  value,
  onChange,
  autoComplete,
  id,
  minLength,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  id: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-group">
      <input
        id={id}
        className="input input--lg"
        type={visible ? 'text' : 'password'}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className="icon-btn"
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        title={visible ? 'Ocultar senha' : 'Mostrar senha'}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

export function LoginForm({
  onSignedIn,
  onRequestAccess,
  initialNotice,
}: {
  onSignedIn: (session: Session) => void;
  /** Abre o formulário público de adesão de equipe. */
  onRequestAccess?: () => void;
  initialNotice?: { tone: 'danger' | 'ok' | 'info'; text: string } | null;
}) {
  const [mode, setMode] = useState<'login' | 'recovery'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(initialNotice ?? null);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === 'login') {
        const session = await signInWithPassword(email, password);
        setPassword('');
        onSignedIn(session);
      } else {
        await requestPasswordRecovery(email);
        setNotice({
          tone: 'ok',
          text: 'Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.',
        });
      }
    } catch (error) {
      setNotice({ tone: 'danger', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate={false}>
      <div>
        <h1 className="auth-form__title">{mode === 'login' ? 'Entrar' : 'Recuperar acesso'}</h1>
        <p className="auth-form__lead">
          {mode === 'login'
            ? 'Use o e-mail cadastrado pela administração da equipe.'
            : 'Informe seu e-mail. Enviaremos um link para você criar uma nova senha.'}
        </p>
      </div>

      {offline && (
        <div className="callout callout--warn">
          <CloudOff />
          <span>
            Este computador está sem internet. O primeiro acesso precisa de conexão; depois disso o IRONLab
            funciona offline por até {OFFLINE_GRACE_MS / 86_400_000} dias.
          </span>
        </div>
      )}

      <label className="field">
        <span className="field__label">E-mail</span>
        <input
          className="input input--lg"
          type="email"
          required
          autoComplete="username"
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>

      {mode === 'login' && (
        <div className="field">
          <span className="field__label-row">
            <label className="field__label" htmlFor="login-password">
              Senha
            </label>
            <button
              type="button"
              className="auth-form__link"
              onClick={() => {
                setMode('recovery');
                setNotice(null);
              }}
            >
              Esqueci minha senha
            </button>
          </span>
          <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" />
        </div>
      )}

      {notice && (
        <p className={`auth-form__notice auth-form__notice--${notice.tone}`} role={notice.tone === 'danger' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
        {busy && <LoaderCircle className="spinner" />}
        {mode === 'login' ? 'Entrar no IRONLab' : 'Enviar link de recuperação'}
      </button>

      {mode === 'recovery' && (
        <button
          type="button"
          className="btn btn--ghost btn--block"
          onClick={() => {
            setMode('login');
            setNotice(null);
          }}
        >
          Voltar para o login
        </button>
      )}

      <p className="auth-form__footnote">Acesso exclusivo a integrantes autorizados.</p>
      {onRequestAccess && mode === 'login' && (
        <p className="auth-form__footnote">
          Sua equipe ainda não usa o IRONLab?{' '}
          <button
            type="button"
            className="auth-form__link"
            onClick={() => {
              if (!openRequestAccessInBrowser()) {
                onRequestAccess();
                return;
              }
              setNotice({
                tone: 'info',
                text: `O formulário de adesão abriu no seu navegador. Se ele não apareceu, acesse ${requestAccessUrl()}`,
              });
            }}
          >
            Solicitar acesso para minha equipe
          </button>
        </p>
      )}
    </form>
  );
}

export function SetPasswordForm({
  session,
  flow,
  onDone,
  onCancel,
  onNeedsMfa,
}: {
  session: Session;
  flow: 'invite' | 'recovery';
  onDone: () => void;
  onCancel: () => void;
  /** Conta com verificação em duas etapas: o Supabase pede o código antes de trocar a senha. */
  onNeedsMfa?: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mismatch = confirmation.length > 0 && confirmation !== password;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError('A senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await updatePassword(session.access_token, password);
      onDone();
    } catch (err) {
      if (err instanceof AuthError && err.code === 'insufficient_aal' && onNeedsMfa) {
        onNeedsMfa();
        return;
      }
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <div>
        <h1 className="auth-form__title">{flow === 'invite' ? 'Boas-vindas ao IRONLab' : 'Crie uma nova senha'}</h1>
        <p className="auth-form__lead">
          {flow === 'invite'
            ? `Defina a senha da conta ${session.user.email ?? ''} para concluir o convite.`
            : `Escolha a nova senha de ${session.user.email ?? 'sua conta'}.`}
        </p>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="new-password">
          Nova senha
        </label>
        <PasswordInput id="new-password" value={password} onChange={setPassword} autoComplete="new-password" minLength={8} />
        <span className="field__hint">Mínimo de 8 caracteres.</span>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="confirm-password">
          Repita a senha
        </label>
        <PasswordInput
          id="confirm-password"
          value={confirmation}
          onChange={setConfirmation}
          autoComplete="new-password"
          minLength={8}
        />
        {mismatch && <span className="field__error">As senhas não coincidem.</span>}
      </div>
      {error && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
        {busy && <LoaderCircle className="spinner" />}
        Salvar senha e entrar
      </button>
      <button type="button" className="btn btn--ghost btn--block" onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}

/** Campo do código de 6 dígitos do aplicativo autenticador. */
export function CodeInput({
  value,
  onChange,
  disabled,
  autoFocus,
  id,
}: {
  value: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  return (
    <input
      id={id}
      className="input input--lg input--code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      placeholder="000000"
      aria-describedby={id ? `${id}-hint` : undefined}
      autoFocus={autoFocus}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
    />
  );
}

/**
 * Segunda etapa do login: código do aplicativo autenticador. Ao confirmar,
 * a sessão passa a ter o nível aal2 e o servidor libera as funções do app.
 */
export function MfaForm({
  session,
  role,
  onVerified,
  onSignOut,
}: {
  session: Session;
  role: Role;
  onVerified: (session: Session) => void;
  onSignOut: (message?: string) => void;
}) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const inFlight = useRef(false);
  const callbacks = useRef({ onVerified, onSignOut });
  useEffect(() => {
    callbacks.current = { onVerified, onSignOut };
  });

  useEffect(() => {
    let cancelled = false;
    getUser(session.access_token)
      .then((user) => {
        if (cancelled) return;
        const verified = user.factors.filter((f) => f.status === 'verified');
        const totp = verifiedTotpFactors(user)[0];
        if (totp) setFactorId(totp.id);
        else if (verified.length) {
          setNotice('Sua conta usa um tipo de verificação que esta versão do IRONLab não reconhece. Fale com a Administração do IRONLab.');
        }
        // Sem autenticador (a Administração removeu): a senha volta a bastar.
        else callbacks.current.onVerified(session);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof AuthError) callbacks.current.onSignOut(error.message);
        else setNotice(errorText(error));
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  async function verify(digits: string) {
    if (!factorId || inFlight.current) return;
    if (digits.length !== 6) {
      setNotice('Digite os 6 dígitos que aparecem no aplicativo autenticador.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const next = await verifyTotp(session.access_token, factorId, digits, session);
      onVerified(next);
    } catch (error) {
      if (error instanceof AuthError && (error.code === 'session_not_found' || error.status === 401)) {
        onSignOut('Sua sessão terminou. Entre novamente.');
        return;
      }
      setNotice(errorText(error));
      setCode('');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      className="auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        void verify(code);
      }}
    >
      <div>
        <span className="auth-form__badge" aria-hidden="true">
          <ShieldCheck />
        </span>
        <h1 className="auth-form__title">Verificação em duas etapas</h1>
        <p className="auth-form__lead">
          Abra o aplicativo autenticador do seu celular e digite o código de 6 dígitos do IRONLab.
        </p>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="mfa-code">
          Código de verificação
        </label>
        <CodeInput
          id="mfa-code"
          autoFocus
          value={code}
          disabled={!factorId || busy}
          onChange={(digits) => {
            setCode(digits);
            if (digits.length === 6) void verify(digits);
          }}
        />
        <span className="field__hint" id="mfa-code-hint">
          O código muda a cada 30 segundos. Se não for aceito, confira se o relógio do celular está no horário automático.
        </span>
      </div>
      {notice && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {notice}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy || !factorId || code.length !== 6}>
        {(busy || !factorId) && <LoaderCircle className="spinner" />}
        Confirmar e entrar
      </button>
      <button type="button" className="auth-form__link auth-form__link--center" aria-expanded={help} onClick={() => setHelp((v) => !v)}>
        Perdi o acesso ao aplicativo autenticador
      </button>
      {help && (
        <p className="auth-form__notice auth-form__notice--info">
          {role === 'estudante'
            ? 'Fale com o técnico da sua equipe: ele pede à Administração do IRONLab para remover a verificação da sua conta. '
            : 'Peça à Administração do IRONLab para remover a verificação em duas etapas da sua conta. '}
          Depois, entre só com a senha e ative de novo com o celular novo, em Minha conta → Segurança.
        </p>
      )}
      <button type="button" className="btn btn--ghost btn--block" onClick={() => onSignOut()}>
        Entrar com outra conta
      </button>
    </form>
  );
}

/** Conta no limite de aparelhos: desconectar um aparelho antigo libera a entrada deste. */
export function DeviceLimitScreen({
  token,
  limit,
  devices,
  onRetry,
  onSignOut,
}: {
  token: string;
  limit: number;
  devices: Device[];
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const counted = devices.filter((d) => d.active).length;

  async function disconnect(id: string) {
    setBusyId(id);
    setError('');
    try {
      await revokeMyDevice(token, id);
      onRetry();
    } catch (err) {
      setError(errorText(err));
      setBusyId(null);
    }
  }

  return (
    <div className="auth-form auth-form--wide">
      <div>
        <h1 className="auth-form__title">Limite de aparelhos</h1>
        <p className="auth-form__lead">
          Sua conta já está conectada em {counted} {counted === 1 ? 'aparelho' : 'aparelhos'} e o limite da sua equipe é{' '}
          {limit}. Desconecte um aparelho que você não usa mais para entrar neste.
        </p>
      </div>
      <DeviceList
        devices={devices}
        action={(device) => (
          <button type="button" className="btn btn--sm" disabled={busyId !== null} onClick={() => void disconnect(device.id)}>
            {busyId === device.id ? <LoaderCircle className="spinner" /> : <LogOut />}
            Desconectar
          </button>
        )}
      />
      {error && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {error}
        </p>
      )}
      <p className="auth-form__footnote">
        Aparelhos sem uso há 30 dias deixam de contar. Não reconhece algum? Desconecte-o e troque sua senha em Minha conta.
      </p>
      <button type="button" className="btn btn--primary btn--lg btn--block" disabled={busyId !== null} onClick={onRetry}>
        Tentar de novo
      </button>
      <button type="button" className="btn btn--ghost btn--block" onClick={onSignOut}>
        Sair
      </button>
    </div>
  );
}

export function AuthSplash({ text }: { text: string }) {
  return (
    <main className="auth-splash" aria-busy="true">
      <img src="/branding/ironlab-logo.png" alt="IRONLab — MCI Lab" />
      <p>
        <LoaderCircle className="spinner" /> {text}
      </p>
    </main>
  );
}

export function ConfigMissing() {
  return (
    <AuthLayout>
      <div className="auth-form">
        <div>
          <h1 className="auth-form__title">Configure o acesso</h1>
          <p className="auth-form__lead">
            O IRONLab não encontrou as variáveis do Supabase. Sem elas, o mapa permanece protegido.
          </p>
        </div>
        <ol className="auth-steps">
          <li>
            Copie <code>.env.example</code> para <code>.env</code> na raiz do projeto.
          </li>
          <li>
            Preencha <code>VITE_SUPABASE_URL</code> (sem <code>/rest/v1</code>) e{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> com a chave publishable.
          </li>
          <li>Reinicie o servidor de desenvolvimento.</li>
        </ol>
        <p className="auth-form__footnote">Nunca use a chave service role no aplicativo.</p>
      </div>
    </AuthLayout>
  );
}
