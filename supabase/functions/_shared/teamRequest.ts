/**
 * Pedido de adesão de equipe: tipos e validação de formato.
 *
 * Usado pelo app (formulário) e pela Edge Function submit-team-request, por isso
 * não importa nada específico de Deno nem do navegador. Os campos seguem
 * docs/termos/formulario-de-adesao.md; o banco repete as garantias essenciais
 * (CHECKs em iron_team_requests).
 */

export const INSTITUTION_TYPES = {
  escola_publica: 'Escola pública',
  escola_privada: 'Escola privada',
  instituto_federal: 'Instituto federal',
  universidade: 'Universidade',
  ong: 'ONG ou projeto social',
  independente: 'Equipe independente',
  outro: 'Outro',
} as const;

export const AGE_BANDS = {
  menor_16: 'Menores de 16',
  '16_17': '16 e 17',
  '18_mais': '18 ou mais',
} as const;

export const CONTACT_RELATIONS = {
  professor: 'Professor(a)',
  mentor: 'Mentor(a)',
  coordenador: 'Coordenador(a)',
  responsavel_integrante: 'Pai, mãe ou responsável de integrante',
  outro: 'Outro',
} as const;

export const INSTITUTION_AUTHORIZED = {
  sim: 'Sim',
  nao: 'Não',
  nao_se_aplica: 'Não se aplica',
} as const;

export const HARDWARE = {
  control_hub: 'Control Hub',
  expansion_hub: 'Expansion Hub',
  servo_hub: 'Servo Hub',
} as const;

export const STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

/** Declarações da Etapa 4 (sem a caixa do captcha). O texto é gravado como prova do aceite. */
export const REQUIRED_DECLARATIONS: readonly string[] = [
  'Li e aceito os Termos de Uso.',
  'Li e estou ciente da Política de Privacidade.',
  'Li e aceito o Termo de Responsabilidade do Técnico.',
  'Declaro que as informações deste pedido são verdadeiras.',
  'Declaro ser maior de 18 anos e responsável pelas contas dos estudantes da equipe.',
  'Antes de convidar estudantes menores de idade, confirmarei que a instituição tem a autorização dos pais ou responsáveis cobrindo o uso do IRONLab.',
  'Removerei do IRONLab quem deixar a equipe.',
];

export type TeamRequestInput = {
  teamName: string;
  ftcNumber: number;
  season: string;
  foundedYear: number;
  institution: string;
  institutionType: keyof typeof INSTITUTION_TYPES;
  city: string;
  state: (typeof STATES)[number];
  expectedStudents: number;
  studentAgeBands: (keyof typeof AGE_BANDS)[];
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  contactRelation: keyof typeof CONTACT_RELATIONS;
  contactRelationOther: string;
  institutionAuthorized: keyof typeof INSTITUTION_AUTHORIZED;
  adultDeclared: boolean;
  intendedUse: string;
  hardware: (keyof typeof HARDWARE)[];
  hardwareOther: string;
  howFound: string;
  message: string;
  termsVersions: string[];
  declarations: string[];
};

export type ValidationResult =
  | { ok: true; value: TeamRequestInput }
  | { ok: false; errors: Partial<Record<keyof TeamRequestInput, string>> & Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function keysOf<T extends object>(obj: T): string[] {
  return Object.keys(obj);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function validateTeamRequest(input: unknown, now: Date = new Date()): ValidationResult {
  if (!input || typeof input !== 'object') return { ok: false, errors: { form: 'Pedido inválido.' } };
  const raw = input as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const teamName = text(raw.teamName);
  if (teamName.length < 2 || teamName.length > 120) errors.teamName = 'Informe o nome da equipe (2 a 120 caracteres).';

  if (!isInt(raw.ftcNumber, 1, 999_999)) errors.ftcNumber = 'Informe o número oficial da equipe FTC.';

  const season = text(raw.season).replace(/\s*[–—-]\s*/, '-');
  const seasonMatch = /^(\d{4})-(\d{4})$/.exec(season);
  if (!seasonMatch || Number(seasonMatch[2]) !== Number(seasonMatch[1]) + 1) {
    errors.season = 'Informe a temporada no formato 2026–2027.';
  }

  if (!isInt(raw.foundedYear, 2005, now.getFullYear())) {
    errors.foundedYear = `Informe um ano entre 2005 e ${now.getFullYear()}.`;
  }

  const institution = text(raw.institution);
  if (institution.length < 1 || institution.length > 200) errors.institution = 'Informe a instituição.';
  if (!keysOf(INSTITUTION_TYPES).includes(String(raw.institutionType))) errors.institutionType = 'Escolha o tipo de instituição.';

  const city = text(raw.city);
  if (city.length < 1 || city.length > 120) errors.city = 'Informe a cidade.';
  if (!(STATES as readonly string[]).includes(String(raw.state))) errors.state = 'Escolha a UF.';

  if (!isInt(raw.expectedStudents, 1, 200)) errors.expectedStudents = 'Informe de 1 a 200 estudantes.';

  const studentAgeBands = stringArray(raw.studentAgeBands);
  if (studentAgeBands.length === 0 || studentAgeBands.some((b) => !keysOf(AGE_BANDS).includes(b))) {
    errors.studentAgeBands = 'Marque ao menos uma faixa etária.';
  }

  const contactName = text(raw.contactName);
  if (contactName.length < 3 || contactName.length > 120) errors.contactName = 'Informe o nome completo (3 a 120 caracteres).';

  const contactEmail = text(raw.contactEmail).toLowerCase();
  if (!EMAIL.test(contactEmail) || contactEmail.length > 254) errors.contactEmail = 'Informe um e-mail válido.';

  const contactPhone = text(raw.contactPhone).replace(/\D/g, '');
  if (contactPhone.length < 10 || contactPhone.length > 13) errors.contactPhone = 'Informe o telefone com DDD.';

  if (!keysOf(CONTACT_RELATIONS).includes(String(raw.contactRelation))) errors.contactRelation = 'Escolha o vínculo com a equipe.';
  const contactRelationOther = text(raw.contactRelationOther);
  if (raw.contactRelation === 'outro' && (contactRelationOther.length < 2 || contactRelationOther.length > 120)) {
    errors.contactRelationOther = 'Descreva o vínculo com a equipe.';
  }

  if (!keysOf(INSTITUTION_AUTHORIZED).includes(String(raw.institutionAuthorized))) {
    errors.institutionAuthorized = 'Informe se a instituição autorizou o cadastro.';
  }
  if (raw.adultDeclared !== true) errors.adultDeclared = 'O responsável precisa ser maior de 18 anos.';

  const intendedUse = text(raw.intendedUse);
  if (intendedUse.length < 20 || intendedUse.length > 1000) {
    errors.intendedUse = 'Conte em 20 a 1.000 caracteres como a equipe vai usar o IRONLab.';
  }

  const hardware = stringArray(raw.hardware);
  if (hardware.some((h) => !keysOf(HARDWARE).includes(h))) errors.hardware = 'Opção de hardware inválida.';
  const hardwareOther = text(raw.hardwareOther);
  if (hardwareOther.length > 200) errors.hardwareOther = 'Use até 200 caracteres.';
  const howFound = text(raw.howFound);
  if (howFound.length > 200) errors.howFound = 'Use até 200 caracteres.';
  const message = text(raw.message);
  if (message.length > 1000) errors.message = 'Use até 1.000 caracteres.';

  const termsVersions = stringArray(raw.termsVersions);
  if (termsVersions.length !== 3 || termsVersions.some((id) => !UUID.test(id))) {
    errors.termsVersions = 'Leia e aceite os três documentos.';
  }

  const declarations = stringArray(raw.declarations);
  if (REQUIRED_DECLARATIONS.some((d) => !declarations.includes(d))) {
    errors.declarations = 'Marque todas as declarações obrigatórias.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      teamName,
      ftcNumber: raw.ftcNumber as number,
      season,
      foundedYear: raw.foundedYear as number,
      institution,
      institutionType: raw.institutionType as TeamRequestInput['institutionType'],
      city,
      state: raw.state as TeamRequestInput['state'],
      expectedStudents: raw.expectedStudents as number,
      studentAgeBands: [...new Set(studentAgeBands)] as TeamRequestInput['studentAgeBands'],
      contactName,
      contactEmail,
      contactPhone,
      contactRelation: raw.contactRelation as TeamRequestInput['contactRelation'],
      contactRelationOther: raw.contactRelation === 'outro' ? contactRelationOther : '',
      institutionAuthorized: raw.institutionAuthorized as TeamRequestInput['institutionAuthorized'],
      adultDeclared: true,
      intendedUse,
      hardware: [...new Set(hardware)] as TeamRequestInput['hardware'],
      hardwareOther,
      howFound,
      message,
      termsVersions,
      declarations: REQUIRED_DECLARATIONS.slice(),
    },
  };
}

/** Converte o pedido validado para as colunas de iron_team_requests. */
export function toDbPayload(v: TeamRequestInput): Record<string, unknown> {
  const orNull = (s: string) => (s ? s : null);
  return {
    team_name: v.teamName,
    ftc_number: v.ftcNumber,
    season: v.season,
    founded_year: v.foundedYear,
    institution: v.institution,
    institution_type: v.institutionType,
    city: v.city,
    state: v.state,
    expected_students: v.expectedStudents,
    student_age_bands: v.studentAgeBands,
    contact_name: v.contactName,
    contact_email: v.contactEmail,
    contact_phone: v.contactPhone,
    contact_relation: v.contactRelation,
    contact_relation_other: orNull(v.contactRelationOther),
    institution_authorized: v.institutionAuthorized,
    intended_use: v.intendedUse,
    hardware: v.hardware,
    hardware_other: orNull(v.hardwareOther),
    how_found: orNull(v.howFound),
    message: orNull(v.message),
    terms_versions: v.termsVersions,
    declarations: v.declarations,
  };
}
