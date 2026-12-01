import { useState, type FormEvent } from 'react';
import { CloudOff, KeyRound, LoaderCircle, LogOut } from 'lucide-react';
import Dialog from '../components/ui/Dialog';
import { useToast } from '../components/ui/feedbackContext';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, updatePassword, type Profile } from './authApi';
import { initials, type AuthMode } from './AuthContext';

type Props = {
  profile: Profile;
  email: string | null;
  mode: AuthMode;
  token: string | null;
  onSignOut: () => void;
  onClose: () => void;
};

/** "Minha conta": disponível para todas as funções, não só administradores. */
export default function AccountDialog({ profile, email, mode, token, onSignOut, onClose }: Props) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canChangePassword = mode === 'online' && token !== null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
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
    <Dialog title="Minha conta" size="sm" onClose={onClose}>
      <div className="account">
        <div className="account__identity">
          <span className="avatar avatar--lg" aria-hidden="true">
            {initials(profile.display_name)}
          </span>
          <div>
            <strong>{profile.display_name}</strong>
            <span>{email ?? 'E-mail indisponível'}</span>
            <span className="pill pill--accent">{ROLE_LABELS[profile.role]}</span>
          </div>
        </div>
        <p className="subtle account__role">{ROLE_DESCRIPTIONS[profile.role]}</p>

        {mode === 'offline' && (
          <div className="callout callout--warn">
            <CloudOff />
            <span>
              <strong>Sem conexão com o servidor.</strong> Você continua com acesso ao mapa, à telemetria e às sessões.
              Alterações de conta voltam a funcionar quando houver internet.
            </span>
          </div>
        )}
        {mode === 'dev' && (
          <div className="callout callout--info">
            <KeyRound />
            <span>Modo de desenvolvimento local: autenticação do Supabase desativada.</span>
          </div>
        )}

        {canChangePassword && (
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
        )}

        <div className="account__footer">
          <button type="button" className="btn btn--danger" onClick={onSignOut}>
            <LogOut /> Sair da conta
          </button>
        </div>
      </div>
    </Dialog>
  );
}
