# Telemetria

O IRONLab lê a telemetria por HTTP GET na porta configurada (padrão `8765`) do Control Hub (`192.168.43.1`). A comunicação é somente leitura: o app nunca comanda o robô.

## Instalar a ponte no robô

O IRONLab traz a ponte pronta: área **Instalação** do app (tecla `5`), com o passo a passo para **Android Studio**, **OnBotJava** e **Blocos**. O código fica em [`robot/`](../robot/README.md).

## Formato da resposta

Enquanto o OpMode não começou a coletar:

```json
{ "status": "waiting" }
```

Durante a coleta:

```json
{
  "status": "running",
  "timestamp": 1733000000000,
  "batteryVoltage": 12.84,
  "monitor": { "profile": "lab" },
  "motors": [
    {
      "name": "frontLeft",
      "port": 0,
      "ticks": 1520,
      "ticksPerSecond": 2790.5,
      "ticksPerRev": 537.7,
      "rpm": 311.4,
      "power": 0.82
    }
  ],
  "servos": [
    { "name": "clawServo", "port": 0, "type": "standard", "position": 0.42 },
    { "name": "rollerServo", "port": 1, "type": "continuous", "power": -0.6 }
  ]
}
```

- `name` precisa ser igual ao nome FTC do componente no mapa (comparação sem diferenciar maiúsculas). É ele, e não a porta, que associa a leitura ao cartão: dois hubs podem ter um motor na mesma porta.
- `timestamp` precisa mudar a cada nova leitura. Se ele parar, o IRONLab mostra **Telemetria parada** em vez de exibir dados antigos como se fossem atuais.
- `monitor.profile = "lab"` faz o app ler 4 vezes por segundo; outros valores, 1 vez por segundo.
- `power` é opcional, mas sem ele o diagnóstico de travamento não funciona.

## Estados da conexão

| Estado | Significado |
| --- | --- |
| Conectando | Primeira requisição em andamento. |
| Conectado | Leituras novas chegando. |
| Aguardando OpMode | O servidor responde, mas ainda não há coleta. |
| Telemetria parada | O servidor responde sempre o mesmo `timestamp`. |
| Reconectando | Falha de rede ou tempo limite; novas tentativas com espera crescente (1 s a 5 s). |

Ao perder a conexão, os valores somem da tela (nunca ficam congelados) e uma gravação de sessão em andamento é encerrada e salva.

## Latência

O tempo exibido é a duração da própria requisição HTTP, suavizada. Não é intensidade do sinal Wi-Fi (RSSI), que o navegador não consegue medir.

## Simulador

Escolha **Simulador** no painel de conexão para gerar leituras sem hardware:

- usa os motores e servos do mapa que têm nome FTC (ou um robô padrão, se o mapa estiver vazio);
- começa em "Aguardando OpMode" por 1,5 s, como um robô real;
- RPM e ticks coerentes com o modelo do motor (goBILDA 5202, REV HD Hex etc.);
- bateria descarregando com queda sob carga, "trocada" a cada ~7 min;
- um travamento simulado de 6 s a cada 45 s no segundo motor, para treinar a leitura do diagnóstico.

Sessões gravadas com o simulador ficam marcadas como tal.

## Navegador × desktop

Páginas HTTPS não podem fazer requisições HTTP para o robô (conteúdo misto). Use o app desktop (Tauri) ou rode o IRONLab em `http://localhost`.
