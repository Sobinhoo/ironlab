import { useState, type FormEvent } from 'react';
import { BadgeCheck, FileDown, NotebookPen, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import type { TeamMember } from '../../auth/teamApi';
import { formatDateTime, formatRelative } from '../../lib/format';
import { fileSlug } from '../../reports/csv';
import { ReportDocument, ReportSection, ReportStats } from '../../reports/ReportDocument';
import { presetPeriod, seasonOf, type PeriodPreset, type ReportPeriod } from '../../reports/period';
import { usePrint } from '../../reports/usePrint';
import {
  compareEntries,
  dayLabel,
  filterJournal,
  formatEntryDate,
  formatHours,
  formatMinutes,
  groupByMonth,
  journalCSV,
  totalMinutes,
  trimJournalForCache,
  upsertEntry,
} from '../../team/journal';
import {
  JOURNAL_CATEGORY_LABELS,
  deleteJournalEntry,
  listJournal,
  reviewJournalEntry,
  saveJournalEntry,
  type JournalCategory,
  type JournalDraft,
  type JournalEntry,
} from '../../team/teamWorkApi';
import { useServerData } from '../../team/useServerData';
import { todayKey } from '../../utils/notes';
import { downloadFile } from '../../utils/testSessions';
import Dialog from '../ui/Dialog';
import { useConfirm, useToast } from '../ui/feedbackContext';
import { EmptyState, Field } from '../ui/primitives';
import { cacheKeyFor, errorText, isConflict, useTeamMembers } from '../../team/teamShared';
import { SyncNotice, SyncStamp, TeamWorkGate } from './teamWork';

const LEAD =
  'O caderno de engenharia da equipe: reuniões, decisões, testes e aprendizados, com data, participantes e próximos passos. Vira PDF para o portfólio.';

type Preset = Exclude<PeriodPreset, 'custom'>;
type SaveResult = { ok: true } | { ok: false; conflict: boolean; message: string };

export default function JournalView() {
  return (
    <TeamWorkGate title="Diário de engenharia" icon={<NotebookPen />} lead={LEAD}>
      <Journal />
    </TeamWorkGate>
  );
}

function Journal() {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const token = auth.accessToken;
  const userId = auth.profile.id;
  const journal = useServerData<JournalEntry[]>({
    cacheKey: cacheKeyFor(auth, 'journal'),
    token,
    load: listJournal,
    trimCache: trimJournalForCache,
  });
  const { members, all: everyone } = useTeamMembers();
  const { print, portal } = usePrint();

  const [now, setNow] = useState(() => new Date());
  const [preset, setPreset] = useState<Preset>('season');
  const [category, setCategory] = useState<JournalCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);

  const canEdit = Boolean(token) && !journal.offline && journal.data !== null;
  const all = journal.data ?? [];
  const period = presetPeriod(preset, now);
  const season = seasonOf(now);
  const visible = filterJournal(all, { period, category, query, pendingReview: pendingOnly });
  const groups = groupByMonth(visible);
  const pendingCount = filterJournal(all, { period, category: 'all', query: '', pendingReview: true }).length;
  const minutes = totalMinutes(visible);
  const viewingEntry = viewing ? all.find((entry) => entry.id === viewing) ?? null : null;
  const editingEntry = editing?.id ? all.find((entry) => entry.id === editing.id) ?? null : null;
  const canManage = (entry: JournalEntry) => auth.isTecnico || entry.author_id === userId;

  async function save(draft: JournalDraft): Promise<SaveResult> {
    if (!token) return { ok: false, conflict: false, message: 'Sem conexão com o servidor.' };
    try {
      const saved = await saveJournalEntry(token, draft);
      journal.update((list) => upsertEntry(list, saved));
      toast({ title: draft.id ? 'Registro atualizado' : 'Registro criado', tone: 'success', durationMs: 2000 });
      return { ok: true };
    } catch (error) {
      if (isConflict(error)) {
        await journal.reload();
        return { ok: false, conflict: true, message: errorText(error) };
      }
      return { ok: false, conflict: false, message: errorText(error) };
    }
  }

  async function remove(entry: JournalEntry): Promise<boolean> {
    if (!token) return false;
    const ok = await confirm({
      title: 'Excluir este registro?',
      description: `“${entry.title}” (${formatEntryDate(entry.entry_date)}) sai do diário da equipe. Não dá para desfazer.`,
      confirmLabel: 'Excluir registro',
      tone: 'danger',
    });
    if (!ok) return false;
    try {
      await deleteJournalEntry(token, entry.id);
      journal.update((list) => list.filter((item) => item.id !== entry.id));
      toast({ title: 'Registro excluído', durationMs: 2000 });
      return true;
    } catch (error) {
      toast({ title: 'Não foi possível excluir', description: errorText(error), tone: 'danger' });
      return false;
    }
  }

  async function review(entry: JournalEntry, reviewed: boolean) {
    if (!token) return;
    try {
      const saved = await reviewJournalEntry(token, entry.id, reviewed);
      journal.update((list) => upsertEntry(list, saved));
      toast({ title: reviewed ? 'Registro marcado como revisado' : 'Revisão desfeita', tone: 'success', durationMs: 2000 });
    } catch (error) {
      toast({ title: 'Não foi possível alterar a revisão', description: errorText(error), tone: 'danger' });
    }
  }

  const teamName = auth.team?.name ?? 'Equipe';
  const slug = fileSlug(`${teamName}-diario-${preset === 'season' ? season.label : preset}`);

  const document_ = (
    <JournalDocument
      entries={visible}
      period={period}
      teamName={teamName}
      ftcNumber={auth.team?.ftc_number ?? null}
      generatedBy={auth.profile.display_name}
      generatedAt={now.getTime()}
      categoryLabel={category === 'all' ? null : JOURNAL_CATEGORY_LABELS[category]}
    />
  );

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Diário de engenharia</h1>
          <p className="view__lead">{LEAD}</p>
        </div>
        <div className="view__actions">
          <SyncStamp data={journal} />
          <button type="button" className="btn btn--primary" disabled={!canEdit} onClick={() => setEditing({ id: null })}>
            <Plus /> Novo registro
          </button>
        </div>
      </header>

      <SyncNotice data={journal} what="o diário" />

      {journal.data !== null && (
        <section className="stat-row stat-row--compact" aria-label="Resumo do período">
          <div className="stat">
            <span className="stat__value tabular">{visible.length}</span>
            <span className="stat__label">{visible.length === 1 ? 'registro no período' : 'registros no período'}</span>
          </div>
          <div className="stat">
            <span className="stat__value tabular">{formatHours(minutes)}</span>
            <span className="stat__label">de trabalho registrado</span>
          </div>
          <div className="stat">
            <span className={`stat__value tabular${pendingCount ? ' text-warn' : ''}`}>{pendingCount}</span>
            <span className="stat__label">{pendingCount === 1 ? 'registro a revisar' : 'registros a revisar'}</span>
          </div>
        </section>
      )}

      <div className="filters">
        <select
          className="select select--inline"
          aria-label="Período"
          value={preset}
          onChange={(event) => {
            setPreset(event.target.value as Preset);
            setNow(new Date());
          }}
        >
          <option value="season">Temporada {season.label}</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="90d">Últimos 90 dias</option>
          <option value="all">Todo o diário</option>
        </select>
        <select
          className="select select--inline"
          aria-label="Categoria"
          value={category}
          onChange={(event) => setCategory(event.target.value as JournalCategory | 'all')}
        >
          <option value="all">Todas as categorias</option>
          {(Object.keys(JOURNAL_CATEGORY_LABELS) as JournalCategory[]).map((key) => (
            <option key={key} value={key}>
              {JOURNAL_CATEGORY_LABELS[key]}
            </option>
          ))}
        </select>
        {auth.isTecnico && (
          <div className="segmented" role="group" aria-label="Revisão">
            <button type="button" aria-pressed={!pendingOnly} onClick={() => setPendingOnly(false)}>
              Todos
            </button>
            <button type="button" aria-pressed={pendingOnly} onClick={() => setPendingOnly(true)}>
              A revisar
            </button>
          </div>
        )}
        <div className="input-group filters__search">
          <Search className="filters__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Buscar no texto, título ou pessoa"
            aria-label="Buscar no diário"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="button-row journal-export">
          <button
            type="button"
            className="btn btn--sm"
            disabled={!visible.length}
            onClick={() => {
              setNow(new Date());
              print();
            }}
          >
            <Printer /> PDF
          </button>
          <button
            type="button"
            className="btn btn--sm"
            disabled={!visible.length}
            onClick={() => downloadFile(journalCSV(visible), `ironlab-${slug}.csv`, 'text/csv;charset=utf-8')}
          >
            <FileDown /> CSV
          </button>
        </div>
      </div>

      {journal.loading && journal.data === null ? (
        <p className="subtle">Carregando o diário…</p>
      ) : journal.data === null ? null : all.length === 0 ? (
        <EmptyState
          icon={<NotebookPen />}
          title="O diário está vazio"
          actions={
            canEdit && (
              <button type="button" className="btn btn--primary" onClick={() => setEditing({ id: null })}>
                <Plus /> Escrever o primeiro registro
              </button>
            )
          }
        >
          Registre cada reunião ou teste no mesmo dia: o objetivo, o que foi feito (com números) e os próximos passos.
        </EmptyState>
      ) : visible.length === 0 ? (
        <p className="subtle">Nenhum registro com esses filtros.</p>
      ) : (
        <div className="journal">
          {groups.map((group) => (
            <section key={group.key} className="journal-month" aria-label={group.label}>
              <h2 className="section-title journal-month__title">
                <span>{group.label}</span>
                <small>
                  {group.entries.length} {group.entries.length === 1 ? 'registro' : 'registros'}
                  {group.minutes ? ` · ${formatHours(group.minutes)}` : ''}
                </small>
              </h2>
              <ul className="journal-list">
                {group.entries.map((entry) => {
                  const day = dayLabel(entry.entry_date);
                  return (
                    <li key={entry.id} className="journal-entry">
                      <div className="journal-entry__day" aria-hidden="true">
                        <strong>{day.day}</strong>
                        <small>{day.weekday}</small>
                      </div>
                      <div className="journal-entry__main">
                        <div className="journal-entry__top">
                          <span className="pill">{JOURNAL_CATEGORY_LABELS[entry.category] ?? entry.category}</span>
                          {entry.reviewed_at ? (
                            <span className="pill pill--ok" title={`Revisado por ${entry.reviewed_by_name ?? 'técnico'}`}>
                              <BadgeCheck /> Revisado
                            </span>
                          ) : (
                            <span className="pill pill--warn">A revisar</span>
                          )}
                        </div>
                        <button type="button" className="journal-entry__title" onClick={() => setViewing(entry.id)}>
                          <span className="visually-hidden">{formatEntryDate(entry.entry_date)}: </span>
                          {entry.title}
                        </button>
                        <p className="journal-entry__excerpt">{entry.goal || entry.body}</p>
                        <small className="journal-entry__meta">
                          {entry.author_name ? `por ${entry.author_name}` : 'autor removido'}
                          {entry.minutes ? ` · ${formatMinutes(entry.minutes)}` : ''}
                          {entry.participants.length
                            ? ` · ${entry.participants.length} ${entry.participants.length === 1 ? 'participante' : 'participantes'}`
                            : ''}
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {journal.offline && all.length >= 150 && (
            <p className="subtle small">Sem conexão, aparecem só os 150 registros mais recentes guardados neste aparelho.</p>
          )}
        </div>
      )}

      {viewingEntry && !editing && (
        <EntryDialog
          entry={viewingEntry}
          canEdit={canEdit && canManage(viewingEntry)}
          canReview={canEdit && auth.isTecnico}
          onEdit={() => setEditing({ id: viewingEntry.id })}
          onDelete={async () => {
            if (await remove(viewingEntry)) setViewing(null);
          }}
          onReview={(reviewed) => void review(viewingEntry, reviewed)}
          onClose={() => setViewing(null)}
        />
      )}

      {editing && (
        <EntryEditor
          key={editing.id ?? 'new'}
          entry={editingEntry}
          deleted={Boolean(editing.id) && !editingEntry}
          members={members}
          everyone={everyone}
          userId={userId}
          isTecnico={auth.isTecnico}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}

      {portal(document_)}
    </div>
  );
}

function EntryDialog({
  entry,
  canEdit,
  canReview,
  onEdit,
  onDelete,
  onReview,
  onClose,
}: {
  entry: JournalEntry;
  canEdit: boolean;
  canReview: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReview: (reviewed: boolean) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={entry.title}
      description={`${formatEntryDate(entry.entry_date)} · ${JOURNAL_CATEGORY_LABELS[entry.category] ?? entry.category}${
        entry.minutes ? ` · ${formatMinutes(entry.minutes)}` : ''
      }`}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {canEdit && (
            <button type="button" className="btn btn--danger dialog__footer-start" onClick={onDelete}>
              <Trash2 /> Excluir
            </button>
          )}
          {canReview && (
            <button type="button" className="btn" onClick={() => onReview(!entry.reviewed_at)}>
              <BadgeCheck /> {entry.reviewed_at ? 'Desfazer revisão' : 'Marcar como revisado'}
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn btn--primary" onClick={onEdit}>
              <Pencil /> Editar
            </button>
          )}
          {!canEdit && !canReview && (
            <button type="button" className="btn" onClick={onClose}>
              Fechar
            </button>
          )}
        </>
      }
    >
      <div className="journal-detail">
        <dl className="journal-detail__meta">
          <div>
            <dt>Autor</dt>
            <dd>{entry.author_name ?? 'Ex-integrante'}</dd>
          </div>
          <div>
            <dt>Participantes</dt>
            <dd>{entry.participants.length ? entry.participants.map((p) => p.name).join(', ') : '—'}</dd>
          </div>
          <div>
            <dt>Revisão</dt>
            <dd>
              {entry.reviewed_at
                ? `Revisado por ${entry.reviewed_by_name ?? 'técnico'} em ${formatDateTime(entry.reviewed_at)}`
                : 'Aguardando o técnico'}
            </dd>
          </div>
          {entry.updated_by_name && (
            <div>
              <dt>Última alteração</dt>
              <dd>
                {entry.updated_by_name}, {formatRelative(entry.updated_at)}
              </dd>
            </div>
          )}
        </dl>
        {entry.goal && (
          <section>
            <h3>Objetivo</h3>
            <p>{entry.goal}</p>
          </section>
        )}
        <section>
          <h3>O que foi feito e o que aprendemos</h3>
          <p>{entry.body}</p>
        </section>
        {entry.next_steps && (
          <section>
            <h3>Próximos passos</h3>
            <p>{entry.next_steps}</p>
          </section>
        )}
      </div>
    </Dialog>
  );
}

function toDraft(entry: JournalEntry): JournalDraft {
  return {
    id: entry.id,
    entry_date: entry.entry_date,
    category: entry.category,
    title: entry.title,
    goal: entry.goal,
    body: entry.body,
    next_steps: entry.next_steps,
    minutes: entry.minutes,
    participants: entry.participants.map((p) => p.id),
    updated_at: entry.updated_at,
  };
}

function EntryEditor({
  entry,
  deleted,
  members,
  everyone,
  userId,
  isTecnico,
  onSave,
  onClose,
}: {
  entry: JournalEntry | null;
  deleted: boolean;
  members: TeamMember[];
  everyone: TeamMember[];
  userId: string;
  isTecnico: boolean;
  onSave: (draft: JournalDraft) => Promise<SaveResult>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<JournalDraft>(() =>
    entry
      ? toDraft(entry)
      : {
          entry_date: todayKey(),
          category: 'reuniao',
          title: '',
          goal: '',
          body: '',
          next_steps: '',
          minutes: null,
          participants: [userId],
        }
  );
  const [minutesInput, setMinutesInput] = useState(() => (entry?.minutes ? String(entry.minutes) : ''));
  // O servidor aceita até dois dias à frente (fusos); aqui, até amanhã.
  const [maxDate] = useState(() => todayKey(new Date(Date.now() + 86_400_000)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const set = (patch: Partial<JournalDraft>) => setDraft((current) => ({ ...current, ...patch }));

  // Quem participou e depois saiu da equipe continua no registro.
  const extra = draft.participants
    .filter((id) => !members.some((member) => member.id === id))
    .map((id) => ({
      id,
      name:
        everyone.find((member) => member.id === id)?.display_name ??
        entry?.participants.find((p) => p.id === id)?.name ??
        'Ex-integrante',
    }));
  const people = [...members.map((member) => ({ id: member.id, name: member.display_name })), ...extra];

  function toggle(id: string, on: boolean) {
    set({ participants: on ? [...draft.participants, id] : draft.participants.filter((item) => item !== id) });
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    const minutes = minutesInput.trim() ? Number(minutesInput) : null;
    if (!draft.title.trim() || !draft.body.trim()) {
      setError('Preencha o título e o que foi feito.');
      return;
    }
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
      setError('A duração vai de 1 a 1440 minutos (24 h).');
      return;
    }
    if (!draft.entry_date) {
      setError('Informe a data.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await onSave({
      ...draft,
      title: draft.title.trim(),
      goal: draft.goal.trim(),
      body: draft.body.trim(),
      next_steps: draft.next_steps.trim(),
      minutes,
    });
    setBusy(false);
    if (result.ok) onClose();
    else if (result.conflict) setConflict(true);
    else setError(result.message);
  }

  const formId = 'journal-editor-form';
  const editingOthers = entry && entry.author_id !== userId;

  return (
    <Dialog
      title={entry ? 'Editar registro' : 'Novo registro'}
      description={
        entry
          ? `Escrito por ${entry.author_name ?? 'ex-integrante'} em ${formatDateTime(entry.created_at)}.`
          : 'Escreva no mesmo dia, com os detalhes frescos.'
      }
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          {!deleted && (
            <button type="submit" form={formId} className="btn btn--primary" disabled={busy}>
              {busy ? 'Salvando…' : entry ? 'Salvar' : 'Criar registro'}
            </button>
          )}
        </>
      }
    >
      <form id={formId} className="form-grid" onSubmit={submit}>
        {deleted && (
          <div className="callout callout--warn">
            <span>Este registro foi excluído por outra pessoa da equipe.</span>
          </div>
        )}
        {entry?.reviewed_at && !isTecnico && (
          <div className="callout callout--info">
            <span>Este registro já foi revisado. Ao salvar uma alteração, ele volta para a revisão do técnico.</span>
          </div>
        )}
        {editingOthers && isTecnico && (
          <div className="callout callout--info">
            <span>Você está editando o registro de {entry?.author_name ?? 'outra pessoa'}. A autoria continua dela.</span>
          </div>
        )}
        {conflict && !deleted && (
          <div className="callout callout--warn callout--stack">
            <span>
              <strong>Outra pessoa alterou este registro enquanto você editava.</strong> Escolha o que fazer:
            </span>
            <div className="button-row">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  if (entry) {
                    setDraft(toDraft(entry));
                    setMinutesInput(entry.minutes ? String(entry.minutes) : '');
                  }
                  setConflict(false);
                }}
              >
                Ver a versão atual
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  if (entry) set({ updated_at: entry.updated_at });
                  setConflict(false);
                }}
              >
                Manter a minha (salve de novo)
              </button>
            </div>
          </div>
        )}
        <div className="form-row">
          <Field label="Data">
            <input
              className="input"
              type="date"
              value={draft.entry_date}
              max={maxDate}
              required
              onChange={(event) => set({ entry_date: event.target.value })}
            />
          </Field>
          <Field label="Categoria">
            <select
              className="select"
              value={draft.category}
              onChange={(event) => set({ category: event.target.value as JournalCategory })}
            >
              {(Object.keys(JOURNAL_CATEGORY_LABELS) as JournalCategory[]).map((key) => (
                <option key={key} value={key}>
                  {JOURNAL_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Duração (min)" hint="Opcional. 90 = 1 h 30 min.">
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              value={minutesInput}
              onChange={(event) => setMinutesInput(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Título">
          <input
            className="input"
            value={draft.title}
            maxLength={120}
            required
            autoFocus={!entry}
            placeholder="Ex.: Teste da garra com borracha nova"
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field label="Objetivo" hint="O que a equipe queria descobrir ou fazer.">
          <textarea
            className="textarea"
            rows={2}
            value={draft.goal}
            maxLength={1000}
            onChange={(event) => set({ goal: event.target.value })}
          />
        </Field>
        <Field label="O que foi feito e o que aprendemos" hint="Com números sempre que der: medidas, tempos, tentativas.">
          <textarea
            className="textarea"
            rows={7}
            value={draft.body}
            maxLength={8000}
            required
            onChange={(event) => set({ body: event.target.value })}
          />
        </Field>
        <Field label="Próximos passos" hint="Opcional.">
          <textarea
            className="textarea"
            rows={2}
            value={draft.next_steps}
            maxLength={1000}
            onChange={(event) => set({ next_steps: event.target.value })}
          />
        </Field>
        <fieldset className="journal-people">
          <legend className="field__label">Participantes</legend>
          {people.length === 0 ? (
            <p className="subtle small">Carregando a equipe…</p>
          ) : (
            people.map((person) => (
              <label key={person.id} className="check">
                <input
                  type="checkbox"
                  checked={draft.participants.includes(person.id)}
                  onChange={(event) => toggle(person.id, event.target.checked)}
                />
                {person.name}
              </label>
            ))
          )}
        </fieldset>
        {error && (
          <div className="callout callout--danger" role="alert">
            <span>{error}</span>
          </div>
        )}
      </form>
    </Dialog>
  );
}

/** Diário impresso: registros em ordem cronológica, com a identidade fixa do IRONLab. */
function JournalDocument({
  entries,
  period,
  teamName,
  ftcNumber,
  generatedBy,
  generatedAt,
  categoryLabel,
}: {
  entries: JournalEntry[];
  period: ReportPeriod;
  teamName: string;
  ftcNumber: number | null;
  generatedBy: string;
  generatedAt: number;
  categoryLabel: string | null;
}) {
  const ordered = [...entries].sort((a, b) => -compareEntries(a, b));
  const minutes = totalMinutes(entries);
  const people = new Set(entries.flatMap((entry) => entry.participants.map((p) => p.id)));
  const reviewed = entries.filter((entry) => entry.reviewed_at).length;
  const meta: [string, string][] = [['Registros', String(entries.length)]];
  if (categoryLabel) meta.push(['Categoria', categoryLabel]);
  return (
    <ReportDocument
      kind="Diário de engenharia"
      title={teamName}
      subtitle={ftcNumber ? `Equipe FTC ${ftcNumber}` : undefined}
      period={period}
      generatedAt={generatedAt}
      generatedBy={generatedBy}
      meta={meta}
    >
      <ReportSection title="Resumo">
        <ReportStats
          items={[
            ['Registros', entries.length],
            ['Horas registradas', formatHours(minutes)],
            ['Pessoas envolvidas', people.size],
            ['Revisados pelo técnico', `${reviewed} de ${entries.length}`],
          ]}
        />
      </ReportSection>
      {ordered.map((entry) => (
        <section key={entry.id} className="report__section report__entry">
          <h2>
            {formatEntryDate(entry.entry_date)} · {entry.title}
            <small>{JOURNAL_CATEGORY_LABELS[entry.category] ?? entry.category}</small>
          </h2>
          <p className="report__note">
            {entry.author_name ? `Registro de ${entry.author_name}` : 'Registro de ex-integrante'}
            {entry.participants.length ? ` · Participantes: ${entry.participants.map((p) => p.name).join(', ')}` : ''}
            {entry.minutes ? ` · Duração: ${formatMinutes(entry.minutes)}` : ''}
            {entry.reviewed_at ? ` · Revisado por ${entry.reviewed_by_name ?? 'técnico'}` : ''}
          </p>
          {entry.goal && (
            <div className="report__entry-block">
              <h3>Objetivo</h3>
              <p>{entry.goal}</p>
            </div>
          )}
          <div className="report__entry-block">
            <h3>O que foi feito e o que aprendemos</h3>
            <p>{entry.body}</p>
          </div>
          {entry.next_steps && (
            <div className="report__entry-block">
              <h3>Próximos passos</h3>
              <p>{entry.next_steps}</p>
            </div>
          )}
        </section>
      ))}
    </ReportDocument>
  );
}
