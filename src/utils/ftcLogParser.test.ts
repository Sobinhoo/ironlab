// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { parseFTCLog } from './ftcLogParser';

const LOG = `
11-30 14:02:11.120  1820  1941 I RobotCore: ******************** CMD_ACTIVATE_CONFIGURATION {"name":"Rascunho","isDirty":false}
11-30 14:05:43.511  1820  1941 I RobotCore: ******************** CMD_SAVE_CONFIGURATION {"name":"Robo2026","isDirty":false}
11-30 14:05:43.530  1820  1941 V RobotCore: <?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
11-30 14:05:43.531  1820  1941 V RobotCore: <Robot type="FirstInspires-FTC">
11-30 14:05:43.531  1820  1941 V RobotCore: <LynxUsbDevice name="Control Hub Portal" serialNumber="(embedded)" parentModuleAddress="173">
11-30 14:05:43.532  1820  1941 V RobotCore: <LynxModule name="Expansion Hub 2" port="2">
11-30 14:05:43.532  1820  1941 V RobotCore: <RevRobotics40HDHexMotor name="armMotor" port="0" />
11-30 14:05:43.533  1820  1941 V RobotCore: <ContinuousRotationServo name="intakeServo" port="1" />
11-30 14:05:43.533  1820  1941 V RobotCore: </LynxModule>
11-30 14:05:43.534  1820  1941 V RobotCore: <LynxModule name="Control Hub" port="173">
11-30 14:05:43.534  1820  1941 V RobotCore: <goBILDA5202SeriesMotor name="frontLeft" port="0" />
11-30 14:05:43.535  1820  1941 V RobotCore: <goBILDA5202SeriesMotor name="frontRight" port="1" />
11-30 14:05:43.535  1820  1941 V RobotCore: <Servo name="clawServo" port="0" />
11-30 14:05:43.536  1820  1941 V RobotCore: <LynxEmbeddedIMU name="imu" port="0" bus="0" />
11-30 14:05:43.536  1820  1941 V RobotCore: <RevColorSensorV3 name="color" port="0" bus="1" />
11-30 14:05:43.537  1820  1941 V RobotCore: </LynxModule>
11-30 14:05:43.537  1820  1941 V RobotCore: </LynxUsbDevice>
11-30 14:05:43.538  1820  1941 V RobotCore: </Robot>
`;

describe('parseFTCLog', () => {
  it('lê o nome da configuração salva por último', () => {
    expect(parseFTCLog(LOG).name).toBe('Robo2026');
  });

  it('extrai hubs, motores e servos e ignora sensores', () => {
    const config = parseFTCLog(LOG);
    expect(config.hubs.map((hub) => [hub.name, hub.moduleAddress])).toEqual([
      ['Expansion Hub 2', 2],
      ['Control Hub', 173],
    ]);
    const control = config.hubs[1];
    expect(control.components).toEqual([
      expect.objectContaining({ type: 'motor', name: 'frontLeft', port: 0, model: 'goBILDA5202SeriesMotor' }),
      expect.objectContaining({ type: 'motor', name: 'frontRight', port: 1 }),
      expect.objectContaining({ type: 'servo', name: 'clawServo', port: 0, model: 'Servo' }),
    ]);
    expect(config.hubs[0].components.map((c) => c.type)).toEqual(['motor', 'servo']);
  });

  it('usa a configuração mais recente quando há várias no log', () => {
    const older = LOG.replace('frontLeft', 'antigo');
    const config = parseFTCLog(`${older}\n${LOG}`);
    expect(config.hubs[1].components[0].name).toBe('frontLeft');
  });

  it('explica quando o log não tem configuração', () => {
    expect(() => parseFTCLog('nada aqui')).toThrow(/Nenhuma configuração FTC/);
  });
});
