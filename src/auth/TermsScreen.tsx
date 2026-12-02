import { useEffect, useMemo, useState } from 'react';
import { FileText, LoaderCircle } from 'lucide-react';
import { acceptTerms, fetchActiveTerms, TERMS_TITLES, type Me, type TermsVersion } from './authApi';
import TermsMarkdown from './TermsMarkdown';

/**
 * Aceite dos termos no primeiro acesso e a cada versão nova. O app só libera o
 * uso depois que todos os termos exigidos para o papel forem aceitos; o
 * servidor confere de novo em cada função (iron_require).
 */
export default function TermsScreen({
  me,
  token,
  onAccepted,
  onSignOut,
}: {
  me: Me;
  token: string;
  onAccepted: () => void;
  onSignOut: () => void;
}) {
  const [texts, setTexts] = useState<TermsVersion[] | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(me.pending_terms[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchActiveTerms()
      .then((all) => {
        if (!cancelled) setTexts(all);
      })
      .catch(() => {
        if (!cancelled) setError('Não foi possível carregar os termos. Verifique a conexão e tente de novo.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pending = useMemo(
    () => me.pending_terms.map((ref) => ({ ref, text: texts?.find((t) => t.id === ref.id) })),
    [me.pending_terms, texts]
  );
  const allChecked = pending.every(({ ref }) => checked[ref.id]);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await acceptTerms(token, me.pending_terms.map((t) => t.id));
      onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar o aceite.');
      setBusy(false);
    }
  }

  return (
    <div className="auth-form terms-screen">
      <div>
        <h1 className="auth-form__title">Termos do IRONLab</h1>
        <p className="auth-form__lead">
          Olá, {me.profile.display_name}. Para continuar, leia e aceite {pending.length === 1 ? 'o documento' : 'os documentos'}{' '}
          abaixo. Registramos a versão e a data do seu aceite.
        </p>
      </div>

      {pending.map(({ ref, text }) => (
        <section key={ref.id} className="terms-screen__doc">
          <button
            type="button"
            className="terms-screen__toggle"
            aria-expanded={open === ref.id}
            onClick={() => setOpen(open === ref.id ? null : ref.id)}
          >
            <FileText aria-hidden="true" />
            <span>
              {TERMS_TITLES[ref.kind]} <small>v{ref.version}</small>
            </span>
          </button>
          {open === ref.id && (
            <div className="terms-screen__body" tabIndex={0}>
              {text ? <TermsMarkdown markdown={text.body_md} /> : <LoaderCircle className="spinner" aria-label="Carregando" />}
            </div>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={Boolean(checked[ref.id])}
              disabled={!text}
              onChange={(event) => setChecked((c) => ({ ...c, [ref.id]: event.target.checked }))}
            />
            <span>
              Li e aceito {ref.kind === 'privacidade' ? 'e estou ciente da' : 'o documento'} {TERMS_TITLES[ref.kind]} (v{ref.version}).
            </span>
          </label>
        </section>
      ))}

      {error && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!allChecked || busy} onClick={submit}>
        {busy && <LoaderCircle className="spinner" />}
        Continuar
      </button>
      <button type="button" className="btn btn--ghost btn--block" onClick={onSignOut}>
        Sair
      </button>
    </div>
  );
}
