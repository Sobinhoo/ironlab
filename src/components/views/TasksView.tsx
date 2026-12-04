import { useState, type DragEvent, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Check, Flag, Plus, RotateCcw, Search, SquareKanban, Trash2 } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import type { TeamMember } from '../../auth/teamApi';
import { formatDateTime, formatRelative } from '../../lib/format';
import {
  boardSummary,
  dueLabel,
  dueState,
  filterTasks,
  groupByStatus,
  trimTasksForCache,
  upsertTask,
} from '../../team/taskBoard';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUS_ORDER,
  deleteTask,
  listTasks,
  moveTask,
  saveTask,
  type Task,
  type TaskArea,
  type TaskDraft,
  type TaskPriority,
  type TaskStatus,
} from '../../team/teamWorkApi';
import { useServerData } from '../../team/useServerData';
import { todayKey } from '../../utils/notes';
import Dialog from '../ui/Dialog';
import { useConfirm, useToast } from '../ui/feedbackContext';
import { EmptyState, Field } from '../ui/primitives';
import { cacheKeyFor, errorText, isConflict, useTeamMembers } from '../../team/teamShared';
import { MemberChip, SyncNotice, SyncStamp, TeamWorkGate } from './teamWork';

const LEAD = 'O quadro da equipe: o que precisa ser feito, quem está fazendo e o que já ficou pronto. Todos da equipe veem e atualizam.';

/** Concluídas mostradas antes de "Mostrar todas". */
const DONE_PREVIEW = 20;

type SaveResult = { ok: true } | { ok: false; conflict: boolean; message: string };

export default function TasksView() {
  return (
    <TeamWorkGate title="Tarefas" icon={<SquareKanban />} lead={LEAD}>
      <TaskBoard />
    </TeamWorkGate>
  );
}

function TaskBoard() {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const token = auth.accessToken;
  const userId = auth.profile.id;
  const tasks = useServerData<Task[]>({
    cacheKey: cacheKeyFor(auth, 'tasks'),
    token,
    load: listTasks,
    trimCache: trimTasksForCache,
  });
  const { members, all: everyone } = useTeamMembers();

  const [mine, setMine] = useState(false);
  const [area, setArea] = useState<TaskArea | 'all'>('all');
  const [query, setQuery] = useState('');
  const [column, setColumn] = useState<TaskStatus>('todo');
  const [editing, setEditing] = useState<{ id: string | null; status: TaskStatus } | null>(null);
  const [showAllDone, setShowAllDone] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<TaskStatus | null>(null);

  const today = todayKey();
  const canEdit = Boolean(token) && !tasks.offline && tasks.data !== null;
  const all = tasks.data ?? [];
  const filtering = mine || area !== 'all' || query.trim() !== '';
  const groups = groupByStatus(filterTasks(all, { mineOf: mine ? userId : null, area, query }));
  const summary = boardSummary(all, today, userId);
  const editingTask = editing?.id ? all.find((task) => task.id === editing.id) ?? null : null;

  async function move(task: Task, status: TaskStatus) {
    if (!token || task.status === status) return;
    tasks.update((list) =>
      upsertTask(list, { ...task, status, done_at: status === 'done' ? new Date().toISOString() : null })
    );
    try {
      const saved = await moveTask(token, task.id, status);
      tasks.update((list) => upsertTask(list, saved));
    } catch (error) {
      tasks.update((list) => upsertTask(list, task));
      toast({ title: 'Não foi possível mover a tarefa', description: errorText(error), tone: 'danger' });
      void tasks.reload();
    }
  }

  async function save(draft: TaskDraft): Promise<SaveResult> {
    if (!token) return { ok: false, conflict: false, message: 'Sem conexão com o servidor.' };
    try {
      const saved = await saveTask(token, draft);
      tasks.update((list) => upsertTask(list, saved));
      toast({ title: draft.id ? 'Tarefa atualizada' : 'Tarefa criada', tone: 'success', durationMs: 2000 });
      return { ok: true };
    } catch (error) {
      if (isConflict(error)) {
        await tasks.reload();
        return { ok: false, conflict: true, message: errorText(error) };
      }
      return { ok: false, conflict: false, message: errorText(error) };
    }
  }

  async function remove(task: Task): Promise<boolean> {
    if (!token) return false;
    const ok = await confirm({
      title: 'Excluir esta tarefa?',
      description: `“${task.title}” sai do quadro de toda a equipe. Não dá para desfazer.`,
      confirmLabel: 'Excluir tarefa',
      tone: 'danger',
    });
    if (!ok) return false;
    try {
      await deleteTask(token, task.id);
      tasks.update((list) => list.filter((item) => item.id !== task.id));
      toast({ title: 'Tarefa excluída', durationMs: 2000 });
      return true;
    } catch (error) {
      toast({ title: 'Não foi possível excluir', description: errorText(error), tone: 'danger' });
      return false;
    }
  }

  function onDragOver(event: DragEvent<HTMLElement>, status: TaskStatus) {
    if (!dragId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropTarget !== status) setDropTarget(status);
  }

  function onDrop(event: DragEvent<HTMLElement>, status: TaskStatus) {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || dragId;
    setDragId(null);
    setDropTarget(null);
    const task = all.find((item) => item.id === id);
    if (task) void move(task, status);
  }

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Tarefas</h1>
          <p className="view__lead">{LEAD}</p>
        </div>
        <div className="view__actions">
          <SyncStamp data={tasks} />
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canEdit}
            onClick={() => setEditing({ id: null, status: 'todo' })}
          >
            <Plus /> Nova tarefa
          </button>
        </div>
      </header>

      <SyncNotice data={tasks} what="o quadro" />

      {tasks.data !== null && (
        <section className="stat-row stat-row--compact" aria-label="Resumo do quadro">
          <div className="stat">
            <span className="stat__value tabular">{summary.open}</span>
            <span className="stat__label">{summary.open === 1 ? 'tarefa aberta' : 'tarefas abertas'}</span>
          </div>
          <div className="stat">
            <span className={`stat__value tabular${summary.overdue ? ' text-danger' : ''}`}>{summary.overdue}</span>
            <span className="stat__label">{summary.overdue === 1 ? 'atrasada' : 'atrasadas'}</span>
          </div>
          <div className="stat">
            <span className="stat__value tabular">{summary.mine}</span>
            <span className="stat__label">{summary.mine === 1 ? 'aberta com você' : 'abertas com você'}</span>
          </div>
        </section>
      )}

      <div className="filters">
        <div className="segmented" role="group" aria-label="De quem">
          <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>
            Todas
          </button>
          <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>
            Comigo
          </button>
        </div>
        <select
          className="select select--inline"
          aria-label="Área"
          value={area}
          onChange={(event) => setArea(event.target.value as TaskArea | 'all')}
        >
          <option value="all">Todas as áreas</option>
          {(Object.keys(TASK_AREA_LABELS) as TaskArea[]).map((key) => (
            <option key={key} value={key}>
              {TASK_AREA_LABELS[key]}
            </option>
          ))}
        </select>
        <div className="input-group filters__search">
          <Search className="filters__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Buscar por título, detalhe ou pessoa"
            aria-label="Buscar tarefas"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {tasks.loading && tasks.data === null ? (
        <p className="subtle">Carregando o quadro…</p>
      ) : tasks.data === null ? null : all.length === 0 ? (
        <EmptyState
          icon={<SquareKanban />}
          title="Nenhuma tarefa ainda"
          actions={
            canEdit && (
              <button type="button" className="btn btn--primary" onClick={() => setEditing({ id: null, status: 'todo' })}>
                <Plus /> Criar a primeira tarefa
              </button>
            )
          }
        >
          Anote o que a equipe precisa fazer — trocar uma peça, testar o autônomo, preparar a apresentação — e quem vai
          cuidar de cada coisa.
        </EmptyState>
      ) : (
        <>
          <div className="segmented segmented--block kanban-picker" role="group" aria-label="Coluna">
            {TASK_STATUS_ORDER.map((status) => (
              <button key={status} type="button" aria-pressed={column === status} onClick={() => setColumn(status)}>
                {TASK_STATUS_LABELS[status]} <span className="kanban-picker__count">{groups[status].length}</span>
              </button>
            ))}
          </div>
          <div className="kanban">
            {TASK_STATUS_ORDER.map((status) => {
              const list = groups[status];
              const shown = status === 'done' && !showAllDone ? list.slice(0, DONE_PREVIEW) : list;
              return (
                <section
                  key={status}
                  className={`kanban__col kanban__col--${status}${column === status ? ' is-current' : ''}${dropTarget === status ? ' is-drop' : ''}`}
                  aria-label={TASK_STATUS_LABELS[status]}
                  onDragOver={(event) => onDragOver(event, status)}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
                  }}
                  onDrop={(event) => onDrop(event, status)}
                >
                  <header className="kanban__head">
                    <h2>
                      {TASK_STATUS_LABELS[status]} <span className="kanban__count">{list.length}</span>
                    </h2>
                    {canEdit && status !== 'done' && (
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={`Nova tarefa em ${TASK_STATUS_LABELS[status]}`}
                        title="Nova tarefa nesta coluna"
                        onClick={() => setEditing({ id: null, status })}
                      >
                        <Plus />
                      </button>
                    )}
                  </header>
                  {list.length === 0 ? (
                    <p className="kanban__empty">
                      {filtering
                        ? 'Nada com esses filtros.'
                        : status === 'todo'
                          ? 'Nada na fila.'
                          : status === 'doing'
                            ? 'Ninguém começou uma tarefa ainda.'
                            : 'Nenhuma tarefa concluída.'}
                    </p>
                  ) : (
                    <ul className="kanban__list">
                      {shown.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          today={today}
                          canEdit={canEdit}
                          dragging={dragId === task.id}
                          onOpen={() => setEditing({ id: task.id, status: task.status })}
                          onMove={(next) => void move(task, next)}
                          onDragStart={(event) => {
                            event.dataTransfer.setData('text/plain', task.id);
                            event.dataTransfer.effectAllowed = 'move';
                            setDragId(task.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setDropTarget(null);
                          }}
                        />
                      ))}
                    </ul>
                  )}
                  {status === 'done' && list.length > DONE_PREVIEW && (
                    <button type="button" className="btn btn--sm btn--ghost kanban__more" onClick={() => setShowAllDone((v) => !v)}>
                      {showAllDone ? 'Mostrar só as recentes' : `Mostrar todas (${list.length})`}
                    </button>
                  )}
                </section>
              );
            })}
          </div>
          {canEdit && (
            <p className="subtle small">
              Arraste os cartões entre as colunas ou use os botões de cada cartão. A ordem é automática: prioridade alta
              primeiro, depois o prazo mais próximo.
            </p>
          )}
        </>
      )}

      {editing && (
        <TaskEditor
          key={editing.id ?? `new-${editing.status}`}
          task={editingTask}
          deleted={Boolean(editing.id) && !editingTask}
          initialStatus={editing.status}
          members={members}
          everyone={everyone}
          readOnly={!canEdit}
          canDelete={Boolean(editingTask) && (auth.isTecnico || editingTask?.created_by === userId)}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function TaskCard({
  task,
  today,
  canEdit,
  dragging,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  task: Task;
  today: string;
  canEdit: boolean;
  dragging: boolean;
  onOpen: () => void;
  onMove: (status: TaskStatus) => void;
  onDragStart: (event: DragEvent<HTMLLIElement>) => void;
  onDragEnd: () => void;
}) {
  const due = dueState(task, today);
  const dueText = dueLabel(task, today);
  const dueTone = due === 'overdue' ? ' pill--danger' : due === 'today' ? ' pill--warn' : due === 'soon' ? ' pill--info' : '';
  return (
    <li
      className={`task-card task-card--${task.priority}${dragging ? ' is-dragging' : ''}`}
      draggable={canEdit}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="task-card__top">
        <span className="task-card__area">{TASK_AREA_LABELS[task.area] ?? task.area}</span>
        {task.priority === 'high' && (
          <span className="pill pill--danger">
            <Flag /> Alta
          </span>
        )}
        {task.priority === 'low' && <span className="pill">Baixa</span>}
      </div>
      <button type="button" className="task-card__title" onClick={onOpen}>
        {task.title}
      </button>
      {task.details && <p className="task-card__details">{task.details}</p>}
      <div className="task-card__foot">
        <MemberChip name={task.assignee_name} />
        {dueText && (
          <span className={`pill${dueTone}`}>
            <CalendarClock /> {dueText}
          </span>
        )}
        {task.status === 'done' && task.done_at && (
          <span className="subtle small">Concluída {formatRelative(task.done_at)}</span>
        )}
      </div>
      {canEdit && (
        <div className="task-card__moves">
          {task.status === 'todo' && (
            <button type="button" className="btn btn--sm btn--ghost" aria-label={`Começar “${task.title}”`} onClick={() => onMove('doing')}>
              Começar <ArrowRight />
            </button>
          )}
          {task.status === 'doing' && (
            <>
              <button type="button" className="btn btn--sm btn--ghost" aria-label={`Voltar “${task.title}” para A fazer`} onClick={() => onMove('todo')}>
                <ArrowLeft /> A fazer
              </button>
              <button type="button" className="btn btn--sm btn--ghost" aria-label={`Concluir “${task.title}”`} onClick={() => onMove('done')}>
                <Check /> Concluir
              </button>
            </>
          )}
          {task.status === 'done' && (
            <button type="button" className="btn btn--sm btn--ghost" aria-label={`Reabrir “${task.title}”`} onClick={() => onMove('todo')}>
              <RotateCcw /> Reabrir
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function toDraft(task: Task): TaskDraft {
  return {
    id: task.id,
    title: task.title,
    details: task.details,
    status: task.status,
    priority: task.priority,
    area: task.area,
    assignee_id: task.assignee_id,
    due_on: task.due_on,
    updated_at: task.updated_at,
  };
}

function TaskEditor({
  task,
  deleted,
  initialStatus,
  members,
  everyone,
  readOnly,
  canDelete,
  onSave,
  onDelete,
  onClose,
}: {
  task: Task | null;
  /** A tarefa aberta sumiu do quadro (outra pessoa excluiu). */
  deleted: boolean;
  initialStatus: TaskStatus;
  members: TeamMember[];
  everyone: TeamMember[];
  readOnly: boolean;
  canDelete: boolean;
  onSave: (draft: TaskDraft) => Promise<SaveResult>;
  onDelete: (task: Task) => Promise<boolean>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>(() =>
    task
      ? toDraft(task)
      : { title: '', details: '', status: initialStatus, priority: 'normal', area: 'geral', assignee_id: null, due_on: null }
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const set = (patch: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...patch }));

  // Responsável que saiu da equipe ou foi suspenso continua visível na edição.
  const assigneeMissing = Boolean(draft.assignee_id) && !members.some((member) => member.id === draft.assignee_id);
  const missingName =
    everyone.find((member) => member.id === draft.assignee_id)?.display_name ??
    (task?.assignee_id === draft.assignee_id ? task?.assignee_name : null) ??
    'Integrante';

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (readOnly || busy) return;
    if (!draft.title.trim()) {
      setError('Dê um título para a tarefa.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await onSave({ ...draft, title: draft.title.trim(), details: draft.details.trim() });
    setBusy(false);
    if (result.ok) onClose();
    else if (result.conflict) setConflict(true);
    else setError(result.message);
  }

  const title = task ? 'Tarefa' : 'Nova tarefa';
  const formId = 'task-editor-form';

  return (
    <Dialog
      title={title}
      description={
        task
          ? `Criada por ${task.created_by_name ?? 'ex-integrante'} em ${formatDateTime(task.created_at)}${
              task.updated_by_name ? ` · alterada por ${task.updated_by_name} ${formatRelative(task.updated_at)}` : ''
            }`
          : 'Todos da equipe veem a tarefa no quadro.'
      }
      onClose={onClose}
      size="md"
      footer={
        <>
          {canDelete && task && !readOnly && (
            <button
              type="button"
              className="btn btn--danger dialog__footer-start"
              disabled={busy}
              onClick={async () => {
                if (await onDelete(task)) onClose();
              }}
            >
              <Trash2 /> Excluir
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {readOnly ? 'Fechar' : 'Cancelar'}
          </button>
          {!readOnly && !deleted && (
            <button type="submit" form={formId} className="btn btn--primary" disabled={busy}>
              {busy ? 'Salvando…' : task ? 'Salvar' : 'Criar tarefa'}
            </button>
          )}
        </>
      }
    >
      <form id={formId} className="form-grid" onSubmit={submit}>
        {deleted && (
          <div className="callout callout--warn">
            <span>Esta tarefa foi excluída por outra pessoa da equipe.</span>
          </div>
        )}
        {readOnly && !deleted && (
          <div className="callout callout--info">
            <span>Sem conexão: dá para consultar, mas não alterar.</span>
          </div>
        )}
        {conflict && !deleted && (
          <div className="callout callout--warn callout--stack">
            <span>
              <strong>Outra pessoa alterou esta tarefa enquanto você editava.</strong> Escolha o que fazer:
            </span>
            <div className="button-row">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  if (task) setDraft(toDraft(task));
                  setConflict(false);
                }}
              >
                Ver a versão atual
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  if (task) set({ updated_at: task.updated_at });
                  setConflict(false);
                }}
              >
                Manter a minha (salve de novo)
              </button>
            </div>
          </div>
        )}
        <Field label="Título" error={error && !draft.title.trim() ? error : undefined}>
          <input
            className="input"
            value={draft.title}
            maxLength={120}
            required
            disabled={readOnly}
            autoFocus={!task}
            placeholder="Ex.: Trocar o servo da garra"
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field label="Detalhes" hint="Opcional. O que precisa ser feito, peças, links, critérios de pronto.">
          <textarea
            className="textarea"
            rows={4}
            value={draft.details}
            maxLength={2000}
            disabled={readOnly}
            onChange={(event) => set({ details: event.target.value })}
          />
        </Field>
        <div className="form-row">
          <Field label="Área">
            <select
              className="select"
              value={draft.area}
              disabled={readOnly}
              onChange={(event) => set({ area: event.target.value as TaskArea })}
            >
              {(Object.keys(TASK_AREA_LABELS) as TaskArea[]).map((key) => (
                <option key={key} value={key}>
                  {TASK_AREA_LABELS[key]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Prioridade">
            <select
              className="select"
              value={draft.priority}
              disabled={readOnly}
              onChange={(event) => set({ priority: event.target.value as TaskPriority })}
            >
              {(Object.keys(TASK_PRIORITY_LABELS) as TaskPriority[]).map((key) => (
                <option key={key} value={key}>
                  {TASK_PRIORITY_LABELS[key]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Responsável">
            <select
              className="select"
              value={draft.assignee_id ?? ''}
              disabled={readOnly}
              onChange={(event) => set({ assignee_id: event.target.value || null })}
            >
              <option value="">Sem responsável</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.display_name}
                  {member.pending ? ' (ainda não entrou)' : ''}
                </option>
              ))}
              {assigneeMissing && <option value={draft.assignee_id ?? ''}>{missingName} (fora da equipe ativa)</option>}
            </select>
          </Field>
          <Field label="Prazo" hint="Opcional.">
            <input
              className="input"
              type="date"
              value={draft.due_on ?? ''}
              disabled={readOnly}
              onChange={(event) => set({ due_on: event.target.value || null })}
            />
          </Field>
          <Field label="Coluna">
            <select
              className="select"
              value={draft.status}
              disabled={readOnly}
              onChange={(event) => set({ status: event.target.value as TaskStatus })}
            >
              {TASK_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {TASK_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {error && draft.title.trim() && (
          <div className="callout callout--danger" role="alert">
            <span>{error}</span>
          </div>
        )}
      </form>
    </Dialog>
  );
}
