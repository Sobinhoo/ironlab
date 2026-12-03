package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.hardware.CRServo;
import com.qualcomm.robotcore.hardware.DcMotor;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.HardwareDevice;
import com.qualcomm.robotcore.hardware.HardwareMap;
import com.qualcomm.robotcore.hardware.Servo;
import com.qualcomm.robotcore.hardware.VoltageSensor;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

/**
 * Ponte de telemetria do IRONLab (somente leitura).
 *
 * Abre um pequeno servidor HTTP no Control Hub (porta 8765 por padrão) e entrega
 * a leitura dos motores, servos e bateria no formato que o IRONLab entende.
 * O IRONLab só LÊ: nada que chega pela rede comanda o robô.
 *
 * Uso num OpMode:
 *   IronLab.iniciar(hardwareMap);   // no init
 *   IronLab.atualizar();            // dentro do loop
 *   IronLab.parar();                // no fim
 *
 * Use em treinos e testes de bancada. Em partidas oficiais, não chame iniciar().
 *
 * IRONLab · desenvolvido pela equipe IronHide (FTC 26956).
 */
public final class IronLab {

    public static final String VERSAO = "1.0.1";
    public static final int PORTA_PADRAO = 8765;

    /** Guarda o servidor fora da classe: o OnBotJava recarrega as classes a cada build. */
    private static final String CHAVE_SERVIDOR = "ironlab.servidor";
    /** Sem atualizar() por este tempo, a ponte volta a responder "waiting". */
    private static final long LIMITE_SEM_LEITURA_MS = 3000;

    private static HardwareMap hardwareMap;
    private static boolean modoLab = true;
    private static long ultimaLeitura = 0;
    private static volatile String snapshot = null;
    private static volatile long snapshotEm = 0;
    private static final IdentityHashMap<DcMotor, long[]> ticksAnteriores = new IdentityHashMap<DcMotor, long[]>();

    private IronLab() {
    }

    /** Liga a ponte na porta 8765, em modo laboratório (4 leituras por segundo). */
    public static void iniciar(HardwareMap hw) {
        iniciar(hw, PORTA_PADRAO, true);
    }

    /**
     * Liga a ponte.
     *
     * @param porta   porta configurada no IRONLab (padrão 8765)
     * @param lab     true: 4 leituras por segundo (bancada); false: modo leve, 1 por segundo
     */
    public static void iniciar(HardwareMap hw, int porta, boolean lab) {
        hardwareMap = hw;
        modoLab = lab;
        ultimaLeitura = 0;
        snapshot = null;
        snapshotEm = 0;
        ticksAnteriores.clear();
        abrirServidor(porta);
    }

    /**
     * Lê os sensores e prepara a próxima resposta. Chame a cada volta do loop:
     * a leitura de verdade só acontece no ritmo do modo escolhido.
     */
    public static void atualizar() {
        if (hardwareMap == null) return;
        long agora = System.currentTimeMillis();
        long intervalo = modoLab ? 200 : 1000;
        if (agora - ultimaLeitura < intervalo) return;
        ultimaLeitura = agora;
        try {
            snapshot = montarJson(agora);
            snapshotEm = agora;
        } catch (Exception erro) {
            // Uma falha de leitura nunca pode derrubar o OpMode.
        }
    }

    /** Para de enviar leituras (a ponte responde "waiting"), mas mantém a porta aberta. */
    public static void parar() {
        hardwareMap = null;
        snapshot = null;
        snapshotEm = 0;
        ticksAnteriores.clear();
    }

    /** Para e fecha a porta. Não é obrigatório: a próxima chamada de iniciar() reaproveita a porta. */
    public static void desligar() {
        parar();
        fecharServidorAnterior();
    }

    // ---------------------------------------------------------------- leitura

    private static String montarJson(long agora) {
        StringBuilder json = new StringBuilder(1024);
        json.append("{\"status\":\"running\",\"timestamp\":").append(agora);
        json.append(",\"batteryVoltage\":").append(numero(bateria()));
        json.append(",\"monitor\":{\"profile\":\"").append(modoLab ? "lab" : "light").append("\"}");
        json.append(",\"bridge\":{\"name\":\"IRONLab\",\"version\":\"").append(VERSAO).append("\"}");

        json.append(",\"motors\":[");
        boolean primeiro = true;
        IdentityHashMap<HardwareDevice, Boolean> vistos = new IdentityHashMap<HardwareDevice, Boolean>();
        for (DcMotor motor : hardwareMap.getAll(DcMotor.class)) {
            if (vistos.put(motor, Boolean.TRUE) != null) continue;
            String nome = nomeDe(motor);
            if (nome == null) continue;
            try {
                long ticks = motor.getCurrentPosition();
                double tps = velocidade(motor, ticks, agora);
                double tpr = 0;
                try {
                    tpr = motor.getMotorType().getTicksPerRev();
                } catch (Exception semTipo) {
                    tpr = 0;
                }
                double rpm = tpr > 0 ? tps / tpr * 60.0 : 0;
                if (!primeiro) json.append(',');
                primeiro = false;
                json.append("{\"name\":").append(texto(nome));
                json.append(",\"port\":").append(motor.getPortNumber());
                json.append(",\"ticks\":").append(ticks);
                json.append(",\"ticksPerSecond\":").append(numero(tps));
                json.append(",\"ticksPerRev\":").append(numero(tpr));
                json.append(",\"rpm\":").append(numero(rpm));
                json.append(",\"power\":").append(numero(motor.getPower()));
                json.append('}');
            } catch (Exception erro) {
                // Motor desconectado no meio da leitura: pula só ele.
            }
        }
        json.append(']');

        json.append(",\"servos\":[");
        primeiro = true;
        for (Servo servo : hardwareMap.getAll(Servo.class)) {
            if (vistos.put(servo, Boolean.TRUE) != null) continue;
            String nome = nomeDe(servo);
            if (nome == null) continue;
            try {
                double posicao = servo.getPosition();
                if (!primeiro) json.append(',');
                primeiro = false;
                json.append("{\"name\":").append(texto(nome));
                json.append(",\"port\":").append(servo.getPortNumber());
                json.append(",\"type\":\"standard\",\"position\":").append(numero(posicao)).append('}');
            } catch (Exception erro) {
                // Servo sem posição definida ainda: pula.
            }
        }
        for (CRServo servo : hardwareMap.getAll(CRServo.class)) {
            if (vistos.put(servo, Boolean.TRUE) != null) continue;
            String nome = nomeDe(servo);
            if (nome == null) continue;
            try {
                double potencia = servo.getPower();
                if (!primeiro) json.append(',');
                primeiro = false;
                json.append("{\"name\":").append(texto(nome));
                json.append(",\"port\":").append(servo.getPortNumber());
                json.append(",\"type\":\"continuous\",\"power\":").append(numero(potencia)).append('}');
            } catch (Exception erro) {
                // Pula só este servo.
            }
        }
        json.append("]}");
        return json.toString();
    }

    private static double velocidade(DcMotor motor, long ticks, long agora) {
        long[] anterior = ticksAnteriores.get(motor);
        ticksAnteriores.put(motor, new long[] {ticks, agora});
        if (motor instanceof DcMotorEx) {
            try {
                return ((DcMotorEx) motor).getVelocity();
            } catch (Exception erro) {
                // Cai para a conta pela diferença de ticks.
            }
        }
        if (anterior == null || agora <= anterior[1]) return 0;
        return (ticks - anterior[0]) * 1000.0 / (agora - anterior[1]);
    }

    private static double bateria() {
        double menor = Double.POSITIVE_INFINITY;
        for (VoltageSensor sensor : hardwareMap.voltageSensor) {
            try {
                double volts = sensor.getVoltage();
                if (volts > 0 && volts < menor) menor = volts;
            } catch (Exception erro) {
                // Hub sem resposta: ignora.
            }
        }
        return menor == Double.POSITIVE_INFINITY ? 0 : menor;
    }

    private static String nomeDe(HardwareDevice dispositivo) {
        Set<String> nomes = hardwareMap.getNamesOf(dispositivo);
        if (nomes == null || nomes.isEmpty()) return null;
        Iterator<String> it = nomes.iterator();
        return it.next();
    }

    private static String numero(double valor) {
        if (Double.isNaN(valor) || Double.isInfinite(valor)) return "0";
        return String.valueOf(Math.round(valor * 1000.0) / 1000.0);
    }

    private static String texto(String valor) {
        StringBuilder sb = new StringBuilder(valor.length() + 2);
        sb.append('"');
        for (int i = 0; i < valor.length(); i++) {
            char c = valor.charAt(i);
            if (c == '"' || c == '\\') {
                sb.append('\\').append(c);
            } else if (c < 0x20) {
                sb.append(String.format("\\u%04x", (int) c));
            } else {
                sb.append(c);
            }
        }
        return sb.append('"').toString();
    }

    // ---------------------------------------------------------------- servidor

    private static String respostaAtual() {
        String atual = snapshot;
        if (atual == null || System.currentTimeMillis() - snapshotEm > LIMITE_SEM_LEITURA_MS) {
            return "{\"status\":\"waiting\",\"bridge\":{\"name\":\"IRONLab\",\"version\":\"" + VERSAO + "\"}}";
        }
        return atual;
    }

    private static synchronized void abrirServidor(int porta) {
        Object guardado = System.getProperties().get(CHAVE_SERVIDOR);
        if (guardado instanceof ServerSocket) {
            ServerSocket antigo = (ServerSocket) guardado;
            if (!antigo.isClosed() && antigo.getLocalPort() == porta && guardado == servidorDestaClasse) {
                return; // Já está ouvindo nesta porta.
            }
        }
        fecharServidorAnterior();
        try {
            ServerSocket servidor = new ServerSocket();
            servidor.setReuseAddress(true);
            servidor.bind(new InetSocketAddress(porta));
            servidorDestaClasse = servidor;
            System.getProperties().put(CHAVE_SERVIDOR, servidor);
            Thread thread = new Thread(new Atendente(servidor), "IRONLab-ponte");
            thread.setDaemon(true);
            thread.start();
        } catch (IOException erro) {
            // Porta ocupada ou rede indisponível: o OpMode segue normalmente.
        }
    }

    private static ServerSocket servidorDestaClasse = null;

    private static synchronized void fecharServidorAnterior() {
        Object guardado = System.getProperties().remove(CHAVE_SERVIDOR);
        if (guardado instanceof ServerSocket) {
            try {
                ((ServerSocket) guardado).close();
            } catch (IOException erro) {
                // Já estava fechado.
            }
        }
        servidorDestaClasse = null;
    }

    /** Atende uma conexão por vez: cada resposta é pequena e a conexão fecha logo. */
    private static final class Atendente implements Runnable {
        private final ServerSocket servidor;

        Atendente(ServerSocket servidor) {
            this.servidor = servidor;
        }

        @Override
        public void run() {
            while (!servidor.isClosed()) {
                Socket cliente = null;
                try {
                    cliente = servidor.accept();
                    if (servidor.isClosed()) break; // desligar() chegou junto com este pedido
                    cliente.setSoTimeout(2000);
                    atender(cliente);
                } catch (IOException erro) {
                    // accept() falha quando o servidor é fechado: o while encerra.
                } catch (RuntimeException erro) {
                    // Nunca deixa a thread morrer por um pedido estranho.
                } finally {
                    if (cliente != null) {
                        try {
                            cliente.close();
                        } catch (IOException erro) {
                            // Ignora.
                        }
                    }
                }
            }
        }

        private void atender(Socket cliente) throws IOException {
            String metodo = lerMetodo(cliente.getInputStream());
            OutputStream saida = cliente.getOutputStream();
            if ("OPTIONS".equals(metodo)) {
                escrever(saida, "204 No Content", null);
            } else if ("GET".equals(metodo) || "HEAD".equals(metodo)) {
                String corpo = respostaAtual();
                escrever(saida, "200 OK", "GET".equals(metodo) ? corpo : null);
            } else {
                escrever(saida, "405 Method Not Allowed", null);
            }
        }

        /** Lê a primeira linha e descarta os cabeçalhos (no máximo 8 KB). */
        private static String lerMetodo(InputStream entrada) throws IOException {
            StringBuilder primeiraLinha = new StringBuilder();
            boolean naPrimeira = true;
            int lidos = 0;
            int anterior3 = -1, anterior2 = -1, anterior1 = -1;
            int c;
            while ((c = entrada.read()) != -1 && lidos < 8192) {
                lidos++;
                if (naPrimeira) {
                    if (c == '\n') naPrimeira = false;
                    else if (c != '\r') primeiraLinha.append((char) c);
                }
                if (anterior3 == '\r' && anterior2 == '\n' && anterior1 == '\r' && c == '\n') break;
                if (anterior1 == '\n' && c == '\n') break;
                anterior3 = anterior2;
                anterior2 = anterior1;
                anterior1 = c;
            }
            String linha = primeiraLinha.toString();
            int espaco = linha.indexOf(' ');
            return espaco > 0 ? linha.substring(0, espaco) : linha;
        }

        private static void escrever(OutputStream saida, String status, String corpo) throws IOException {
            byte[] bytes = corpo == null ? new byte[0] : corpo.getBytes("UTF-8");
            StringBuilder cabecalho = new StringBuilder(256);
            cabecalho.append("HTTP/1.1 ").append(status).append("\r\n");
            cabecalho.append("Content-Type: application/json; charset=utf-8\r\n");
            cabecalho.append("Cache-Control: no-store\r\n");
            cabecalho.append("Access-Control-Allow-Origin: *\r\n");
            cabecalho.append("Access-Control-Allow-Methods: GET, OPTIONS\r\n");
            cabecalho.append("Access-Control-Allow-Headers: *\r\n");
            cabecalho.append("Access-Control-Allow-Private-Network: true\r\n");
            cabecalho.append("Content-Length: ").append(bytes.length).append("\r\n");
            cabecalho.append("Connection: close\r\n\r\n");
            saida.write(cabecalho.toString().getBytes("UTF-8"));
            saida.write(bytes);
            saida.flush();
        }
    }
}
