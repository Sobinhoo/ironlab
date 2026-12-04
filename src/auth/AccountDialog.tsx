import { useState, type FormEvent } from 'react';
import { CloudOff, KeyRound, LoaderCircle, LogOut } from 'lucide-react';
import Dialog from '../components/ui/Dialog';
import { useToast } from '../components/ui/feedbackContext';
import { Tabs } from '../components/ui/primitives';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, updatePassword, type Profile, type SecurityState, type Session } from './authApi';
import { initials, type AuthMode } from './AuthContext';
import { AccessHistoryPanel, SecurityPanel, type SecurityChange } from './SecurityPanel';

export type AccountTab = 'conta' | 'seguranca' | 'acessos';

type Props = {
  profile: Profile;
  email: string | null;
  mode: AuthMode;
  /** Sessão atual (null offline ou no modo de desenvolvimento). */
  session: Session | null;
  security: SecurityState | null;
  initialTab?: AccountTab;
  onSecurityChange?: (change: SecurityChange) => void;
  onSignOut: () => void;
  onClose: () => void;
};

function PasswordSection({ token }: { token: string }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    if (password !== confirmation) return setError('As senhas não coincidem.');
    setBusy(true);
    setError('');
    try {
      await updatePassword(token, password);
      setPassword('');
      setConfirmation('');
      toast({ title: 'Senha alterada', tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a senha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-grid" onSubmit={submit}>
      <h3 className="section-title">Alterar senha</h3>
      <label className="field">
        <span className="field__label">Nova senha</span>
        <input
          className="input"
          type="password"
          minLength={8}
          required
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <label className="field">
        <span className="field__label">Repita a nova senha</span>
        <input
          className="input"
          type="password"
          minLength={8}
          required
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
      </label>
      {error && <span className="field__error">{error}</span>}
      <div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? <LoaderCircle className="spinner" /> : <KeyRound />}
          Alterar senha
        </button>
      </div>
    </form>
  );
}

/** "Minha conta": disponível para todas as funções, não só administradores. */
export default function AccountDialog({
  profile,
  email,
  mode,
  session,
  security,
  initialTab = 'conta',
  onSecurityChange,
  onSignOut,
  onClose,
}: Props) {
  const online = mode === 'online' && session !== null;
  const [tab, setTab] = useState<AccountTab>(online ? initialTab : 'conta');
  const nudge = online && security?.mfa === false && (profile.role === 'tecnico' || profile.role === 'admin_geral');

  return (
    <Dialog title="Minha conta" size={online ? 'md' : 'sm'} onClose={onClose}>
      <div className="account">
        <div className="account__identity">
          <span className="avatar avatar--lg" aria-hidden="true">
            {initials(profile.display_name)}
          </span>
          <div>
            <strong>{profile.display_name}</strong>
            <span>{email ?? 'E-mail indisponível'}</span>
            <span className="account__pills">
              <span className="pill pill--accent">{ROLE_LABELS[profile.role]}</span>
              {online && security?.mfa && <span className="pill pill--ok">Duas etapas ativa</span>}
            </span>
          </div>
        </div>

        {online && (
          <Tabs<AccountTab>
            label="Seções de Minha conta"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'conta', label: 'Conta' },
              { id: 'seguranca', label: nudge ? 'Segurança •' : 'Segurança' },
              { id: 'acessos', label: 'Acessos' },
            ]}
          />
        )}

        {tab === 'conta' && (
          <>
            <p className="subtle account__role">{ROLE_DESCRIPTIONS[profile.role]}</p>

            {mode === 'offline' && (
              <div className="callout callout--warn">
                <CloudOff />
                <span>
                  <strong>Sem conexão com o servidor.</strong> Você continua com acesso ao mapa, à telemetria e às sessões.
                  Alterações de conta, aparelhos e verificação em duas etapas voltam a funcionar quando houver internet.
                </span>
              </div>
            )}
            {mode === 'dev' && (
              <div className="callout callout--info">
                <KeyRound />
                <span>Modo de desenvolvimento local: autenticação do Supabase desativada.</span>
              </div>
            )}

            {online && <PasswordSection token={session.access_token} />}
          </>
        )}

        {tab === 'seguranca' && online && (
          <SecurityPanel session={session} role={profile.role} onChange={(change) => onSecurityChange?.(change)} />
        )}
        {tab === 'acessos' && online && <AccessHistoryPanel token={session.access_token} />}

        <div className="account__footer">
          <button type="button" className="btn btn--danger" onClick={onSignOut}>
            <LogOut /> Sair da conta
          </button>
        </div>
      </div>
    </Dialog>
  );
}
