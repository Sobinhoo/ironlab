import { Fragment, useState, type ReactNode } from 'react';
import { ArrowRight, CircleCheckBig, CircleX, GraduationCap, Lightbulb, RotateCcw, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { formatDateTime } from '../../lib/format';
import { LESSONS, lessonState, scoreQuiz, trailSummary, type Lesson, type LessonBlock } from '../../team/lessons';
import {
  PASSING_SCORE,
  myLearning,
  recordLesson,
  teamLearning,
  type LessonProgress,
  type MemberProgress,
} from '../../team/teamWorkApi';
import { useServerData } from '../../team/useServerData';
import Dialog from '../ui/Dialog';
import { EmptyState, Tabs } from '../ui/primitives';
import { cacheKeyFor, errorText } from '../../team/teamShared';
import { SyncNotice } from './teamWork';

type Tab = 'mine' | 'team';

export default function LearningView() {
  const auth = useAuth();
  const online = auth.mode !== 'dev' && Boolean(auth.accessToken);
  const progress = useServerData<LessonProgress[]>({
    cacheKey: online ? cacheKeyFor(auth, 'learning') : null,
    token: online ? auth.accessToken : null,
    load: myLearning,
    intervalMs: 120_000,
  });
  const [tab, setTab] = useState<Tab>('mine');
  const [openId, setOpenId] = useState<string | null>(null);

  const mine = progress.data ?? [];
  const byLesson = new Map(mine.map((item) => [item.lesson_id, item]));
  const summary = trailSummary(mine);
  const canSave = online && !progress.offline;
  const openLesson = openId ? LESSONS.find((lesson) => lesson.id === openId) ?? null : null;
  const openIndex = openLesson ? LESSONS.indexOf(openLesson) : -1;

  async function record(lessonId: string, score: number): Promise<'saved' | 'unsaved' | string> {
    if (!canSave || !auth.accessToken) return 'unsaved';
    try {
      const saved = await recordLesson(auth.accessToken, lessonId, score);
      if (progress.data === null) void progress.reload();
      else progress.update(() => saved);
      return 'saved';
    } catch (error) {
      return errorText(error);
    }
  }

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Trilha de aprendizagem</h1>
          <p className="view__lead">
            Lições curtas sobre o robô FTC, do Control Hub ao diário de engenharia. Cada uma termina com um quiz; com{' '}
            {PASSING_SCORE}% ou mais, a lição fica concluída.
          </p>
        </div>
      </header>

      {online ? (
        <SyncNotice data={progress} what="o seu progresso" />
      ) : (
        <div className="callout callout--info">
          <GraduationCap />
          <span>Sem a conta da equipe, dá para estudar e fazer os quizzes, mas as notas não ficam salvas.</span>
        </div>
      )}

      {auth.isTecnico && online && (
        <Tabs<Tab>
          label="Trilha"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'mine', label: 'Lições' },
            { id: 'team', label: 'Progresso da equipe' },
          ]}
        />
      )}

      {tab === 'team' && auth.isTecnico && online ? (
        <TeamProgress />
      ) : (
        <>
          <section className="stat-row stat-row--compact" aria-label="Seu progresso">
            <div className="stat">
              <span className="stat__value tabular">
                {summary.passed}
                <small className="stat__of"> de {summary.total}</small>
              </span>
              <span className="stat__label">lições concluídas</span>
            </div>
            <div className="stat">
              <span className="stat__value tabular">{summary.average === null ? '—' : `${summary.average}%`}</span>
              <span className="stat__label">média das melhores notas</span>
            </div>
            <div className="stat stat--action">
              <span className="stat__value stat__value--text">{summary.next ? summary.next.title : 'Trilha completa!'}</span>
              <span className="stat__label">
                {summary.next ? (
                  <button type="button" className="btn btn--sm btn--primary" onClick={() => setOpenId(summary.next?.id ?? null)}>
                    {byLesson.has(summary.next.id) ? 'Tentar de novo' : 'Começar'} <ArrowRight />
                  </button>
                ) : (
                  'Revise quando quiser'
                )}
              </span>
            </div>
          </section>

          <div className="trail-meter" role="progressbar" aria-label="Lições concluídas" aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.passed}>
            <span style={{ width: `${(summary.passed / summary.total) * 100}%` }} />
          </div>

          <ol className="lesson-list">
            {LESSONS.map((lesson, index) => {
              const item = byLesson.get(lesson.id);
              const state = lessonState(item);
              return (
                <li key={lesson.id} className={`lesson-card lesson-card--${state}`}>
                  <span className="lesson-card__num" aria-hidden="true">
                    {state === 'passed' ? <CircleCheckBig /> : index + 1}
                  </span>
                  <div className="lesson-card__main">
                    <h2>{lesson.title}</h2>
                    <p>{lesson.summary}</p>
                    <small>
                      {lesson.level} · cerca de {lesson.minutes} min · {lesson.quiz.length} perguntas
                    </small>
                  </div>
                  <div className="lesson-card__side">
                    {state === 'passed' && item ? (
                      <span className="pill pill--ok">Concluída · {item.best_score}%</span>
                    ) : state === 'tried' && item ? (
                      <span className="pill pill--warn">Melhor nota {item.best_score}%</span>
                    ) : (
                      <span className="pill">Não iniciada</span>
                    )}
                    <button type="button" className="btn btn--sm" onClick={() => setOpenId(lesson.id)}>
                      {state === 'new' ? 'Estudar' : 'Revisar'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {openLesson && (
        <LessonDialog
          key={openLesson.id}
          lesson={openLesson}
          number={openIndex + 1}
          progress={byLesson.get(openLesson.id)}
          canSave={canSave}
          next={LESSONS[openIndex + 1] ?? null}
          onRecord={(score) => record(openLesson.id, score)}
          onOpen={setOpenId}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

/** Texto com trechos `entre crases` mostrados como código. */
function Inline({ text }: { text: string }) {
  const parts = text.split('`');
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : <Fragment key={index}>{part}</Fragment>))}
    </>
  );
}

function Block({ block }: { block: LessonBlock }) {
  if (block.kind === 'list') {
    return (
      <ul className="lesson__list">
        {block.items.map((item) => (
          <li key={item}>
            <Inline text={item} />
          </li>
        ))}
      </ul>
    );
  }
  if (block.kind === 'tip' || block.kind === 'warn') {
    return (
      <div className={`callout ${block.kind === 'tip' ? 'callout--info' : 'callout--warn'}`}>
        {block.kind === 'tip' ? <Lightbulb /> : <TriangleAlert />}
        <span>
          <Inline text={block.text} />
        </span>
      </div>
    );
  }
  return (
    <p>
      <Inline text={block.text} />
    </p>
  );
}

type Step = 'read' | 'quiz' | 'result';

function LessonDialog({
  lesson,
  number,
  progress,
  canSave,
  next,
  onRecord,
  onOpen,
  onClose,
}: {
  lesson: Lesson;
  number: number;
  progress: LessonProgress | undefined;
  canSave: boolean;
  next: Lesson | null;
  onRecord: (score: number) => Promise<'saved' | 'unsaved' | string>;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>('read');
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.quiz.map(() => null));
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'unsaved' | { error: string }>('idle');
  const [missing, setMissing] = useState(false);
  const result = scoreQuiz(lesson.quiz, answers);
  const passed = result.score >= PASSING_SCORE;

  async function finish() {
    if (answers.some((answer) => answer === null)) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setStep('result');
    setSaveState('saving');
    const outcome = await onRecord(result.score);
    setSaveState(outcome === 'saved' || outcome === 'unsaved' ? outcome : { error: outcome });
  }

  function retry() {
    setAnswers(lesson.quiz.map(() => null));
    setSaveState('idle');
    setStep('quiz');
  }

  let footer: ReactNode;
  if (step === 'read') {
    footer = (
      <>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Fechar
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setStep('quiz')}>
          Fazer o quiz <ArrowRight />
        </button>
      </>
    );
  } else if (step === 'quiz') {
    footer = (
      <>
        <button type="button" className="btn btn--ghost dialog__footer-start" onClick={() => setStep('read')}>
          Voltar à lição
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void finish()}>
          Corrigir
        </button>
      </>
    );
  } else {
    footer = (
      <>
        <button type="button" className="btn btn--ghost dialog__footer-start" onClick={() => setStep('read')}>
          Rever a lição
        </button>
        <button type="button" className="btn" onClick={retry}>
          <RotateCcw /> Tentar de novo
        </button>
        {passed && next ? (
          <button type="button" className="btn btn--primary" onClick={() => onOpen(next.id)}>
            Próxima lição <ArrowRight />
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Fechar
          </button>
        )}
      </>
    );
  }

  return (
    <Dialog
      title={`${number}. ${lesson.title}`}
      description={
        step === 'read'
          ? `${lesson.level} · cerca de ${lesson.minutes} min${
              progress ? ` · melhor nota ${progress.best_score}% em ${progress.attempts} ${progress.attempts === 1 ? 'tentativa' : 'tentativas'}` : ''
            }`
          : step === 'quiz'
            ? `${lesson.quiz.length} perguntas · para concluir, acerte ${PASSING_SCORE}% ou mais`
            : 'Resultado do quiz'
      }
      onClose={onClose}
      size="lg"
      footer={footer}
    >
      {step === 'read' && (
        <article className="lesson">
          {lesson.sections.map((section) => (
            <section key={section.title}>
              <h3>{section.title}</h3>
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </section>
          ))}
        </article>
      )}

      {step === 'quiz' && (
        <form
          className="quiz"
          onSubmit={(event) => {
            event.preventDefault();
            void finish();
          }}
        >
          {lesson.quiz.map((question, qIndex) => (
            <fieldset key={question.prompt} className={`quiz__question${missing && answers[qIndex] === null ? ' is-missing' : ''}`}>
              <legend>
                <span className="quiz__num">{qIndex + 1}</span> <Inline text={question.prompt} />
              </legend>
              {question.options.map((option, oIndex) => (
                <label key={option} className="quiz__option">
                  <input
                    type="radio"
                    name={`q-${qIndex}`}
                    checked={answers[qIndex] === oIndex}
                    onChange={() => setAnswers((current) => current.map((value, i) => (i === qIndex ? oIndex : value)))}
                  />
                  <span>
                    <Inline text={option} />
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          {missing && (
            <div className="callout callout--warn" role="alert">
              <TriangleAlert />
              <span>Responda todas as perguntas antes de corrigir.</span>
            </div>
          )}
        </form>
      )}

      {step === 'result' && (
        <div className="quiz-result">
          <div className={`quiz-result__score${passed ? ' is-passed' : ''}`}>
            <strong className="tabular">{result.score}%</strong>
            <span>
              {result.correct} de {result.total} certas ·{' '}
              {passed ? 'Lição concluída!' : `Faltou pouco: com ${PASSING_SCORE}% ou mais, a lição fica concluída.`}
            </span>
          </div>
          <p className="subtle small quiz-result__save" role="status">
            {saveState === 'saving'
              ? 'Salvando a nota…'
              : saveState === 'saved'
                ? 'Nota salva no seu progresso. A melhor nota é a que vale.'
                : saveState === 'unsaved'
                  ? canSave
                    ? 'A nota não foi salva.'
                    : 'Sem conexão com a conta da equipe: esta nota não foi salva.'
                  : typeof saveState === 'object'
                    ? `Não foi possível salvar a nota: ${saveState.error}`
                    : ''}
          </p>
          <ol className="quiz-review">
            {lesson.quiz.map((question, qIndex) => {
              const right = answers[qIndex] === question.answer;
              return (
                <li key={question.prompt} className={right ? 'is-right' : 'is-wrong'}>
                  <div className="quiz-review__head">
                    {right ? <CircleCheckBig aria-label="Certa" /> : <CircleX aria-label="Errada" />}
                    <span>
                      <Inline text={question.prompt} />
                    </span>
                  </div>
                  {!right && (
                    <p className="quiz-review__answer">
                      Resposta certa: <Inline text={question.options[question.answer]} />
                    </p>
                  )}
                  <p className="quiz-review__why">
                    <Inline text={question.explanation} />
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Dialog>
  );
}

/** Progresso de cada integrante (só para o técnico). */
function TeamProgress() {
  const auth = useAuth();
  const team = useServerData<MemberProgress[]>({
    cacheKey: cacheKeyFor(auth, 'learning-team'),
    token: auth.accessToken,
    load: teamLearning,
    intervalMs: 120_000,
  });
  const people = [...(team.data ?? [])]
    .filter((member) => member.active)
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'pt-BR'));

  return (
    <>
      <SyncNotice data={team} what="o progresso da equipe" />
      {team.loading && team.data === null ? (
        <p className="subtle">Carregando o progresso da equipe…</p>
      ) : team.data === null ? null : people.length === 0 ? (
        <EmptyState icon={<GraduationCap />} title="Ninguém na equipe ainda">
          Quando os integrantes entrarem e fizerem os quizzes, o progresso de cada um aparece aqui.
        </EmptyState>
      ) : (
        <>
          <div className="trail-team">
            <table className="table trail-table">
              <thead>
                <tr>
                  <th scope="col">Integrante</th>
                  {LESSONS.map((lesson, index) => (
                    <th key={lesson.id} scope="col" className="num" title={lesson.title}>
                      {index + 1}
                    </th>
                  ))}
                  <th scope="col" className="num">
                    Concluídas
                  </th>
                </tr>
              </thead>
              <tbody>
                {people.map((member) => {
                  const byLesson = new Map(member.progress.map((item) => [item.lesson_id, item]));
                  const summary = trailSummary(member.progress);
                  const last = member.progress.reduce<string | null>(
                    (latest, item) => (!latest || item.updated_at > latest ? item.updated_at : latest),
                    null
                  );
                  return (
                    <tr key={member.id}>
                      <th scope="row">
                        <span className="trail-table__name">{member.display_name}</span>
                        <small className="subtle">
                          {member.role === 'tecnico' ? 'Técnico · ' : ''}
                          {last ? `último quiz em ${formatDateTime(last)}` : 'nenhum quiz ainda'}
                        </small>
                      </th>
                      {LESSONS.map((lesson) => {
                        const item = byLesson.get(lesson.id);
                        const state = lessonState(item);
                        return (
                          <td
                            key={lesson.id}
                            className={`num trail-cell trail-cell--${state}`}
                            title={
                              item
                                ? `${lesson.title}: melhor nota ${item.best_score}% (${item.attempts} ${item.attempts === 1 ? 'tentativa' : 'tentativas'})`
                                : `${lesson.title}: não iniciada`
                            }
                          >
                            {item ? `${item.best_score}` : '·'}
                          </td>
                        );
                      })}
                      <td className="num">
                        <strong>{summary.passed}</strong>/{summary.total}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ol className="trail-legend">
            {LESSONS.map((lesson) => (
              <li key={lesson.id}>{lesson.title}</li>
            ))}
          </ol>
          <p className="subtle small">
            Números são a melhor nota de cada lição (em %); verde é concluída ({PASSING_SCORE}% ou mais). Integrantes
            suspensos não aparecem.
          </p>
        </>
      )}
    </>
  );
}
