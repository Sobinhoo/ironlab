import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, CloudUpload, Copy, Download, FilePlus2, FileUp, FolderOpen, RefreshCw, Search, Trash2, Unlink, Users } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import type { Project } from '../../app/useProject';
import type { TeamRobotState } from '../../app/useTeamRobot';
import { archiveTeamRobot, listTeamRobots, type TeamRobot } from '../../sync/teamRobotsApi';
import { formatDateTime, normalizeSearch, pluralize } from '../../lib/format';
import { isActuatorNode, isHubNode } from '../../utils/mapLayout';
import type { LibraryItem } from '../../utils/projectStorage';
import Dialog from '../ui/Dialog';
import { useConfirm, useToast } from '../ui/feedbackContext';

type Props = {
  project: Project;
  team: TeamRobotState;
  onClose: () => void;
};

function summary(item: LibraryItem): string {
  const nodes = item.project.nodes;
  const hubs = nodes.filter(isHubNode).length;
  const actuators = nodes.filter(isActuatorNode).length;
  return `${pluralize(hubs, 'hub', 'hubs')}, ${pluralize(actuators, 'componente', 'componentes')}`;
}

export default function ProjectsSheet({ project, team, onClose }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const auth = useAuth();
  const isTeamRobot = Boolean(project.robot.teamId);
  const [query, setQuery] = useState('');
  const [name, setName] = useState(project.robot.name);
  const fileRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const q = normalizeSearch(query);
    return project.library.filter((item) => !q || normalizeSearch(item.name).includes(q));
  }, [project.library, query]);

  const showTeam = Boolean(auth.team && auth.accessToken && auth.mode === 'online');
  const [teamRobots, setTeamRobots] = useState<TeamRobot[] | null>(null);
  const [teamError, setTeamError] = useState('');
  const token = auth.accessToken;
  const loadTeamRobots = useCallback(async () => {
    if (!showTeam || !token) return;
    try {
      setTeamRobots(await listTeamRobots(token));
      setTeamError('');
    } catch (error) {
      setTeamError(error instanceof Error ? error.message : 'Não foi possível carregar os robôs da equipe.');
    }
  }, [showTeam, token]);
  useEffect(() => {
    if (!showTeam || !token) return;
    let cancelled = false;
    listTeamRobots(token)
      .then((rows) => {
        if (!cancelled) setTeamRobots(rows);
      })
      .catch((error: unknown) => {
        if (!cancelled) setTeamError(error instanceof Error ? error.message : 'Não foi possível carregar os robôs da equipe.');
      });
    return () => {
      cancelled = true;
    };
  }, [showTeam, token]);

  async function archive(robot: TeamRobot) {
    if (!token) return;
    const ok = await confirm({
      title: `Arquivar “${robot.name}”?`,
      description:
        'O robô some da lista da equipe e ninguém mais consegue editá-lo. Quem já tem uma cópia no dispositivo pode mantê-la só lá. O histórico continua guardado no servidor.',
      confirmLabel: 'Arquivar',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await archiveTeamRobot(token, robot.id);
      toast({ title: 'Robô arquivado', description: robot.name, tone: 'success' });
      void loadTeamRobots();
    } catch (error) {
      toast({ title: 'Não foi possível arquivar', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  }

  async function remove(item: LibraryItem) {
    const ok = await confirm({
      title: `Excluir “${item.name}” deste dispositivo?`,
      description: 'O mapa e o histórico de manutenção deste robô serão removidos da biblioteca local. Exporte um JSON antes, se quiser guardar uma cópia.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    const removed = project.deleteProject(item.id);
    if (removed) {
      toast({
        title: 'Projeto excluído',
        description: removed.name,
        action: { label: 'Desfazer', onClick: () => project.restoreProject(removed) },
      });
    }
  }

  return (
    <Dialog title="Projetos" description="Cada robô é um projeto, salvo automaticamente neste dispositivo." variant="sheet" onClose={onClose}>
      <div className="sheet-stack">
        <section className="sheet-section">
          <h3 className="section-title">Projeto aberto</h3>
          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim() && name.trim() !== project.robot.name) {
                project.renameRobot(name.trim());
                toast({ title: 'Projeto renomeado', tone: 'success' });
              }
            }}
          >
            <input className="input" aria-label="Nome do robô" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="btn" disabled={!name.trim() || name.trim() === project.robot.name}>
              Renomear
            </button>
          </form>
          <p className="subtle small">
            Criado em {formatDateTime(project.robot.createdAt)}.{' '}
            {isTeamRobot
              ? 'Robô da equipe: todos os membros editam juntos e as mudanças aparecem em tempo real.'
              : 'Robô só deste dispositivo.'}
          </p>
          {isTeamRobot && team.status?.state === 'error' && (
            <div className="callout callout--danger callout--stack">
              <p>{team.status.error}</p>
              <div className="button-row">
                <button type="button" className="btn btn--sm" onClick={team.retry}>
                  <RefreshCw /> Tentar de novo
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Parar de sincronizar este robô?',
                      description:
                        'O robô continua neste dispositivo como está agora, mas deixa de receber e enviar mudanças da equipe. Edições ainda não enviadas ficam só aqui.',
                      confirmLabel: 'Manter só neste dispositivo',
                    });
                    if (ok) project.unlinkFromTeam();
                  }}
                >
                  <Unlink /> Manter só neste dispositivo
                </button>
              </div>
            </div>
          )}
          <div className="button-row">
            {team.canShare && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={async () => {
                  const ok = await confirm({
                    title: `Enviar “${project.robot.name}” para a equipe?`,
                    description: `Todos os membros da equipe ${auth.team?.name ?? ''} poderão abrir e editar este robô, e as mudanças passam a ser guardadas também no servidor do IRONLab. O técnico pode arquivá-lo depois.`,
                    confirmLabel: 'Enviar para a equipe',
                  });
                  if (!ok) return;
                  try {
                    await team.shareToTeam();
                    toast({ title: 'Robô enviado para a equipe', description: 'Agora a equipe edita junto, em tempo real.', tone: 'success' });
                    void loadTeamRobots();
                  } catch (error) {
                    toast({ title: 'Não foi possível enviar', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
                  }
                }}
              >
                <CloudUpload /> Enviar para a equipe
              </button>
            )}
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                const copy = project.duplicateProject(`${project.robot.name} (cópia)`);
                toast({ title: 'Cópia criada', description: copy.robot.name, tone: 'success' });
              }}
            >
              <Copy /> Duplicar
            </button>
            <button type="button" className="btn btn--sm" onClick={project.exportProject}>
              <Download /> Exportar JSON
            </button>
            <button type="button" className="btn btn--sm" onClick={() => fileRef.current?.click()}>
              <FileUp /> Importar JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                try {
                  const imported = await project.importProject(file);
                  toast({ title: 'Projeto importado', description: imported.robot.name, tone: 'success' });
                  onClose();
                } catch (error) {
                  toast({ title: 'Importação recusada', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
                }
              }}
            />
          </div>
        </section>

        {showTeam && (
          <section className="sheet-section">
            <div className="section-title">
              <span>
                <Users aria-hidden="true" className="section-title__icon" /> Robôs da equipe{' '}
                {teamRobots && <small>{pluralize(teamRobots.length, 'robô', 'robôs')}</small>}
              </span>
              <button type="button" className="icon-btn icon-btn--sm" aria-label="Atualizar lista" title="Atualizar lista" onClick={() => void loadTeamRobots()}>
                <RefreshCw />
              </button>
            </div>
            {teamError && <p className="text-danger small">{teamError}</p>}
            {!teamRobots && !teamError && <p className="subtle small">Carregando…</p>}
            {teamRobots && teamRobots.length === 0 && (
              <p className="subtle small">Nenhum robô da equipe ainda. Abra um robô e use “Enviar para a equipe”.</p>
            )}
            {teamRobots && teamRobots.length > 0 && (
              <ul className="project-list">
                {teamRobots.map((robot) => {
                  const current = robot.id === project.robot.id;
                  return (
                    <li key={robot.id} className={`project-item${current ? ' project-item--current' : ''}`}>
                      <div className="project-item__info">
                        <strong>
                          {robot.name} {current && <span className="pill pill--accent">aberto</span>}
                        </strong>
                        <small>
                          Alterado em {formatDateTime(robot.updated_at)}
                          {robot.updated_by_name ? ` por ${robot.updated_by_name}` : ''}
                        </small>
                      </div>
                      <span className="project-item__actions">
                        {!current && (
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => {
                              project.openTeamRobot(robot.id, robot.name, auth.team!.id);
                              toast({ title: `${robot.name} aberto`, description: 'Edição em equipe, em tempo real.' });
                              onClose();
                            }}
                          >
                            <FolderOpen /> Abrir
                          </button>
                        )}
                        {auth.isTecnico && (
                          <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            aria-label={`Arquivar ${robot.name}`}
                            title="Arquivar (some da lista da equipe)"
                            onClick={() => void archive(robot)}
                          >
                            <Archive />
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <section className="sheet-section">
          <div className="section-title">
            <span>
              Biblioteca <small>{pluralize(project.library.length, 'robô', 'robôs')}</small>
            </span>
            <button
              type="button"
              className="btn btn--sm btn--primary"
              onClick={() => {
                const created = project.newProject();
                toast({
                  title: `${created.robot.name} criado`,
                  description: 'O projeto anterior continua salvo na biblioteca.',
                  tone: 'success',
                });
                onClose();
              }}
            >
              <FilePlus2 /> Novo robô
            </button>
          </div>
          {project.library.length > 4 && (
            <div className="input-group filters__search">
              <Search className="filters__search-icon" aria-hidden="true" />
              <input className="input" placeholder="Buscar robôs" aria-label="Buscar robôs" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
          )}
          <ul className="project-list">
            {items.map((item) => {
              const current = item.id === project.robot.id;
              return (
                <li key={item.id} className={`project-item${current ? ' project-item--current' : ''}`}>
                  <div className="project-item__info">
                    <strong>
                      {item.name} {current && <span className="pill pill--accent">aberto</span>}{' '}
                      {item.project.robot.teamId && <span className="pill">equipe</span>}
                    </strong>
                    <small>
                      {summary(item)}, alterado em {formatDateTime(item.updatedAt)}
                    </small>
                  </div>
                  {!current && (
                    <span className="project-item__actions">
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => {
                          project.openProject(item.id);
                          toast({ title: `${item.name} aberto` });
                          onClose();
                        }}
                      >
                        <FolderOpen /> Abrir
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={`Excluir ${item.name}`}
                        title="Excluir deste dispositivo"
                        onClick={() => void remove(item)}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="subtle small">
            A biblioteca fica no armazenamento deste navegador ou do app desktop. Robôs da equipe também ficam no servidor e
            abrem em qualquer dispositivo da equipe; os demais, exporte o JSON para levar a outro computador.
          </p>
        </section>
      </div>
    </Dialog>
  );
}
