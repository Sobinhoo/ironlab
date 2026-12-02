import { useEffect, useState } from 'react';
import { Check, LoaderCircle, X } from 'lucide-react';
import { useToast } from '../components/ui/feedbackContext';
import { approveTeamRequest, listRequests, rejectRequest, resolveSeatRequest, type SeatRequest, type TeamRequest } from '../auth/adminApi';
import { dateTime, errorMessage, label, LABELS } from './format';

type Item = TeamRequest | SeatRequest;

const CHECKLIST = [
  'O número FTC existe e corresponde ao nome da equipe (site oficial da FIRST).',
  'O e-mail e o vínculo do responsável são plausíveis.',
  'O número de vagas pedido é compatível com o tamanho típico de uma equipe FTC.',
  'Não há outra equipe aprovada com o mesmo número FTC.',
];

/** Fila de pedidos de adesão e de vagas. */
export default function RequestsTab({ token, onChanged }: { token: string; onChanged: () => void }) {
  const toast = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [seats, setSeats] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listRequests(token)
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setSelected((current) => (current && rows.some((r) => r.id === current) ? current : rows[0]?.id ?? null));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, 'Não foi possível carregar os pedidos.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, reload]);

  const item = items?.find((i) => i.id === selected) ?? null;
  const suggested = item ? (item.kind === 'team' ? item.expected_students : item.team.seat_limit + item.requested_seats) : 0;

  async function act(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await run();
      toast({ title: success, tone: 'success' });
      setSeats('');
      setNote('');
      setReload((n) => n + 1);
      onChanged();
    } catch (err) {
      toast({ title: 'Ação não concluída', description: errorMessage(err, ''), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="auth-form__notice auth-form__notice--danger">{error}</p>;
  if (!items) return <p className="muted"><LoaderCircle className="spinner" /> Carregando pedidos…</p>;
  if (!items.length) return <p className="muted admin__empty">Nenhum pedido pendente.</p>;

  const seatValue = seats === '' ? String(suggested) : seats;

  return (
    <div className="admin__split">
      <ul className="admin__list" aria-label="Pedidos pendentes">
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" className={`admin__row${i.id === selected ? ' is-selected' : ''}`} onClick={() => setSelected(i.id)}>
              <strong>{i.kind === 'team' ? i.team_name : i.team.name}</strong>
              <small>
                {i.kind === 'team' ? `Adesão · FTC ${i.ftc_number}` : `+${i.requested_seats} vagas`} · {dateTime(i.created_at)}
              </small>
            </button>
          </li>
        ))}
      </ul>

      {item && (
        <section className="admin__detail">
          {item.kind === 'team' ? (
            <>
              <h3 className="section-title">{item.team_name} · FTC {item.ftc_number}</h3>
              <dl className="admin__dl">
                <dt>Instituição</dt>
                <dd>{item.institution} ({label(LABELS.INSTITUTION_TYPES, item.institution_type)}) · {item.city}/{item.state}</dd>
                <dt>Temporada</dt>
                <dd>{item.season} · existe desde {item.founded_year}</dd>
                <dt>Estudantes</dt>
                <dd>{item.expected_students} · {item.student_age_bands.map((b) => label(LABELS.AGE_BANDS, b)).join(', ')}</dd>
                <dt>Responsável</dt>
                <dd>
                  {item.contact_name} · {item.contact_email} · {item.contact_phone}
                  <br />
                  {item.contact_relation === 'outro' ? item.contact_relation_other : label(LABELS.CONTACT_RELATIONS, item.contact_relation)}
                  {' · instituição autorizou: '}
                  {label(LABELS.INSTITUTION_AUTHORIZED, item.institution_authorized)}
                </dd>
                <dt>Uso pretendido</dt>
                <dd>{item.intended_use}</dd>
                <dt>Hardware</dt>
                <dd>{[...item.hardware.map((h) => label(LABELS.HARDWARE, h)), item.hardware_other].filter(Boolean).join(', ') || '—'}</dd>
                {item.how_found && (<><dt>Como conheceu</dt><dd>{item.how_found}</dd></>)}
                {item.message && (<><dt>Observações</dt><dd>{item.message}</dd></>)}
                <dt>Aceites</dt>
                <dd>
                  {item.terms_versions.length} termos e {item.declarations.length} declarações em {dateTime(item.accepted_at)}
                </dd>
              </dl>
              <details className="admin__checklist">
                <summary>Checklist de análise</summary>
                <ul>{CHECKLIST.map((c) => <li key={c}>{c}</li>)}</ul>
              </details>
            </>
          ) : (
            <>
              <h3 className="section-title">Mais vagas para {item.team.name}</h3>
              <dl className="admin__dl">
                <dt>Pedido por</dt>
                <dd>{item.requested_by_name ?? '—'}</dd>
                <dt>Vagas</dt>
                <dd>{item.team.seats_used} de {item.team.seat_limit} ocupadas · pede +{item.requested_seats}</dd>
                {item.note && (<><dt>Motivo</dt><dd>{item.note}</dd></>)}
              </dl>
            </>
          )}

          <div className="admin__actions">
            <label className="field admin__seats">
              <span className="field__label">{item.kind === 'team' ? 'Vagas de estudante' : 'Novo limite'}</span>
              <input className="input" type="number" min={0} max={200} value={seatValue} onChange={(e) => setSeats(e.target.value)} />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() =>
                void act(
                  () => (item.kind === 'team' ? approveTeamRequest(token, item.id, Number(seatValue)) : resolveSeatRequest(token, item.id, true, Number(seatValue))),
                  item.kind === 'team' ? 'Equipe aprovada. O técnico recebeu o convite por e-mail.' : 'Vagas atualizadas'
                )
              }
            >
              {busy ? <LoaderCircle className="spinner" /> : <Check />} Aprovar
            </button>
          </div>
          <div className="admin__actions">
            {item.kind === 'team' && (
              <input className="input" placeholder="Motivo da recusa (fica registrado; avise o responsável por e-mail)" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Motivo da recusa" />
            )}
            <button
              type="button"
              className="btn btn--danger"
              disabled={busy || (item.kind === 'team' && note.trim().length < 3)}
              onClick={() =>
                void act(() => (item.kind === 'team' ? rejectRequest(token, item.id, note) : resolveSeatRequest(token, item.id, false)), 'Pedido recusado')
              }
            >
              <X /> Recusar
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
