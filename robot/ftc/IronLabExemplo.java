package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;

/**
 * OpMode de exemplo: só liga a telemetria do IRONLab.
 * Para usar no seu próprio OpMode, copie as três linhas marcadas com "IRONLab".
 */
@TeleOp(name = "IRONLab - Exemplo", group = "IRONLab")
public class IronLabExemplo extends LinearOpMode {

    @Override
    public void runOpMode() {
        IronLab.iniciar(hardwareMap); // IRONLab: liga a ponte (porta 8765)

        telemetry.addLine("IRONLab pronto. Conecte o computador ao Wi-Fi do robô.");
        telemetry.addLine("No IRONLab: IP 192.168.43.1, porta 8765.");
        telemetry.update();

        waitForStart();

        while (opModeIsActive()) {
            // ... seu código de controle continua aqui ...

            IronLab.atualizar(); // IRONLab: envia as leituras
            idle();
        }

        IronLab.parar(); // IRONLab: encerra o envio
    }
}
