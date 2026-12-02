/** Robôs da equipe no servidor (funções do banco; as regras são conferidas lá). */
import { rpc } from '../auth/authApi';
import type { EntityMap, EntityOp } from './entities';
import type { RobotTransport, ServerChanges } from './robotSync';

export type TeamRobot = { id: string; name: string; seq: number; updated_at: string; updated_by_name: string | null };

export function listTeamRobots(token: string): Promise<TeamRobot[]> {
  return rpc<TeamRobot[]>('iron_robots_list', token);
}

/** Envia um robô deste dispositivo para a equipe. Retorna o seq inicial. */
export async function createTeamRobot(token: string, id: string, name: string, entities: EntityMap): Promise<number> {
  const result = await rpc<{ seq: number }>('iron_robot_create', token, { p_id: id, p_name: name, p_entities: entities });
  return result.seq;
}

export function archiveTeamRobot(token: string, id: string): Promise<void> {
  return rpc<void>('iron_robot_archive', token, { p_robot: id });
}

/** Transporte do motor de sincronização; lê o token mais recente a cada chamada. */
export function teamRobotTransport(getToken: () => string | null): RobotTransport {
  const token = () => {
    const value = getToken();
    if (!value) throw Object.assign(new Error('Sem sessão online.'), { network: true });
    return value;
  };
  return {
    pull: async (robotId, since) => {
      const result = await rpc<ServerChanges & { archived?: boolean }>('iron_robot_pull', token(), { p_robot: robotId, p_since: since });
      if (result.archived) throw new Error('Este robô foi arquivado pelo técnico da equipe.');
      return result;
    },
    push: (robotId, ops: EntityOp[]) => rpc<ServerChanges>('iron_robot_push', token(), { p_robot: robotId, p_ops: ops }),
  };
}
