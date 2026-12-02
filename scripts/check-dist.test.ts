import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo JavaScript sem tipos
import { problemsIn } from './check-dist.mjs';

const jwt = (payload: object) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2lnbmF0dXJlX2Zha2U`;

describe('check-dist', () => {
  it('aceita a chave pública (anon)', () => {
    expect(problemsIn('a.js', `const k="${jwt({ role: 'anon', iss: 'supabase' })}"`)).toEqual([]);
  });

  it('recusa a chave service_role e chaves sb_secret_', () => {
    expect(problemsIn('a.js', `const k="${jwt({ role: 'service_role', iss: 'supabase' })}"`)).toHaveLength(1);
    expect(problemsIn('a.js', 'const k="sb_secret_abcdefghijklmnop"')).toHaveLength(1);
  });

  it('recusa mapas de código-fonte', () => {
    expect(problemsIn('a.js.map', '{}')).toHaveLength(1);
    expect(problemsIn('a.js', '//# sourceMappingURL=a.js.map')).toHaveLength(1);
  });
});
