import { useEffect, useState, type FormEvent } from 'react';
import { LoaderCircle, Upload } from 'lucide-react';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { fetchActiveTerms, TERMS_TITLES, type TermsKind, type TermsVersion } from '../auth/authApi';
import { listAudit, listTeams, publishTerms, type AdminTeam, type AuditEntry } from '../auth/adminApi';
import { AUDIT_ACTIONS, dateTime, errorMessage } from './format';

/** Auditoria de todo o IRONLab e publicação de novas versões dos termos. */
export default function AuditTab({ token }: { token: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [team, setTeam] = useState('');
  const [terms, setTerms] = useState<TermsVersion[]>([]);
  const [draft, setDraft] = useState<{ kind: TermsKind; version: string; body: string }>({ kind: 'uso', version: '', body: '' });
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listAudit(token, team || undefined), listTeams(token), fetchActiveTerms()])
      .then(([rows, allTeams, active]) => {
        if (cancelled) return;
        setEntries(rows);
        setTeams(allTeams);
        setTerms(active);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, 'Não foi possível carregar a auditoria.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, team, reload]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    const ok = await confirm({
      title: `Publicar ${TERMS_TITLES[draft.kind]} v${draft.version}?`,
      description: 'Todos que precisam deste termo terão de aceitá-lo de novo no próximo acesso, e o uso fica bloqueado até o aceite.',
      confirmLabel: 'Publicar',
    });
    if (!ok) return;
    try {
      await publishTerms(token, draft.kind, draft.version.trim(), draft.body);
      toast({ title: 'Nova versão publicada', tone: 'success' });
      setDraft({ kind: draft.kind, version: '', body: '' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Não publicado', description: errorMessage(err, ''), tone: 'danger' });
    }
  }

  if (error) return <p className="auth-form__notice auth-form__notice--danger">{error}</p>;

  return (
    <div className="admin__audit-tab">
      <section>
        <div className="admin__actions">
          <h4 className="admin__subtitle">Auditoria</h4>
          <select className="select" aria-label="Filtrar por equipe" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">Todas as equipes</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        {!entries ? (
          <p className="muted"><LoaderCircle className="spinner" /> Carregando…</p>
        ) : (
          <ul className="admin__audit">
            {entries.map((a) => (
              <li key={a.id}>
                <span>{dateTime(a.created_at)}</span>
                <strong>{AUDIT_ACTIONS[a.action] ?? a.action}</strong>
                <small>{[a.actor, a.target, a.team].filter(Boolean).join(' · ')}</small>
              </li>
            ))}
            {!entries.length && <li className="muted">Sem registros.</li>}
          </ul>
        )}
      </section>

      <section>
        <h4 className="admin__subtitle">Termos em vigor</h4>
        <ul className="admin__terms">
          {terms.map((t) => (
            <li key={t.id}>
              <strong>{TERMS_TITLES[t.kind]}</strong> v{t.version} <code title="SHA-256">{t.sha256.slice(0, 12)}…</code>
            </li>
          ))}
        </ul>
        <form className="admin__publish" onSubmit={publish}>
          <h4 className="admin__subtitle">Publicar nova versão</h4>
          <div className="admin__actions">
            <select className="select" aria-label="Termo" value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as TermsKind }))}>
              {(Object.keys(TERMS_TITLES) as TermsKind[]).map((k) => (
                <option key={k} value={k}>{TERMS_TITLES[k]}</option>
              ))}
            </select>
            <input className="input admin__version" required maxLength={20} placeholder="Versão (ex.: 1.1)" aria-label="Versão" value={draft.version} onChange={(e) => setDraft((d) => ({ ...d, version: e.target.value }))} />
          </div>
          <textarea className="textarea" required rows={8} placeholder="Texto completo em Markdown" aria-label="Texto do termo" value={draft.body} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} />
          <p className="subtle">Todos precisarão aceitar novamente. Destaque no texto as mudanças que reduzam direitos ou ampliem o uso de dados.</p>
          <button type="submit" className="btn btn--primary">
            <Upload /> Publicar versão
          </button>
        </form>
      </section>
    </div>
  );
}
