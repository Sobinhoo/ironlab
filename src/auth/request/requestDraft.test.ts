// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, DRAFT_KEY, loadDraft, saveDraft } from './requestDraft';

beforeEach(() => localStorage.clear());

describe('rascunho do pedido de adesão', () => {
  it('draft_roundtrip', () => {
    saveDraft({ teamName: 'IronHide', ftcNumber: 12345, studentAgeBands: ['16_17'] });
    expect(loadDraft()).toEqual({ teamName: 'IronHide', ftcNumber: 12345, studentAgeBands: ['16_17'] });
    clearDraft();
    expect(loadDraft()).toEqual({});
  });

  it('draft_survives_corrupt_storage', () => {
    localStorage.setItem(DRAFT_KEY, '{isto não é json');
    expect(loadDraft()).toEqual({});
    localStorage.setItem(DRAFT_KEY, '[1,2,3]');
    expect(loadDraft()).toEqual({});
  });

  it('não guarda as declarações nem os termos aceitos', () => {
    saveDraft({ teamName: 'X', declarations: ['a'], termsVersions: ['b'] });
    expect(loadDraft()).toEqual({ teamName: 'X' });
  });
});
