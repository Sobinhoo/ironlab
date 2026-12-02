/** Comunicação somente leitura com a ponte HTTP de telemetria do Control Hub. */
export type LiveMotor = {
  name: string;
  port: number;
  ticks: number;
  ticksPerSecond: number;
  ticksPerRev: number;
  rpm: number;
  power?: number;
};

export type LiveServo = {
  name: string;
  port: number;
  type: 'standard' | 'continuous';
  position?: number;
  power?: number;
};

export type HubTelemetry = {
  motors: LiveMotor[];
  servos: LiveServo[];
  voltage: unknown;
  timestamp: number | null;
  profile: 'light' | 'lab' | null;
  status: 'running' | 'waiting';
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Valida e normaliza o JSON da ponte. Exportada para testes. */
export function parseHubPayload(data: unknown): HubTelemetry {
  if (!data || typeof data !== 'object') {
    throw new Error('Resposta JSON inválida do Control Hub.');
  }
  const payload = data as Record<string, unknown>;
  if (payload.status !== 'running' && payload.status !== 'waiting') {
    throw new Error('Estado desconhecido no servidor de telemetria.');
  }
  if (payload.status === 'waiting') {
    return { status: 'waiting', motors: [], servos: [], voltage: null, timestamp: null, profile: null };
  }
  if (!Array.isArray(payload.motors)) {
    throw new Error('Lista de motores ausente ou inválida.');
  }

  const motors: LiveMotor[] = [];
  for (const raw of payload.motors) {
    if (!raw || typeof raw !== 'object') continue;
    const m = raw as Record<string, unknown>;
    if (
      typeof m.name !== 'string' ||
      !['port', 'ticks', 'ticksPerSecond', 'ticksPerRev', 'rpm'].every((key) => isFiniteNumber(m[key]))
    ) {
      continue;
    }
    const motor: LiveMotor = {
      name: m.name,
      port: m.port as number,
      ticks: m.ticks as number,
      ticksPerSecond: m.ticksPerSecond as number,
      ticksPerRev: m.ticksPerRev as number,
      rpm: m.rpm as number,
    };
    if (isFiniteNumber(m.power)) motor.power = m.power;
    motors.push(motor);
  }

  const servos: LiveServo[] = [];
  if (Array.isArray(payload.servos)) {
    for (const raw of payload.servos) {
      if (!raw || typeof raw !== 'object') continue;
      const s = raw as Record<string, unknown>;
      if (typeof s.name !== 'string' || !isFiniteNumber(s.port)) continue;
      if (s.type === 'standard' && isFiniteNumber(s.position)) {
        servos.push({ name: s.name, port: s.port, type: 'standard', position: s.position });
      } else if (s.type === 'continuous' && isFiniteNumber(s.power)) {
        servos.push({ name: s.name, port: s.port, type: 'continuous', power: s.power });
      }
    }
  }

  const timestamp = isFiniteNumber(payload.timestamp) && payload.timestamp > 0 ? payload.timestamp : null;
  const monitor = payload.monitor as { profile?: unknown } | undefined;
  const profile = monitor?.profile === 'light' || monitor?.profile === 'lab' ? monitor.profile : null;

  return { status: 'running', timestamp, profile, motors, servos, voltage: payload.batteryVoltage };
}

/** Uma requisição HTTP. O agendamento (polling) fica em useTelemetry. */
export async function fetchHubTelemetry(
  hubIp: string,
  port: number,
  signal: AbortSignal
): Promise<HubTelemetry> {
  // O app só conversa com o hub na rede local: um endereço da internet aqui seria
  // engano ou tentativa de enviar dados para fora.
  if (!isLocalIPv4(hubIp)) {
    throw new Error('O endereço do hub precisa ser da rede local (ex.: 192.168.43.1)');
  }
  const address = `${hubIp.trim()}:${port}`;
  let response: Response;
  try {
    response = await fetch(`http://${address}/`, { cache: 'no-store', signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    const httpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
    throw new Error(
      httpsPage
        ? 'O navegador bloqueia HTTP a partir de páginas HTTPS. Use o app desktop ou abra o IRONLab por http://localhost'
        : `Sem resposta de ${address}. Confira o Wi-Fi do robô, o IP e a porta`
    );
  }
  if (!response.ok) throw new Error(`O Control Hub respondeu HTTP ${response.status}`);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('O Control Hub respondeu, mas não enviou JSON válido');
  }
  return parseHubPayload(data);
}

/** Endereço IPv4 válido (o Control Hub usa 192.168.43.1 por padrão). */
export function isValidIPv4(value: string): boolean {
  const parts = value.trim().split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/** Rede local (RFC 1918), o próprio computador ou link-local: onde o Control Hub pode estar. */
export function isLocalIPv4(value: string): boolean {
  if (!isValidIPv4(value)) return false;
  const [a, b] = value.trim().split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

export function isValidPort(value: string): boolean {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}
