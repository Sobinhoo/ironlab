import com.qualcomm.robotcore.hardware.CRServo;
import com.qualcomm.robotcore.hardware.DcMotor;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.HardwareMap;
import com.qualcomm.robotcore.hardware.Servo;
import com.qualcomm.robotcore.hardware.VoltageSensor;
import com.qualcomm.robotcore.hardware.configuration.typecontainers.MotorConfigurationType;

import java.io.ByteArrayOutputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

import org.firstinspires.ftc.teamcode.IronLab;

/**
 * Teste da ponte com um robô falso: sobe o servidor de verdade e confere as respostas HTTP.
 * Uso: java PonteTeste <arquivo-de-saida.json>
 */
public class PonteTeste {
    static final int PORTA = 18765;
    static int falhas = 0;

    static Object falso(Class<?> tipo, final Map<String, Object> valores) {
        return Proxy.newProxyInstance(PonteTeste.class.getClassLoader(), new Class<?>[] {tipo}, new InvocationHandler() {
            public Object invoke(Object p, Method m, Object[] a) {
                if (m.getName().equals("hashCode")) return System.identityHashCode(p);
                if (m.getName().equals("equals")) return p == a[0];
                if (m.getName().equals("toString")) return "falso";
                Object r = valores.get(m.getName());
                if (r instanceof RuntimeException) throw (RuntimeException) r;
                if (r == null && m.getReturnType() == double.class) return 0.0;
                if (r == null && m.getReturnType() == int.class) return 0;
                return r;
            }
        });
    }

    static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> m = new HashMap<String, Object>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return m;
    }

    static String[] pedir(String metodo) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:" + PORTA + "/").openConnection(java.net.Proxy.NO_PROXY);
        c.setRequestMethod(metodo);
        c.setRequestProperty("Origin", "http://tauri.localhost");
        c.setConnectTimeout(2000);
        c.setReadTimeout(2000);
        int status = c.getResponseCode();
        String corpo = "";
        if (status == 200) {
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            corpo = out.toString("UTF-8");
        }
        return new String[] {String.valueOf(status), corpo, String.valueOf(c.getHeaderField("Access-Control-Allow-Origin"))};
    }

    static void confere(boolean ok, String descricao) {
        System.out.println((ok ? "ok    " : "FALHA ") + descricao);
        if (!ok) falhas++;
    }

    public static void main(String[] args) throws Exception {
        HardwareMap hw = new HardwareMap(null, null);
        MotorConfigurationType tipo = new MotorConfigurationType();
        tipo.setTicksPerRev(537.7);
        DcMotor bom = (DcMotor) falso(DcMotorEx.class, mapa("getCurrentPosition", 1520, "getVelocity", 2790.5,
            "getMotorType", tipo, "getPortNumber", 0, "getPower", 0.82));
        DcMotor quebrado = (DcMotor) falso(DcMotorEx.class, mapa("getCurrentPosition", new RuntimeException("desconectado")));
        Servo garra = (Servo) falso(Servo.class, mapa("getPosition", 0.42, "getPortNumber", 0));
        CRServo rolo = (CRServo) falso(CRServo.class, mapa("getPower", -0.6, "getPortNumber", 1));
        hw.dcMotor.put("frente \"esq\"", bom);
        hw.dcMotor.put("quebrado", quebrado);
        hw.servo.put("garra", garra);
        hw.crservo.put("rolo", rolo);
        hw.put("frente \"esq\"", bom);
        hw.put("quebrado", quebrado);
        hw.put("garra", garra);
        hw.put("rolo", rolo);
        hw.voltageSensor.put("Control Hub", (VoltageSensor) falso(VoltageSensor.class, mapa("getVoltage", 12.84)));
        hw.voltageSensor.put("Expansion Hub", (VoltageSensor) falso(VoltageSensor.class, mapa("getVoltage", 13.1)));

        IronLab.iniciar(hw, PORTA, true);
        String[] r = pedir("GET");
        confere(r[0].equals("200") && r[1].contains("\"status\":\"waiting\""), "antes do primeiro atualizar(): waiting");
        confere("*".equals(r[2]), "CORS liberado para o app desktop");

        IronLab.atualizar();
        r = pedir("GET");
        String json = r[1];
        confere(json.contains("\"status\":\"running\""), "depois de atualizar(): running");
        confere(json.contains("\"name\":\"frente \\\"esq\\\"\""), "nome com aspas escapado no JSON");
        confere(json.contains("\"rpm\":311.382"), "RPM calculado pelos ticks por volta");
        confere(json.contains("\"batteryVoltage\":12.84"), "bateria = menor tensão entre os hubs");
        confere(!json.contains("quebrado"), "motor com falha de leitura fica de fora");
        confere(json.contains("\"type\":\"continuous\",\"power\":-0.6"), "servo contínuo com potência");
        FileOutputStream saida = new FileOutputStream(args[0]);
        saida.write(json.getBytes("UTF-8"));
        saida.close();

        confere(pedir("OPTIONS")[0].equals("204"), "OPTIONS (pré-verificação do navegador) responde 204");
        confere(pedir("POST")[0].equals("405"), "POST recusado: a ponte é somente leitura");

        IronLab.iniciar(hw, PORTA, false);
        IronLab.atualizar();
        r = pedir("GET");
        confere(r[1].contains("\"profile\":\"light\""), "reiniciar na mesma porta funciona (modo leve)");

        Thread.sleep(3300);
        confere(pedir("GET")[1].contains("\"status\":\"waiting\""), "sem atualizar() por 3 s: volta a waiting");

        IronLab.desligar();
        Thread.sleep(300); // o sistema pode levar um instante para liberar a porta
        boolean recusou = false;
        try {
            pedir("GET");
        } catch (java.io.IOException e) {
            recusou = true;
        }
        confere(recusou, "desligar() fecha a porta");

        if (falhas > 0) {
            System.out.println(falhas + " verificação(ões) falharam.");
            System.exit(1);
        }
        System.out.println("Ponte OK.");
    }
}
