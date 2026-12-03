# Ponte do robô (FTC)

Código que roda no **Control Hub** e envia ao IRONLab a leitura de motores, servos e bateria. É somente leitura: nada que chega pela rede comanda o robô.

| Arquivo | Para quê |
|---|---|
| `ftc/IronLab.java` | A ponte. Sempre necessário. |
| `ftc/IronLabExemplo.java` | TeleOp **IRONLab - Exemplo**, para testar. |
| `ftc/IronLabBlocks.java` | Blocos `iniciar`, `atualizar` e `parar` para o editor de Blocos (myBlocks). |

O passo a passo para Android Studio, OnBotJava e Blocos está no próprio app, na área **Instalação** (tecla `5`), com botões para copiar e baixar cada arquivo.

## Uso em Java

```java
IronLab.iniciar(hardwareMap);   // no init
IronLab.atualizar();            // dentro do loop
IronLab.parar();                // no fim
```

`IronLab.iniciar(hardwareMap, 8765, false)` liga o modo leve (1 leitura por segundo em vez de 4).

Use a ponte em treinos e testes. Em partidas oficiais, tire a chamada de `iniciar`.

## Como foi feita

- Java puro, sem bibliotecas e sem lambdas: compila igual no Android Studio e no OnBotJava.
- As leituras de hardware acontecem só na thread do OpMode, dentro de `atualizar()`. A thread do servidor só entrega o último JSON pronto.
- Qualquer falha de leitura é ignorada: a ponte nunca derruba o OpMode.
- Sem `atualizar()` por 3 segundos, a resposta volta a `waiting` (o app mostra "Aguardando OpMode").
- O servidor fica guardado em `System.getProperties()`, porque o OnBotJava recarrega as classes a cada Build. Assim a porta é reaproveitada sem erro de "porta em uso".

## Teste

```bash
scripts/check-robot-bridge.sh
```

Baixa o FTC SDK oficial (12.0.0) do Maven Central, compila os três arquivos contra ele e sobe a ponte com um robô falso. Confere as respostas HTTP e passa o JSON pelo mesmo parser do app. Roda no CI a cada PR.
