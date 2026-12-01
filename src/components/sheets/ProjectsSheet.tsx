import { useMemo, useRef, useState } from 'react';
import { Copy, Download, FilePlus2, FileUp, FolderOpen, Search, Trash2 } from 'lucide-react';
import type { Project } from '../../app/useProject';
import { formatDateTime, normalizeSearch, pluralize } from '../../lib/format';
import { isActuatorNode, isHubNode } from '../../utils/mapLayout';
import type { LibraryItem } from '../../utils/projectStorage';
import Dialog from '../ui/Dialog';
import { useConfirm, useToast } from '../ui/feedbackContext';

type Props = {
  project: Project;
  onClose: () => void;
};

function summary(item: LibraryItem): string {
  const nodes = item.project.nodes;
  const hubs = nodes.filter(isHubNode).length;
  const actuators = nodes.filter(isActuatorNode).length;
  return `${pluralize(hubs, 'hub', 'hubs')}, ${pluralize(actuators, 'componente', 'componentes')}`;
}

export default function ProjectsSheet({ project, onClose }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const [name, setName] = useState(project.robot.name);
  const fileRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const q = normalizeSearch(query);
    return project.library.filter((item) => !q || normalizeSearch(item.name).includes(q));
  }, [project.library, query]);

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
          <p className="subtle small">Criado em {formatDateTime(project.robot.createdAt)}.</p>
          <div className="button-row">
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
                      {item.name} {current && <span className="pill pill--accent">aberto</span>}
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
            A biblioteca fica no armazenamento deste navegador ou do app desktop. Para levar a outro computador, exporte o JSON.
            A sincronização com a nuvem ainda não está disponível.
          </p>
        </section>
      </div>
    </Dialog>
  );
}
