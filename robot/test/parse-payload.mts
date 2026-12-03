// Confere se o JSON real da ponte passa pelo mesmo parser que o app usa.
import { readFileSync } from 'node:fs';
import { parseHubPayload } from '../../src/services/hubTelemetry.ts';

const parsed = parseHubPayload(JSON.parse(readFileSync(process.argv[2], 'utf8')));
const motor = parsed.motors[0];
if (parsed.status !== 'running' || parsed.profile !== 'lab' || parsed.motors.length !== 1 || parsed.servos.length !== 2) {
  console.error('Parser do app não aceitou a resposta da ponte:', JSON.stringify(parsed));
  process.exit(1);
}
if (motor.name !== 'frente "esq"' || motor.power !== 0.82 || parsed.voltage !== 12.84) {
  console.error('Valores divergentes:', JSON.stringify(parsed));
  process.exit(1);
}
console.log('ok    parser do app aceita a resposta da ponte');
