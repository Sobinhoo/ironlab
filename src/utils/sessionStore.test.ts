// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionStore, SESSION_KEY, type TestSession } from './testSessions';

const session = (id: string) => ({ id, label: 'Teste', startedAt: 1000, endedAt: null, samples: [] }) as unknown as TestSession;

beforeEach(() => localStorage.clear());

describe('sessões de teste por conta (sem IndexedDB)', () => {
  it('cada conta tem as próprias sessões', async () => {
    const a = createSessionStore('A');
    await a.save([session('s1')]);
    expect((await createSessionStore('B').load()).length).toBe(0);
    expect((await createSessionStore('A').load()).map((s) => s.id)).toEqual(['s1']);
  });

  it('sessões antigas vão só para a primeira conta', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify([session('antiga')]));
    expect((await createSessionStore('A').load()).map((s) => s.id)).toEqual(['antiga']);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect((await createSessionStore('B').load()).length).toBe(0);
  });
});
