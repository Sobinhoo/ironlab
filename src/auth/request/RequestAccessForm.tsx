import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, LoaderCircle } from 'lucide-react';
import {
  AGE_BANDS,
  CONTACT_RELATIONS,
  HARDWARE,
  INSTITUTION_AUTHORIZED,
  INSTITUTION_TYPES,
  REQUIRED_DECLARATIONS,
  STATES,
  validateTeamRequest,
  type TeamRequestInput,
} from '../../../supabase/functions/_shared/teamRequest';
import {
  fetchActiveTerms,
  NetworkError,
  submitTeamRequest,
  TERMS_TITLES,
  ValidationError,
  type TermsKind,
  type TermsVersion,
} from '../authApi';
import TermsMarkdown from '../TermsMarkdown';
import { clearDraft, loadDraft, saveDraft, type RequestDraft } from './requestDraft';
import Turnstile from './Turnstile';

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '';
const REVIEW_DAYS = Number(import.meta.env.VITE_REQUEST_REVIEW_DAYS ?? 5) || 5;

/** Os três primeiros itens de REQUIRED_DECLARATIONS são o aceite de cada termo. */
const TERMS_DECLARATION: Record<TermsKind, string> = {
  uso: REQUIRED_DECLARATIONS[0],
  privacidade: REQUIRED_DECLARATIONS[1],
  responsabilidade_tecnico: REQUIRED_DECLARATIONS[2],
};
const OTHER_DECLARATIONS = REQUIRED_DECLARATIONS.slice(3);

const STEPS: { title: string; fields: (keyof TeamRequestInput)[] }[] = [
  {
    title: 'Equipe',
    fields: ['teamName', 'ftcNumber', 'season', 'foundedYear', 'institution', 'institutionType', 'city', 'state', 'expectedStudents', 'studentAgeBands'],
  },
  {
    title: 'Responsável',
    fields: ['contactName', 'contactEmail', 'contactPhone', 'contactRelation', 'contactRelationOther', 'institutionAuthorized', 'adultDeclared'],
  },
  { title: 'Uso', fields: ['intendedUse', 'hardware', 'hardwareOther', 'howFound', 'message'] },
  { title: 'Termos', fields: ['termsVersions', 'declarations'] },
  { title: 'Revisão', fields: [] },
];

function currentSeason(now = new Date()): string {
  const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}–${start + 1}`;
}

function toInput(draft: RequestDraft, terms: string[], declarations: string[]): Record<string, unknown> {
  return {
    teamName: '',
    season: currentSeason(),
    institution: '',
    city: '',
    studentAgeBands: [],
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    contactRelationOther: '',
    adultDeclared: false,
    intendedUse: '',
    hardware: [],
    hardwareOther: '',
    howFound: '',
    message: '',
    ...draft,
    termsVersions: terms,
    declarations,
  };
}

function Field({ label, error, hint, children, wide }: { label: string; error?: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' request-form__wide' : ''}`}>
      <span className="field__label">{label}</span>
      {children}
      {hint && !error && <span className="field__hint">{hint}</span>}
      {error && <span className="field__error">{error}</span>}
    </label>
  );
}

function Options<T extends string>({
  legend,
  options,
  value,
  onChange,
  error,
}: {
  legend: string;
  options: Record<T, string>;
  value: T[];
  onChange: (value: T[]) => void;
  error?: string;
}) {
  return (
    <fieldset className="field request-form__wide request-form__options">
      <legend className="field__label">{legend}</legend>
      {(Object.keys(options) as T[]).map((key) => (
        <label key={key} className="check">
          <input
            type="checkbox"
            checked={value.includes(key)}
            onChange={(event) => onChange(event.target.checked ? [...value, key] : value.filter((v) => v !== key))}
          />
          <span>{options[key]}</span>
        </label>
      ))}
      {error && <span className="field__error">{error}</span>}
    </fieldset>
  );
}

/** Formulário público "Solicitar acesso para minha equipe" (docs/termos/formulario-de-adesao.md). */
export default function RequestAccessForm({ onBack }: { onBack: () => void }) {
  const [draft, setDraft] = useState<RequestDraft>(loadDraft);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState<TermsVersion[] | null>(null);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [openDoc, setOpenDoc] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState<Record<string, boolean>>({});
  const [declarations, setDeclarations] = useState<Record<string, boolean>>({});
  const [captcha, setCaptcha] = useState<string | null>(null);
  /** Muda a cada tentativa de envio que falha: o código da verificação só vale uma vez. */
  const [captchaRound, setCaptchaRound] = useState(0);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetchActiveTerms()
      .then(setTerms)
      .catch(() => setNotice('Não foi possível carregar os termos. Verifique a conexão e recarregue a página.'));
  }, []);

  useEffect(() => saveDraft(draft), [draft]);

  const termIds = useMemo(() => (terms ?? []).filter((t) => acceptedTerms[t.id]).map((t) => t.id), [terms, acceptedTerms]);
  const declarationList = useMemo(() => {
    const fromTerms = (terms ?? []).filter((t) => acceptedTerms[t.id]).map((t) => TERMS_DECLARATION[t.kind]);
    return [...fromTerms, ...OTHER_DECLARATIONS.filter((d) => declarations[d])];
  }, [terms, acceptedTerms, declarations]);

  const set = <K extends keyof TeamRequestInput>(key: K, value: TeamRequestInput[K] | undefined) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const num = (raw: string) => (raw.trim() === '' ? undefined : Number(raw));
  const value = (key: keyof TeamRequestInput) => (draft[key] ?? '') as string | number;

  function stepErrors(index: number): Record<string, string> {
    const result = validateTeamRequest(toInput(draft, termIds, declarationList));
    if (result.ok) return {};
    const fields = index === 4 ? STEPS.flatMap((s) => s.fields) : STEPS[index].fields;
    return Object.fromEntries(Object.entries(result.errors).filter(([field]) => fields.includes(field as keyof TeamRequestInput)));
  }

  function next() {
    const found = stepErrors(step);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function submit() {
    const result = validateTeamRequest(toInput(draft, termIds, declarationList));
    if (!result.ok) {
      setErrors(result.errors);
      const firstBad = STEPS.findIndex((s) => s.fields.some((f) => result.errors[f]));
      if (firstBad >= 0) setStep(firstBad);
      return;
    }
    if (!captcha) {
      setNotice('Aguarde a verificação anti-robô, logo acima, terminar.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await submitTeamRequest(result.value, captcha);
      clearDraft();
      setDone(true);
    } catch (error) {
      if (error instanceof ValidationError) {
        setErrors(error.errors);
        setNotice(error.message);
      } else if (error instanceof NetworkError) {
        setNotice('Sem conexão com o servidor. Seu rascunho está salvo; tente de novo quando houver internet.');
      } else {
        setNotice(error instanceof Error ? error.message : 'Não foi possível enviar o pedido.');
      }
      setCaptcha(null);
      setCaptchaRound((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="auth-form request-form" role="status">
        <CheckCircle2 className="request-form__done-icon" aria-hidden="true" />
        <h1 className="auth-form__title">Pedido recebido</h1>
        <p className="auth-form__lead">
          Se estiver tudo certo, a Administração do IRONLab analisa em até {REVIEW_DAYS} dias úteis. Você receberá a resposta
          no e-mail informado. Enquanto isso, confirme com a sua escola se a autorização dos pais dos estudantes menores de
          idade cobre o uso de ferramentas digitais como o IRONLab.
        </p>
        <button type="button" className="btn btn--primary btn--lg btn--block" onClick={onBack}>
          Voltar para o login
        </button>
      </div>
    );
  }

  return (
    <div className="auth-form request-form">
      <div>
        <h1 className="auth-form__title">Solicitar acesso para minha equipe</h1>
        <p className="auth-form__lead">
          Preenchido pelo adulto que será o técnico da equipe. Leva cerca de 10 minutos; o rascunho fica salvo neste
          dispositivo.
        </p>
      </div>

      <ol className="request-form__steps" aria-label="Etapas">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
            <span>{i + 1}</span> {s.title}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="request-form__grid">
          <Field label="Nome da equipe *" error={errors.teamName} wide>
            <input className="input" value={value('teamName')} onChange={(e) => set('teamName', e.target.value)} maxLength={120} />
          </Field>
          <Field label="Número da equipe FTC *" error={errors.ftcNumber}>
            <input className="input" inputMode="numeric" value={value('ftcNumber')} onChange={(e) => set('ftcNumber', num(e.target.value))} />
          </Field>
          <Field label="Temporada atual *" error={errors.season} hint="Ex.: 2026–2027">
            <input className="input" value={(draft.season as string) ?? currentSeason()} onChange={(e) => set('season', e.target.value)} />
          </Field>
          <Field label="Equipe existe desde *" error={errors.foundedYear}>
            <input className="input" inputMode="numeric" value={value('foundedYear')} onChange={(e) => set('foundedYear', num(e.target.value))} />
          </Field>
          <Field label="Quantidade de estudantes *" error={errors.expectedStudents} hint="Sugestão de vagas; o número final é definido pela Administração.">
            <input className="input" inputMode="numeric" value={value('expectedStudents')} onChange={(e) => set('expectedStudents', num(e.target.value))} />
          </Field>
          <Field label="Instituição *" error={errors.institution} hint='Escola, ONG, universidade ou "independente".' wide>
            <input className="input" value={value('institution')} onChange={(e) => set('institution', e.target.value)} maxLength={200} />
          </Field>
          <Field label="Tipo de instituição *" error={errors.institutionType}>
            <select className="select" value={value('institutionType')} onChange={(e) => set('institutionType', e.target.value as TeamRequestInput['institutionType'])}>
              <option value="">Escolha…</option>
              {Object.entries(INSTITUTION_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>
          <Field label="Cidade *" error={errors.city}>
            <input className="input" value={value('city')} onChange={(e) => set('city', e.target.value)} maxLength={120} />
          </Field>
          <Field label="UF *" error={errors.state}>
            <select className="select" value={value('state')} onChange={(e) => set('state', e.target.value as TeamRequestInput['state'])}>
              <option value="">—</option>
              {STATES.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </select>
          </Field>
          <Options legend="Faixa etária dos estudantes *" options={AGE_BANDS} value={draft.studentAgeBands ?? []} onChange={(v) => set('studentAgeBands', v)} error={errors.studentAgeBands} />
        </div>
      )}

      {step === 1 && (
        <div className="request-form__grid">
          <Field label="Nome completo *" error={errors.contactName} wide>
            <input className="input" autoComplete="name" value={value('contactName')} onChange={(e) => set('contactName', e.target.value)} maxLength={120} />
          </Field>
          <Field label="E-mail *" error={errors.contactEmail} hint="Será o login do técnico e recebe o convite.">
            <input className="input" type="email" autoComplete="email" value={value('contactEmail')} onChange={(e) => set('contactEmail', e.target.value)} />
          </Field>
          <Field label="Telefone com DDD *" error={errors.contactPhone}>
            <input className="input" type="tel" autoComplete="tel" value={value('contactPhone')} onChange={(e) => set('contactPhone', e.target.value)} />
          </Field>
          <Field label="Vínculo com a equipe *" error={errors.contactRelation}>
            <select className="select" value={value('contactRelation')} onChange={(e) => set('contactRelation', e.target.value as TeamRequestInput['contactRelation'])}>
              <option value="">Escolha…</option>
              {Object.entries(CONTACT_RELATIONS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>
          {draft.contactRelation === 'outro' && (
            <Field label="Qual vínculo? *" error={errors.contactRelationOther}>
              <input className="input" value={value('contactRelationOther')} onChange={(e) => set('contactRelationOther', e.target.value)} maxLength={120} />
            </Field>
          )}
          <Field
            label="A instituição autorizou o cadastro? *"
            error={errors.institutionAuthorized}
            hint='Se "não", o pedido segue, mas a autorização é exigida antes de convidar estudantes.'
            wide
          >
            <select className="select" value={value('institutionAuthorized')} onChange={(e) => set('institutionAuthorized', e.target.value as TeamRequestInput['institutionAuthorized'])}>
              <option value="">Escolha…</option>
              {Object.entries(INSTITUTION_AUTHORIZED).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>
          <label className="check request-form__wide">
            <input type="checkbox" checked={draft.adultDeclared === true} onChange={(e) => set('adultDeclared', e.target.checked)} />
            <span>Declaro ser maior de 18 anos. *</span>
          </label>
          {errors.adultDeclared && <span className="field__error request-form__wide">{errors.adultDeclared}</span>}
        </div>
      )}

      {step === 2 && (
        <div className="request-form__grid">
          <Field label="Para que a equipe pretende usar o IRONLab? *" error={errors.intendedUse} hint="De 20 a 1.000 caracteres." wide>
            <textarea className="textarea" rows={4} maxLength={1000} value={value('intendedUse')} onChange={(e) => set('intendedUse', e.target.value)} />
          </Field>
          <Options legend="Hardware da equipe" options={HARDWARE} value={draft.hardware ?? []} onChange={(v) => set('hardware', v)} error={errors.hardware} />
          <Field label="Outro hardware" error={errors.hardwareOther} wide>
            <input className="input" maxLength={200} value={value('hardwareOther')} onChange={(e) => set('hardwareOther', e.target.value)} />
          </Field>
          <Field label="Como conheceu o IRONLab" error={errors.howFound} wide>
            <input className="input" maxLength={200} value={value('howFound')} onChange={(e) => set('howFound', e.target.value)} />
          </Field>
          <Field label="Observações" error={errors.message} wide>
            <textarea className="textarea" rows={3} maxLength={1000} value={value('message')} onChange={(e) => set('message', e.target.value)} />
          </Field>
        </div>
      )}

      {step === 3 && (
        <div className="request-form__terms">
          <p className="subtle">Abra cada documento para liberar a caixa de aceite. Registramos a versão e o código de verificação de cada um.</p>
          {!terms && <LoaderCircle className="spinner" aria-label="Carregando termos" />}
          {terms?.map((doc) => (
            <section key={doc.id} className="terms-screen__doc">
              <button
                type="button"
                className="terms-screen__toggle"
                aria-expanded={openDoc === doc.id}
                onClick={() => {
                  setOpenDoc(openDoc === doc.id ? null : doc.id);
                  setOpened((o) => ({ ...o, [doc.id]: true }));
                }}
              >
                <FileText aria-hidden="true" />
                <span>
                  {TERMS_TITLES[doc.kind]} <small>v{doc.version}</small>
                </span>
              </button>
              {openDoc === doc.id && (
                <div className="terms-screen__body" tabIndex={0}>
                  <TermsMarkdown markdown={doc.body_md} />
                </div>
              )}
              <label className="check">
                <input
                  type="checkbox"
                  disabled={!opened[doc.id]}
                  checked={Boolean(acceptedTerms[doc.id])}
                  onChange={(e) => setAcceptedTerms((a) => ({ ...a, [doc.id]: e.target.checked }))}
                />
                <span>{TERMS_DECLARATION[doc.kind]} *</span>
              </label>
            </section>
          ))}
          {OTHER_DECLARATIONS.map((text) => (
            <label key={text} className="check">
              <input type="checkbox" checked={Boolean(declarations[text])} onChange={(e) => setDeclarations((d) => ({ ...d, [text]: e.target.checked }))} />
              <span>{text} *</span>
            </label>
          ))}
          {(errors.termsVersions || errors.declarations) && (
            <span className="field__error">{errors.termsVersions ?? errors.declarations}</span>
          )}
        </div>
      )}

      {step === 4 && (
        <dl className="request-form__review">
          <dt>Equipe</dt>
          <dd>
            {draft.teamName} · FTC {draft.ftcNumber} · temporada {draft.season ?? currentSeason()} · desde {draft.foundedYear}
          </dd>
          <dt>Instituição</dt>
          <dd>
            {draft.institution} ({draft.institutionType ? INSTITUTION_TYPES[draft.institutionType] : '—'}) · {draft.city}/{draft.state}
          </dd>
          <dt>Estudantes</dt>
          <dd>
            {draft.expectedStudents} · {(draft.studentAgeBands ?? []).map((b) => AGE_BANDS[b]).join(', ')}
          </dd>
          <dt>Responsável</dt>
          <dd>
            {draft.contactName} · {draft.contactEmail} · {draft.contactPhone}
          </dd>
          <dt>Uso</dt>
          <dd>{draft.intendedUse}</dd>
          <dt>Termos</dt>
          <dd>{termIds.length} de 3 aceitos · {declarationList.length} de {REQUIRED_DECLARATIONS.length} declarações</dd>
        </dl>
      )}

      {step === 4 &&
        (SITE_KEY ? (
          <div className="request-form__captcha">
            <Turnstile key={captchaRound} siteKey={SITE_KEY} onToken={setCaptcha} onError={setNotice} />
            {!captcha && <p className="field__hint">Aguarde a verificação anti-robô terminar para enviar o pedido.</p>}
          </div>
        ) : (
          <p className="auth-form__notice auth-form__notice--danger">Verificação anti-robô não configurada (VITE_TURNSTILE_SITE_KEY).</p>
        ))}

      {notice && (
        <p className="auth-form__notice auth-form__notice--danger" role="alert">
          {notice}
        </p>
      )}

      <div className="request-form__nav">
        <button type="button" className="btn btn--ghost" onClick={() => (step === 0 ? onBack() : setStep(step - 1))}>
          <ArrowLeft /> {step === 0 ? 'Voltar para o login' : 'Voltar'}
        </button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn btn--primary" onClick={next}>
            Continuar <ArrowRight />
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={submit} disabled={busy || !captcha}>
            {busy && <LoaderCircle className="spinner" />}
            Enviar pedido
          </button>
        )}
      </div>
    </div>
  );
}
