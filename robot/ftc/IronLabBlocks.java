package org.firstinspires.ftc.teamcode;

import org.firstinspires.ftc.robotcore.external.BlocksOpModeCompanion;
import org.firstinspires.ftc.robotcore.external.ExportToBlocks;

/**
 * Blocos do IRONLab (myBlocks). Depois de salvar e compilar este arquivo no OnBotJava,
 * os blocos aparecem no editor de Blocos em "Java Classes → IronLabBlocks".
 *
 * IRONLab · desenvolvido pela equipe IronHide (FTC 26956).
 */
public class IronLabBlocks extends BlocksOpModeCompanion {

    @ExportToBlocks(
        heading = "IRONLab",
        color = 150,
        comment = "Liga a telemetria do IRONLab. Use no início do OpMode, antes do waitForStart.",
        tooltip = "Abre a porta da telemetria do IRONLab (padrão 8765). Modo laboratório: 4 leituras por segundo.",
        parameterLabels = {"Porta", "Modo laboratório"},
        parameterDefaultValues = {"8765", "true"}
    )
    public static void iniciar(int porta, boolean modoLaboratorio) {
        IronLab.iniciar(hardwareMap, porta, modoLaboratorio);
    }

    @ExportToBlocks(
        heading = "IRONLab",
        color = 150,
        comment = "Envia as leituras ao IRONLab. Coloque dentro do laço 'repetir enquanto opModeIsActive'.",
        tooltip = "Lê motores, servos e bateria no ritmo do modo escolhido."
    )
    public static void atualizar() {
        IronLab.atualizar();
    }

    @ExportToBlocks(
        heading = "IRONLab",
        color = 150,
        comment = "Para a telemetria do IRONLab. Use no fim do OpMode.",
        tooltip = "O IRONLab passa a mostrar 'Aguardando OpMode'."
    )
    public static void parar() {
        IronLab.parar();
    }
}
