import { describe, expect, it } from 'vitest';
import { REQUIRED_DECLARATIONS, toDbPayload, validateTeamRequest, type TeamRequestInput } from './teamRequest';

const valid: TeamRequestInput = {
  teamName: 'IronHide',
  ftcNumber: 12345,
  season: '2026–2027',
  foundedYear: 2019,
  institution: 'Escola Estadual Exemplo',
  institutionType: 'escola_publica',
  city: 'Campinas',
  state: 'SP',
  expectedStudents: 12,
  studentAgeBands: ['menor_16', '16_17'],
  contactName: 'Maria Souza',
  contactEmail: 'Maria.Souza@Escola.dev ',
  contactPhone: '(19) 99999-0000',
  contactRelation: 'professor',
  contactRelationOther: '',
  institutionAuthorized: 'sim',
  adultDeclared: true,
  intendedUse: 'Mapear o robô e controlar a manutenção dos motores.',
  hardware: ['control_hub', 'expansion_hub'],
  hardwareOther: '',
  howFound: 'Indicação de outra equipe',
  message: '',
  termsVersions: [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
  ],
  declarations: [...REQUIRED_DECLARATIONS],
};

function errorsOf(input: unknown): Record<string, string> {
  const result = validateTeamRequest(input);
  return result.ok ? {} : result.errors;
}

describe('validateTeamRequest', () => {
  it('aceita o exemplo completo e normaliza e-mail, telefone e temporada', () => {
    const result = validateTeamRequest(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.contactEmail).toBe('maria.souza@escola.dev');
    expect(result.value.contactPhone).toBe('19999990000');
    expect(result.value.season).toBe('2026-2027');
  });

  it('recusa número FTC não inteiro', () => {
    expect(errorsOf({ ...valid, ftcNumber: 12.5 }).ftcNumber).toBeTruthy();
  });

  it('recusa uso pretendido com 19 caracteres', () => {
    expect(errorsOf({ ...valid, intendedUse: 'x'.repeat(19) }).intendedUse).toBeTruthy();
  });

  it('recusa e-mail inválido', () => {
    expect(errorsOf({ ...valid, contactEmail: 'maria@' }).contactEmail).toBeTruthy();
  });

  it('recusa 201 estudantes', () => {
    expect(errorsOf({ ...valid, expectedStudents: 201 }).expectedStudents).toBeTruthy();
  });

  it('exige especificar o vínculo quando é "outro"', () => {
    expect(errorsOf({ ...valid, contactRelation: 'outro', contactRelationOther: '' }).contactRelationOther).toBeTruthy();
  });

  it('exige a declaração de maioridade', () => {
    expect(errorsOf({ ...valid, adultDeclared: false }).adultDeclared).toBeTruthy();
  });

  it('recusa quando falta qualquer declaração obrigatória', () => {
    for (const missing of REQUIRED_DECLARATIONS) {
      const declarations = REQUIRED_DECLARATIONS.filter((d) => d !== missing);
      expect(errorsOf({ ...valid, declarations }).declarations).toBe('Marque todas as declarações obrigatórias.');
    }
  });

  it('recusa entrada que não é objeto', () => {
    expect(validateTeamRequest(null).ok).toBe(false);
  });
});

describe('toDbPayload', () => {
  it('converte para os nomes de coluna do banco', () => {
    const result = validateTeamRequest(valid);
    if (!result.ok) throw new Error('exemplo deveria ser válido');
    const payload = toDbPayload(result.value);
    expect(payload).toMatchObject({
      team_name: 'IronHide',
      ftc_number: 12345,
      contact_email: 'maria.souza@escola.dev',
      student_age_bands: ['menor_16', '16_17'],
      contact_relation_other: null,
      terms_versions: valid.termsVersions,
    });
    expect(payload).not.toHaveProperty('adultDeclared');
  });
});
