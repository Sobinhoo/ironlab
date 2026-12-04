import { describe, expect, it } from 'vitest';
import { LESSONS, lessonById, lessonState, scoreQuiz, trailSummary, type LessonBlock } from './lessons';
import { PASSING_SCORE, type LessonProgress } from './teamWorkApi';

function texts(block: LessonBlock): string[] {
  return block.kind === 'list' ? block.items : [block.text];
}

function progress(lesson_id: string, best_score: number, passed = best_score >= PASSING_SCORE): LessonProgress {
  return {
    lesson_id,
    best_score,
    last_score: best_score,
    attempts: 1,
    passed_at: passed ? '2026-12-04T10:00:00Z' : null,
    updated_at: '2026-12-04T10:00:00Z',
  };
}

describe('conteúdo da trilha', () => {
  it('tem identificadores únicos no formato aceito pelo servidor', () => {
    const ids = LESSONS.map((lesson) => lesson.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
    // O servidor guarda no máximo 200 lições por pessoa.
    expect(ids.length).toBeLessThanOrEqual(200);
  });

  it('cada lição tem texto e um quiz válido', () => {
    for (const lesson of LESSONS) {
      expect(lesson.title.trim(), lesson.id).not.toBe('');
      expect(lesson.sections.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.quiz.length, lesson.id).toBeGreaterThanOrEqual(4);
      const prompts = new Set<string>();
      for (const question of lesson.quiz) {
        expect(prompts.has(question.prompt), question.prompt).toBe(false);
        prompts.add(question.prompt);
        expect(question.options.length, question.prompt).toBeGreaterThanOrEqual(3);
        expect(new Set(question.options).size, question.prompt).toBe(question.options.length);
        expect(Number.isInteger(question.answer), question.prompt).toBe(true);
        expect(question.answer, question.prompt).toBeGreaterThanOrEqual(0);
        expect(question.answer, question.prompt).toBeLessThan(question.options.length);
        expect(question.explanation.trim(), question.prompt).not.toBe('');
      }
    }
  });

  it('dá para ser aprovado errando uma pergunta', () => {
    for (const lesson of LESSONS) {
      const answers = lesson.quiz.map((q, i) => (i === 0 ? (q.answer + 1) % q.options.length : q.answer));
      expect(scoreQuiz(lesson.quiz, answers).score, lesson.id).toBeGreaterThanOrEqual(PASSING_SCORE);
    }
  });

  it('as respostas certas não ficam sempre na mesma posição', () => {
    const positions = new Set(LESSONS.flatMap((lesson) => lesson.quiz.map((q) => q.answer)));
    expect(positions.size).toBeGreaterThanOrEqual(4);
    for (const lesson of LESSONS) {
      expect(new Set(lesson.quiz.map((q) => q.answer)).size, lesson.id).toBeGreaterThan(1);
    }
  });

  it('os trechos de código (entre crases) estão sempre fechados', () => {
    for (const lesson of LESSONS) {
      const all = [
        ...lesson.sections.flatMap((section) => section.blocks.flatMap(texts)),
        ...lesson.quiz.flatMap((q) => [q.prompt, q.explanation, ...q.options]),
      ];
      for (const text of all) expect((text.match(/`/g) ?? []).length % 2, text).toBe(0);
    }
  });

  it('confere com os valores padrão do app', () => {
    const energy = JSON.stringify(lessonById('energia'));
    expect(energy).toContain('12,5 V');
    expect(energy).toContain('11,5 V');
    const motors = JSON.stringify(lessonById('motores'));
    expect(motors).toContain('50%');
    expect(motors).toContain('5 RPM');
    expect(motors).toContain('3 segundos');
  });
});

describe('quiz e progresso', () => {
  const quiz = LESSONS[0].quiz;

  it('calcula a nota; em branco conta como errada', () => {
    const right = quiz.map((q) => q.answer);
    expect(scoreQuiz(quiz, right)).toEqual({ correct: quiz.length, total: quiz.length, score: 100 });
    const blanks = quiz.map(() => null);
    expect(scoreQuiz(quiz, blanks).score).toBe(0);
    const half = quiz.map((q, i) => (i % 2 === 0 ? q.answer : null));
    expect(scoreQuiz(quiz, half).score).toBe(Math.round((Math.ceil(quiz.length / 2) / quiz.length) * 100));
  });

  it('situação da lição', () => {
    expect(lessonState(undefined)).toBe('new');
    expect(lessonState(progress('hubs', 50))).toBe('tried');
    expect(lessonState(progress('hubs', 75))).toBe('passed');
    // Aprovada uma vez, continua aprovada.
    expect(lessonState({ ...progress('hubs', 60), passed_at: '2026-12-01T00:00:00Z' })).toBe('passed');
  });

  it('resumo: concluídas, média das melhores notas e próxima lição', () => {
    const summary = trailSummary([progress(LESSONS[0].id, 100), progress(LESSONS[1].id, 50), progress('licao-antiga', 90)]);
    expect(summary.passed).toBe(1);
    expect(summary.total).toBe(LESSONS.length);
    expect(summary.average).toBe(75);
    expect(summary.next?.id).toBe(LESSONS[1].id);
    expect(trailSummary([]).average).toBeNull();
    expect(trailSummary(LESSONS.map((lesson) => progress(lesson.id, 100))).next).toBeNull();
  });
});
