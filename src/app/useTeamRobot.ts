/**
 * Liga o robô aberto ao servidor quando ele é da equipe: envia as edições,
 * recebe as dos colegas em tempo real e mostra quem está no robô.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { authConfigured, supabaseEndpoint, type Role } from '../auth/authApi';
import { readString, writeString } from '../lib/storage';
import { createRobotChannel, type ChannelState, type PresenceMember, type RobotChannel } from '../sync/realtime';
import { createRobotSync, shadowKey, storeShadow, type RobotSync, type ServerChanges, type SyncStatus } from '../sync/robotSync';
import { createTeamRobot, teamRobotTransport } from '../sync/teamRobotsApi';
import type { Project } from './useProject';

const deviceStorage = {
  get: (key: string) => readString(key, '') || null,
  set: (key: string, value: string) => void writeString(key, value),
};

export type TeamRobotState = {
  /** null: robô só deste dispositivo. */
  status: SyncStatus | null;
  channel: ChannelState | null;
  /** Colegas com o robô aberto agora (sem você). */
  members: PresenceMember[];
  /** Envia o robô aberto para a equipe; a partir daí todos editam juntos. */
  shareToTeam(): Promise<void>;
  /** Tenta de novo agora (após erro ou sem conexão). */
  retry(): void;
  canShare: boolean;
};

type Options = {
  userId: string;
  displayName: string;
  role: Role;
  teamId: string | null;
  accessToken: string | null;
};

export function useTeamRobot(project: Project, { userId, displayName, role, teamId, accessToken }: Options): TeamRobotState {
  // Estados marcados com o robô a que pertencem: ao trocar de robô, o anterior não aparece.
  const [status, setStatus] = useState<{ robotId: string; value: SyncStatus } | null>(null);
  const [channelState, setChannelState] = useState<{ robotId: string; value: ChannelState } | null>(null);
  const [members, setMembers] = useState<{ robotId: string; value: PresenceMember[] } | null>(null);
  const projectRef = useRef(project);
  useEffect(() => {
    projectRef.current = project;
  });
  const tokenRef = useRef(accessToken);
  const syncRef = useRef<RobotSync | null>(null);
  const channelRef = useRef<RobotChannel | null>(null);

  const robotId = project.robot.id;
  const linked = Boolean(authConfigured && teamId && accessToken && project.robot.teamId === teamId);

  useEffect(() => {
    tokenRef.current = accessToken;
    if (accessToken) channelRef.current?.setAccessToken(accessToken);
  }, [accessToken]);

  useEffect(() => {
    if (!linked) return;
    const sync = createRobotSync({
      robotId,
      storageKey: shadowKey(userId, robotId),
      transport: teamRobotTransport(() => tokenRef.current),
      storage: deviceStorage,
      onRemote: (entities) => projectRef.current.applyRemote(entities),
      onStatus: (value) => setStatus({ robotId, value }),
    });
    syncRef.current = sync;
    void sync.start(projectRef.current.currentEntities());

    let joinedBefore = false;
    const channel = createRobotChannel({
      url: supabaseEndpoint.url,
      apiKey: supabaseEndpoint.apiKey,
      robotId,
      accessToken: tokenRef.current ?? '',
      presence: { key: userId, name: displayName, role },
      onChanges: (payload) => void sync.receive(payload as ServerChanges),
      onPresence: (value) => setMembers({ robotId, value }),
      onState: (state) => {
        setChannelState({ robotId, value: state });
        // Ao reconectar, busca o que pode ter sido transmitido enquanto o canal esteve fora.
        if (state === 'joined') {
          if (joinedBefore) void sync.refresh();
          joinedBefore = true;
        }
      },
    });
    channelRef.current = channel;

    const online = () => {
      channel.reconnect();
      void sync.refresh();
    };
    const save = () => sync.save();
    window.addEventListener('online', online);
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('pagehide', save);
      sync.save();
      sync.stop();
      channel.close();
      syncRef.current = null;
      channelRef.current = null;
    };
  }, [linked, robotId, userId, displayName, role]);

  // Cada alteração local vai para o motor de sincronização (que agrupa e envia).
  const { nodes, edges, actuators, ftcConfigurationName } = project;
  const robotName = project.robot.name;
  useEffect(() => {
    syncRef.current?.setLocal(projectRef.current.currentEntities());
  }, [nodes, edges, actuators, ftcConfigurationName, robotName]);

  const shareToTeam = useCallback(async () => {
    const token = tokenRef.current;
    if (!teamId || !token) throw new Error('Entre online para enviar o robô para a equipe.');
    const current = projectRef.current;
    const entities = current.currentEntities();
    const seq = await createTeamRobot(token, current.robot.id, current.robot.name, entities);
    storeShadow(deviceStorage, shadowKey(userId, current.robot.id), entities, seq);
    current.linkToTeam(teamId);
  }, [teamId, userId]);

  const retry = useCallback(() => {
    channelRef.current?.reconnect();
    void syncRef.current?.refresh();
  }, []);

  const mine = <T,>(entry: { robotId: string; value: T } | null): T | null =>
    linked && entry?.robotId === robotId ? entry.value : null;
  return {
    status: linked ? mine(status) ?? { state: 'loading', pending: 0 } : null,
    channel: mine(channelState),
    members: mine(members) ?? [],
    shareToTeam,
    retry,
    canShare: Boolean(authConfigured && teamId && accessToken && !project.robot.teamId),
  };
}
