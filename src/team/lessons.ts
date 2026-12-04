/**
 * Trilha de aprendizagem: lições curtas sobre o robô FTC, cada uma com um quiz.
 * O conteúdo fica no app (funciona sem internet); o servidor guarda só as notas.
 * Trechos entre crases viram código na tela.
 *
 * Os identificadores são permanentes: o progresso salvo aponta para eles.
 */
import { PASSING_SCORE, type LessonProgress } from './teamWorkApi';

export type LessonBlock =
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'tip'; text: string }
  | { kind: 'warn'; text: string };

export type LessonSection = { title: string; blocks: LessonBlock[] };

export type QuizQuestion = {
  prompt: string;
  options: string[];
  /** Índice da alternativa correta. */
  answer: number;
  explanation: string;
};

export type Lesson = {
  id: string;
  title: string;
  summary: string;
  level: 'Básico' | 'Intermediário';
  /** Tempo estimado de leitura e quiz. */
  minutes: number;
  sections: LessonSection[];
  quiz: QuizQuestion[];
};

export const LESSONS: Lesson[] = [
  {
    id: 'hubs',
    title: 'Control Hub e Expansion Hub',
    summary: 'O cérebro do robô: o que cada hub faz e como as portas são numeradas.',
    level: 'Básico',
    minutes: 6,
    sections: [
      {
        title: 'O que cada hub faz',
        blocks: [
          {
            kind: 'p',
            text: 'O Control Hub é o computador do robô. Ele roda o app Robot Controller, executa os OpModes e conversa por Wi-Fi com o Driver Station, que fica com os pilotos. Ele também tem portas para motores, servos e sensores.',
          },
          {
            kind: 'p',
            text: 'O Expansion Hub tem as mesmas portas, mas não tem computador próprio. Ele serve para aumentar a quantidade de portas do robô e recebe as ordens do Control Hub por um cabo de comunicação.',
          },
        ],
      },
      {
        title: 'As portas de cada hub',
        blocks: [
          {
            kind: 'list',
            items: [
              '4 portas de motor DC, numeradas de 0 a 3. No IRONLab elas aparecem como M0 a M3.',
              '6 portas de servo, numeradas de 0 a 5 (S0 a S5 no IRONLab).',
              'Ao lado de cada porta de motor fica a entrada do encoder daquele motor.',
              'Portas para sensores: digitais, analógicas e I2C.',
            ],
          },
          {
            kind: 'tip',
            text: 'No mapa do IRONLab cada hub aparece com as portas numeradas. Combine com a equipe onde cada cabo vai antes de montar.',
          },
        ],
      },
      {
        title: 'Dois hubs no mesmo robô',
        blocks: [
          {
            kind: 'p',
            text: 'Quando o robô usa um Expansion Hub, ele recebe energia por um cabo e conversa com o Control Hub por outro (o cabo de dados RS-485). Cada hub tem um endereço próprio, definido no app. Dois hubs com o mesmo endereço entram em conflito: o app não sabe com qual está falando.',
          },
        ],
      },
      {
        title: 'Nomes na configuração',
        blocks: [
          {
            kind: 'p',
            text: 'Cada porta usada recebe um nome na configuração do robô, por exemplo `motorEsquerdo`. É por esse nome que o código encontra o dispositivo, com `hardwareMap.get(...)`. Se o nome no código for diferente do nome na configuração, nem que seja numa letra maiúscula, o OpMode para com erro.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Quantas portas de motor DC tem cada hub, e como elas são numeradas?',
        options: ['4 portas, de 1 a 4', '4 portas, de 0 a 3', '6 portas, de 0 a 5', '8 portas, de 0 a 7'],
        answer: 1,
        explanation: 'São 4 portas de motor (0 a 3) e 6 de servo (0 a 5). No IRONLab: M0–M3 e S0–S5.',
      },
      {
        prompt: 'Qual hub roda os OpModes e conversa com o Driver Station?',
        options: ['O Expansion Hub', 'Os dois, revezando', 'O Control Hub', 'Nenhum: quem roda os OpModes é o Driver Station'],
        answer: 2,
        explanation: 'O Control Hub é o computador do robô. O Expansion Hub só aumenta a quantidade de portas.',
      },
      {
        prompt: 'O que acontece se dois hubs do mesmo robô tiverem o mesmo endereço?',
        options: [
          'Nada, o endereço é só um apelido',
          'Os motores passam a girar ao contrário',
          'O robô fica mais rápido',
          'Conflito: o app não sabe com qual hub está falando',
        ],
        answer: 3,
        explanation: 'Cada hub precisa de um endereço diferente. A aba Portas do IRONLab avisa quando há endereço repetido.',
      },
      {
        prompt: 'O código procura `motorEsquerdo`, mas na configuração o nome é `MotorEsquerdo`. O que acontece?',
        options: [
          'O OpMode dá erro ao procurar o dispositivo',
          'Funciona normalmente',
          'O app corrige o nome sozinho',
          'O motor gira só com metade da força',
        ],
        answer: 0,
        explanation: 'Os nomes diferenciam maiúsculas de minúsculas. Copie o nome exatamente como está na configuração.',
      },
    ],
  },
  {
    id: 'energia',
    title: 'Bateria e energia',
    summary: 'De onde vem a energia do robô, o que os números da bateria dizem e como evitar quedas.',
    level: 'Básico',
    minutes: 6,
    sections: [
      {
        title: 'O caminho da energia',
        blocks: [
          {
            kind: 'p',
            text: 'O robô FTC funciona com uma bateria de 12 V. A energia passa por um fusível de 20 A e pelo interruptor principal antes de chegar aos hubs. O fusível protege a bateria e os cabos: se a corrente passar do limite, ele abre o circuito.',
          },
          {
            kind: 'p',
            text: 'As regras de energia ficam no manual da competição. Confira sempre a versão da temporada antes de montar ou mudar a parte elétrica.',
          },
        ],
      },
      {
        title: 'O que a tensão mostra',
        blocks: [
          {
            kind: 'list',
            items: [
              'Logo depois da carga, uma bateria de 12 V costuma marcar mais de 13 V.',
              'Com o uso, a tensão cai aos poucos. Quando os motores fazem muita força, ela cai de repente e depois volta.',
              'No IRONLab, o aviso de bateria baixa aparece em 12,5 V e o alerta crítico em 11,5 V. Dá para mudar esses valores nas Preferências.',
            ],
          },
          {
            kind: 'warn',
            text: 'Com a bateria muito baixa, uma queda forte de tensão pode reiniciar o hub no meio da partida. Troque a bateria antes de chegar ao nível crítico.',
          },
        ],
      },
      {
        title: 'Cuidados com as baterias',
        blocks: [
          {
            kind: 'list',
            items: [
              'Numere as baterias e anote quando cada uma foi carregada.',
              'Não deixe bateria carregando sem ninguém por perto.',
              'Desligue o interruptor principal antes de mexer em cabos.',
              'Confira se os conectores de energia estão firmes: mau contato causa quedas que parecem defeito de programação.',
            ],
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Qual é a tensão nominal da bateria do robô FTC?',
        options: ['6 V', '9 V', '12 V', '24 V'],
        answer: 2,
        explanation: 'A bateria do robô é de 12 V. Carregada, costuma marcar mais de 13 V.',
      },
      {
        prompt: 'Para que serve o fusível de 20 A?',
        options: [
          'Para aumentar a força dos motores',
          'Para cortar a energia se a corrente passar do limite, protegendo bateria e cabos',
          'Para carregar a bateria mais rápido',
          'Para ligar o Wi-Fi do hub',
        ],
        answer: 1,
        explanation: 'O fusível abre o circuito quando a corrente passa do limite, evitando que cabos e bateria se danifiquem.',
      },
      {
        prompt: 'Os motores fazem muita força e a tensão cai de 12,8 V para 11 V por um instante. O que isso indica?',
        options: [
          'O fusível queimou',
          'A bateria está carregando',
          'Defeito no código',
          'Queda normal sob carga; com bateria fraca, pode reiniciar o hub',
        ],
        answer: 3,
        explanation: 'Toda bateria cai sob carga forte. O perigo é quando ela já está fraca: a queda pode desligar o hub.',
      },
      {
        prompt: 'Antes de desconectar um cabo do hub, o que você deve fazer?',
        options: [
          'Desligar o interruptor principal',
          'Nada, pode puxar com o robô ligado',
          'Aumentar a potência dos motores',
          'Reiniciar o Driver Station',
        ],
        answer: 0,
        explanation: 'Mexer na fiação com o robô ligado pode causar curto e danificar os hubs.',
      },
    ],
  },
  {
    id: 'configuracao',
    title: 'Configuração do robô',
    summary: 'Como o app sabe o que está ligado em cada porta, e como dar bons nomes.',
    level: 'Básico',
    minutes: 6,
    sections: [
      {
        title: 'O que é a configuração',
        blocks: [
          {
            kind: 'p',
            text: 'A configuração diz ao app Robot Controller o que está ligado em cada porta: o tipo do dispositivo e o nome dele. Ela é criada no Driver Station e fica salva no Control Hub como um arquivo XML.',
          },
        ],
      },
      {
        title: 'Passo a passo',
        blocks: [
          {
            kind: 'list',
            items: [
              'No Driver Station, abra o menu (⋮) e toque em Configure Robot.',
              'Crie uma configuração nova; o app procura os hubs ligados ao robô.',
              'Em cada hub, escolha o tipo de cada porta usada (motor, servo, sensor) e dê um nome.',
              'Salve com um nome fácil, como `Competicao`, e ative essa configuração.',
              'Se o app pedir, reinicie o robô.',
            ],
          },
        ],
      },
      {
        title: 'Bons nomes',
        blocks: [
          {
            kind: 'list',
            items: [
              'Curtos, sem acento, sem espaço e sem símbolos: `motorFrenteEsquerdo`, `garra`, `bracoServo`.',
              'Cada dispositivo com um nome único: é pelo nome que o código encontra cada um.',
              'O mesmo padrão em toda a equipe. O código de todo mundo depende disso.',
            ],
          },
          {
            kind: 'tip',
            text: 'No mapa do IRONLab, use Importar configuração para trazer a configuração FTC do robô: o mapa fica igual ao robô. A aba Portas aponta nomes e endereços de hub repetidos antes que virem erro.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Onde se cria a configuração do robô?',
        options: ['No carregador da bateria', 'No Driver Station, em Configure Robot', 'Num botão do Expansion Hub', 'Só no Android Studio'],
        answer: 1,
        explanation: 'A configuração é criada no Driver Station e salva no Control Hub.',
      },
      {
        prompt: 'Qual destes nomes de dispositivo é o mais seguro?',
        options: ['motor esquerdo', 'Motor-Esquerdo!', 'motôr', 'motorEsquerdo'],
        answer: 3,
        explanation: 'Sem espaço, sem acento e sem símbolos: menos chance de erro de digitação no código.',
      },
      {
        prompt: 'Por que cada dispositivo precisa de um nome único na configuração?',
        options: [
          'Porque o código encontra o dispositivo pelo nome',
          'Para economizar bateria',
          'Porque o hub só aceita seis nomes',
          'Não precisa: nomes repetidos são normais',
        ],
        answer: 0,
        explanation: 'O `hardwareMap` busca cada dispositivo pelo nome. Nomes repetidos geram erro ou confusão.',
      },
      {
        prompt: 'Você criou e salvou a configuração. O que falta para ela valer?',
        options: ['Imprimir', 'Mandar por e-mail para o técnico', 'Ativá-la (e reiniciar o robô se o app pedir)', 'Nada'],
        answer: 2,
        explanation: 'Só a configuração ativa é usada pelos OpModes.',
      },
    ],
  },
  {
    id: 'motores',
    title: 'Motores DC e encoders',
    summary: 'Potência, sentido, encoder, freio e o perigo do motor travado.',
    level: 'Intermediário',
    minutes: 8,
    sections: [
      {
        title: 'Potência de -1 a 1',
        blocks: [
          {
            kind: 'p',
            text: 'No código, a potência de um motor vai de -1 (máxima para trás) a 1 (máxima para frente). Com 0 o motor para. `motor.setPower(0.5)` gira com metade da potência.',
          },
          {
            kind: 'p',
            text: 'Motores montados espelhados, como os dois lados de um chassi, precisam girar em sentidos opostos para o robô andar reto. Inverta um deles com `setDirection(DcMotor.Direction.REVERSE)`.',
          },
        ],
      },
      {
        title: 'Encoder: contando o giro',
        blocks: [
          {
            kind: 'p',
            text: 'O encoder conta pulsos (ticks) enquanto o eixo gira. Com ele, o código sabe quanto o motor girou e com que velocidade. Cada modelo de motor tem um número diferente de ticks por volta; consulte o fabricante.',
          },
          {
            kind: 'list',
            items: [
              '`RUN_WITHOUT_ENCODER`: a potência vai direto para o motor.',
              '`RUN_USING_ENCODER`: o hub usa o encoder para manter a velocidade.',
              '`RUN_TO_POSITION`: o motor vai até a posição alvo (`setTargetPosition`) e segura ali.',
              '`STOP_AND_RESET_ENCODER`: zera a contagem.',
            ],
          },
        ],
      },
      {
        title: 'Freio ou roda livre',
        blocks: [
          {
            kind: 'p',
            text: 'Com potência 0, o motor pode frear (`BRAKE`) ou girar solto (`FLOAT`). Escolha com `setZeroPowerBehavior`. `BRAKE` ajuda um braço a não despencar; `FLOAT` deixa o robô deslizar até parar.',
          },
          {
            kind: 'p',
            text: 'Redução (caixa de engrenagens): quanto mais redução, mais força e menos velocidade no eixo.',
          },
        ],
      },
      {
        title: 'Motor travado',
        blocks: [
          {
            kind: 'warn',
            text: 'Se o código manda potência alta e o motor não gira, ele está travado: puxa muita corrente, esquenta e pode queimar. O IRONLab avisa quando a potência fica acima de 50% com menos de 5 RPM por 3 segundos (valores padrão, ajustáveis nas Preferências).',
          },
          {
            kind: 'p',
            text: 'O mesmo sinal aparece quando o cabo do encoder está solto: o motor gira, mas a leitura fica em zero. Confira a transmissão e o cabo do encoder.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Qual valor de potência faz o motor girar com força máxima para trás?',
        options: ['0', '1', '-1', '100'],
        answer: 2,
        explanation: 'A potência vai de -1 (máxima para trás) a 1 (máxima para frente).',
      },
      {
        prompt: 'Qual modo faz o motor ir até uma posição e segurar ali?',
        options: ['RUN_WITHOUT_ENCODER', 'RUN_TO_POSITION', 'FLOAT', 'STOP_AND_RESET_ENCODER'],
        answer: 1,
        explanation: 'Com `RUN_TO_POSITION` o hub usa o encoder para levar o motor até `setTargetPosition`.',
      },
      {
        prompt: 'O braço do robô despenca sempre que a potência vai a 0. O que ajuda?',
        options: [
          'Trocar a bateria',
          'Desligar o encoder',
          'Usar FLOAT',
          'Usar BRAKE como comportamento de potência zero',
        ],
        answer: 3,
        explanation: '`BRAKE` faz o motor resistir ao giro. Para segurar peso de verdade, o código pode manter a posição com `RUN_TO_POSITION`.',
      },
      {
        prompt: 'A telemetria mostra potência 0,8 e 0 RPM por vários segundos. O que provavelmente está acontecendo?',
        options: [
          'O motor está travado ou o encoder está desconectado',
          'Tudo normal',
          'A bateria está cheia demais',
          'O OpMode terminou',
        ],
        answer: 0,
        explanation: 'Potência alta sem giro indica travamento, ou um encoder solto que lê zero. Pare e verifique.',
      },
    ],
  },
  {
    id: 'servos',
    title: 'Servos',
    summary: 'Servo de posição, servo de rotação contínua e como não queimar nenhum.',
    level: 'Básico',
    minutes: 6,
    sections: [
      {
        title: 'Servo de posição',
        blocks: [
          {
            kind: 'p',
            text: 'O servo comum vai para uma posição e fica lá. No código a posição vai de 0 a 1, com `setPosition`: 0 é uma ponta do curso, 1 é a outra e 0,5 é o meio. O ângulo real de cada ponta depende do modelo do servo.',
          },
        ],
      },
      {
        title: 'Servo de rotação contínua',
        blocks: [
          {
            kind: 'p',
            text: 'O servo de rotação contínua gira como um motor pequeno, sem posição. No código ele é um `CRServo` e recebe potência de -1 a 1 com `setPower`. Alguns modelos, como o REV Smart Robot Servo, trocam de modo com um programador próprio.',
          },
          {
            kind: 'p',
            text: 'Na configuração do robô, escolha o tipo certo em cada porta de servo: Servo para posição e Continuous Rotation Servo para rotação contínua. Tipo errado causa comportamento estranho.',
          },
        ],
      },
      {
        title: 'Cuidados',
        blocks: [
          {
            kind: 'list',
            items: [
              'Antes de prender a garra ou o braço no servo, mande o servo para a posição inicial. Assim a peça já fica montada no ângulo certo.',
              'Não force o eixo com a mão com o servo ligado.',
              'Servo que empurra contra um batente o tempo todo esquenta e pode queimar: ajuste as posições para parar antes do limite.',
              'Confira o lado do fio preto ou marrom (terra) conforme a marcação da porta no hub.',
            ],
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'No servo de posição, o que `setPosition(0.5)` faz?',
        options: ['Gira sem parar', 'Desliga o servo', 'Leva o servo para o meio do curso', 'Gira meia volta e volta'],
        answer: 2,
        explanation: 'A posição vai de 0 a 1; 0,5 é o meio do curso.',
      },
      {
        prompt: 'Qual classe controla um servo de rotação contínua?',
        options: ['CRServo', 'DcMotor', 'Servo', 'TouchSensor'],
        answer: 0,
        explanation: 'O `CRServo` recebe potência com `setPower`, como um motor.',
      },
      {
        prompt: 'A garra foi montada de um jeito que o servo empurra contra o batente o tempo todo. Qual é o risco?',
        options: ['Nenhum', 'O hub muda de endereço', 'A bateria carrega', 'O servo esquenta e pode queimar'],
        answer: 3,
        explanation: 'Esforço parado esquenta o servo. Ajuste a posição para parar antes do batente.',
      },
      {
        prompt: 'Antes de prender a garra no servo, o que é recomendado?',
        options: [
          'Girar o eixo com um alicate',
          'Mandar o servo para a posição inicial',
          'Trocar para rotação contínua',
          'Desligar o encoder',
        ],
        answer: 1,
        explanation: 'Montando na posição inicial, a garra fica no ângulo certo desde o começo.',
      },
    ],
  },
  {
    id: 'fiacao',
    title: 'Fiação segura',
    summary: 'Muitos "bugs" são cabos. Como organizar, etiquetar e documentar a fiação.',
    level: 'Básico',
    minutes: 5,
    sections: [
      {
        title: 'Por que a fiação importa',
        blocks: [
          {
            kind: 'p',
            text: 'Muitos problemas que parecem de programação são de fiação: um conector meio solto, um cabo que estica quando o braço sobe, um fio esmagado entre duas peças. Fiação organizada evita que o robô pare no meio da partida.',
          },
        ],
      },
      {
        title: 'Boas práticas',
        blocks: [
          {
            kind: 'list',
            items: [
              'Prenda os cabos com abraçadeiras, sem esticar, e deixe folga nas partes que se movem.',
              'Mantenha os cabos longe de engrenagens, correntes, correias e rodas.',
              'Etiquete as duas pontas de cada cabo com a porta (M0, S2...).',
              'Encaixe os conectores até o fim e puxe de leve para conferir.',
              'Isole pontas soltas para não encostarem no chassi de metal.',
            ],
          },
        ],
      },
      {
        title: 'Documente no mapa',
        blocks: [
          {
            kind: 'p',
            text: 'Registre no mapa do IRONLab cada ligação: hub, porta e componente. Quando algo der errado, a equipe confere o mapa em vez de seguir o fio com o dedo. Mudou um cabo de porta? Atualize o mapa e a configuração na hora.',
          },
          {
            kind: 'tip',
            text: 'Antes de cada partida: interruptor e conectores de energia firmes, cabo entre os hubs encaixado, nenhum cabo raspando em parte móvel, bateria carregada e presa.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Um motor para de funcionar só quando o braço sobe. Qual é a causa mais provável?',
        options: [
          'Erro de ortografia no código',
          'Cabo esticado ou com mau contato na parte que se move',
          'Bateria cheia demais',
          'Nome da equipe muito longo',
        ],
        answer: 1,
        explanation: 'Falha que depende de movimento aponta para cabo esticado, preso ou com mau contato.',
      },
      {
        prompt: 'Como prender os cabos que passam por partes móveis?',
        options: [
          'Bem esticados',
          'Soltos, sem abraçadeira',
          'Com folga para o movimento e longe de engrenagens',
          'Colados com fita no eixo',
        ],
        answer: 2,
        explanation: 'A folga evita que o cabo estique; a distância evita que ele seja cortado.',
      },
      {
        prompt: 'Por que etiquetar os cabos com a porta (M0, S2...)?',
        options: [
          'Para achar e religar rápido o cabo certo',
          'É obrigatório para o Wi-Fi funcionar',
          'Para o cabo durar mais',
          'Para o robô ficar mais leve',
        ],
        answer: 0,
        explanation: 'Na pressa da competição, a etiqueta evita ligar um cabo na porta errada.',
      },
      {
        prompt: 'A equipe mudou o motor do braço de porta. O que fazer no IRONLab?',
        options: ['Nada', 'Apagar o projeto', 'Esperar a próxima temporada', 'Atualizar o mapa (e a configuração do robô) na hora'],
        answer: 3,
        explanation: 'Mapa desatualizado engana quem for procurar um problema depois.',
      },
    ],
  },
  {
    id: 'opmodes',
    title: 'OpModes e partidas',
    summary: 'Autônomo e TeleOp, INIT e START, e quanto tempo dura cada parte da partida.',
    level: 'Intermediário',
    minutes: 7,
    sections: [
      {
        title: 'O que é um OpMode',
        blocks: [
          {
            kind: 'p',
            text: 'OpMode é o programa que o robô roda. A equipe escolhe qual no Driver Station. Existem dois tipos: Autonomous, em que o robô age sozinho, e TeleOp, em que os pilotos controlam com os gamepads.',
          },
          {
            kind: 'p',
            text: 'Dá para programar em Blocos, em OnBotJava (Java no navegador, direto no robô) ou no Android Studio. A aba Instalação do IRONLab mostra como colocar a ponte de telemetria em cada um.',
          },
        ],
      },
      {
        title: 'INIT e START',
        blocks: [
          {
            kind: 'p',
            text: 'Ao escolher o OpMode e tocar em INIT, roda a preparação: achar motores e servos, zerar encoders. Ao tocar em START (▶), começa a parte principal. Num `LinearOpMode`, `waitForStart()` separa as duas partes, e o laço `while (opModeIsActive())` roda enquanto o OpMode estiver ativo.',
          },
          {
            kind: 'warn',
            text: 'O que o robô pode ou não fazer durante o INIT depende das regras da temporada. Confira o manual antes de mover qualquer coisa nessa fase.',
          },
        ],
      },
      {
        title: 'Tempo de partida',
        blocks: [
          {
            kind: 'p',
            text: 'A partida começa com o período autônomo, de 30 segundos, e segue com 2 minutos controlados pelos pilotos. Em muitas temporadas os últimos 30 segundos são o endgame, com tarefas que valem pontos extras. Os detalhes mudam a cada jogo: confira o manual da temporada.',
          },
          {
            kind: 'tip',
            text: 'Use `telemetry.addData(...)` e `telemetry.update()` para mostrar no Driver Station o que o código está fazendo. Com a ponte do IRONLab instalada, os dados dos motores e da bateria aparecem ao vivo na aba Telemetria.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Qual é a diferença entre Autonomous e TeleOp?',
        options: [
          'Autonomous é só para testes',
          'TeleOp funciona sem bateria',
          'Não há diferença',
          'No Autonomous o robô age sozinho; no TeleOp os pilotos controlam',
        ],
        answer: 3,
        explanation: 'O autônomo roda sem pilotos; no TeleOp os pilotos usam os gamepads.',
      },
      {
        prompt: 'Num `LinearOpMode`, o que `waitForStart()` faz?',
        options: [
          'Espera o START para começar a parte principal',
          'Desliga o robô',
          'Reinicia o hub',
          'Salva a configuração',
        ],
        answer: 0,
        explanation: 'Tudo antes de `waitForStart()` é preparação (INIT); depois vem a parte principal.',
      },
      {
        prompt: 'Quanto dura o período autônomo de uma partida FTC?',
        options: ['10 segundos', '30 segundos', '2 minutos', '5 minutos'],
        answer: 1,
        explanation: 'São 30 segundos de autônomo e 2 minutos controlados pelos pilotos.',
      },
      {
        prompt: 'Para ver no Driver Station o valor de uma variável, o que usar?',
        options: ['`setPower`', '`hardwareMap`', '`telemetry.addData` e `telemetry.update`', '`System.exit`'],
        answer: 2,
        explanation: '`addData` prepara a linha e `update` envia para a tela do Driver Station.',
      },
    ],
  },
  {
    id: 'telemetria',
    title: 'Telemetria e diagnóstico',
    summary: 'Ler os números antes de desmontar: tensão, potência, RPM e testes comparáveis.',
    level: 'Intermediário',
    minutes: 7,
    sections: [
      {
        title: 'Ler antes de mexer',
        blocks: [
          {
            kind: 'p',
            text: 'Telemetria são os dados que o robô envia enquanto funciona: tensão da bateria, potência e RPM de cada motor, posição dos servos e valores do código. Ela mostra o que está acontecendo de verdade. Antes de desmontar algo, olhe os números.',
          },
        ],
      },
      {
        title: 'No IRONLab',
        blocks: [
          {
            kind: 'list',
            items: [
              'Telemetria: valores ao vivo de cada motor e servo, com alertas de bateria e de motor travado.',
              'Sessões: grave um teste (por exemplo, dez subidas do braço) e compare com outro depois de uma mudança.',
              'Relatório: as sessões entram no relatório da temporada.',
            ],
          },
        ],
      },
      {
        title: 'Como ler os sinais',
        blocks: [
          {
            kind: 'list',
            items: [
              'Potência alta e RPM perto de zero: travamento ou encoder solto.',
              'Tensão despencando quando um motor liga: bateria fraca ou mau contato.',
              'Um lado do chassi mais rápido que o outro com a mesma potência: atrito, roda frouxa ou motor configurado errado.',
              'Componente sem leitura: nome diferente entre código e configuração, cabo solto ou porta errada.',
            ],
          },
          {
            kind: 'tip',
            text: 'Mude uma coisa de cada vez. Grave uma sessão antes e outra depois da mudança, nas mesmas condições (bateria carregada, mesmo movimento), e registre o resultado no Diário.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'A tensão da bateria despenca toda vez que o braço sobe. O que verificar?',
        options: ['A cor do robô', 'O nome da equipe', 'A carga da bateria e os conectores de energia', 'O tamanho da tela'],
        answer: 2,
        explanation: 'Quedas fortes sob carga apontam para bateria fraca ou mau contato na alimentação.',
      },
      {
        prompt: 'Com a mesma potência, o lado esquerdo do chassi gira mais rápido que o direito. Uma causa possível:',
        options: ['Wi-Fi fraco', 'Atrito ou roda frouxa de um dos lados', 'Configuração com nome longo', 'Bateria nova'],
        answer: 1,
        explanation: 'Diferença mecânica entre os lados muda a velocidade mesmo com a mesma potência.',
      },
      {
        prompt: 'Qual é o jeito certo de comparar duas versões da garra?',
        options: [
          'Gravar uma sessão antes e outra depois, nas mesmas condições',
          'Mudar várias coisas de uma vez',
          'Testar uma vez só',
          'Comparar de memória',
        ],
        answer: 0,
        explanation: 'Uma mudança por vez e as mesmas condições tornam a comparação confiável.',
      },
      {
        prompt: 'Um motor aparece no mapa, mas sem leitura na telemetria. O que conferir primeiro?',
        options: [
          'A cor do cabo',
          'O tamanho da roda',
          'A data do computador',
          'Se o nome é o mesmo no código e na configuração, e se o cabo está na porta certa',
        ],
        answer: 3,
        explanation: 'Sem leitura quase sempre é nome diferente, cabo solto ou porta trocada.',
      },
    ],
  },
  {
    id: 'manutencao',
    title: 'Manutenção preventiva',
    summary: 'Checagem antes da partida, registro de ocorrências e peças de reposição.',
    level: 'Básico',
    minutes: 5,
    sections: [
      {
        title: 'Consertar antes de quebrar',
        blocks: [
          {
            kind: 'p',
            text: 'Manutenção preventiva é olhar o robô com calma antes que algo falhe: parafusos soltos, correntes frouxas, engrenagens gastas, cabos raspando. Uma checagem de cinco minutos evita uma partida perdida.',
          },
          {
            kind: 'list',
            items: [
              'Parafusos e porcas, inclusive os que prendem engrenagens e polias nos eixos.',
              'Tensão das correntes e correias.',
              'Dentes das engrenagens e folga nos eixos.',
              'Fixação dos hubs, da bateria e do interruptor.',
              'Servos sem esforço parado e rodas girando livres.',
            ],
          },
        ],
      },
      {
        title: 'Registre tudo',
        blocks: [
          {
            kind: 'p',
            text: 'No IRONLab, abra a ficha do componente no mapa para registrar uma ocorrência (algo que deu errado) ou uma intervenção (algo que a equipe fez, como troca ou ajuste). A aba Manutenção junta tudo, e o relatório da temporada mostra o histórico.',
          },
          {
            kind: 'tip',
            text: 'Ocorrência que se repete no mesmo componente indica uma causa raiz: talvez o problema esteja no projeto da peça, e não na peça.',
          },
        ],
      },
      {
        title: 'Peças de reposição',
        blocks: [
          {
            kind: 'p',
            text: 'Tenha uma caixa com as peças que mais quebram ou soltam (parafusos, servos, engrenagens, cabos) e uma lista do que levar para a competição. Use as Tarefas para lembrar de repor o que acabou.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'Onde registrar que a equipe trocou a engrenagem do braço?',
        options: ['Em lugar nenhum', 'No nome do robô', 'Como intervenção na ficha do componente', 'Na senha do Wi-Fi'],
        answer: 2,
        explanation: 'Intervenções ficam na ficha do componente e aparecem na Manutenção e no relatório.',
      },
      {
        prompt: 'O mesmo servo quebrou três vezes no mês. O que isso sugere?',
        options: ['Azar', 'Que o servo é novo demais', 'Que a bateria está cheia', 'Uma causa raiz: esforço excessivo, batente ou projeto'],
        answer: 3,
        explanation: 'Falha repetida no mesmo lugar raramente é coincidência. Procure a causa.',
      },
      {
        prompt: 'Qual destes itens faz parte da checagem antes da partida?',
        options: ['Tensão das correntes e aperto dos parafusos', 'Trocar a cor do robô', 'Atualizar o celular pessoal', 'Apagar o mapa'],
        answer: 0,
        explanation: 'Correntes frouxas e parafusos soltos estão entre as falhas mais comuns em partida.',
      },
      {
        prompt: 'Por que manter peças de reposição separadas?',
        options: [
          'Porque as regras exigem cem peças',
          'Para consertar rápido na competição',
          'Para deixar o robô mais pesado',
          'Não serve para nada',
        ],
        answer: 1,
        explanation: 'Na competição o tempo entre partidas é curto: a peça certa à mão faz diferença.',
      },
    ],
  },
  {
    id: 'caderno',
    title: 'Diário de engenharia',
    summary: 'Como registrar o processo da equipe de um jeito útil para ela e para os juízes.',
    level: 'Básico',
    minutes: 5,
    sections: [
      {
        title: 'Para que serve',
        blocks: [
          {
            kind: 'p',
            text: 'O diário registra como a equipe pensa: o problema, as ideias, a decisão, o teste e o que aprendeu. Ele evita repetir erros e é a base do material de engenharia que os juízes avaliam nas premiações.',
          },
        ],
      },
      {
        title: 'Um bom registro tem',
        blocks: [
          {
            kind: 'list',
            items: [
              'Data e participantes.',
              'Objetivo: o que a equipe queria descobrir ou fazer.',
              'O que foi feito, com números: medidas, tempos, quantas tentativas deram certo.',
              'Resultado e decisão: o que funcionou, o que não funcionou e por quê.',
              'Próximos passos.',
            ],
          },
          {
            kind: 'tip',
            text: 'Erros também contam. Um teste que falhou, e o que a equipe aprendeu com ele, mostra o processo de engenharia.',
          },
        ],
      },
      {
        title: 'No IRONLab',
        blocks: [
          {
            kind: 'p',
            text: 'Escreva no mesmo dia, com os detalhes frescos. A aba Diário guarda os registros da equipe com data, categoria, participantes e duração; o técnico revisa, e o diário inteiro vira PDF ou planilha para montar o portfólio. Fotos e esboços ficam na pasta da equipe, citados no registro.',
          },
        ],
      },
    ],
    quiz: [
      {
        prompt: 'O que deixa um registro de teste mais útil?',
        options: ['Só a frase "deu certo"', 'Números: tentativas, medidas, tempos', 'Ser escrito um mês depois', 'Emojis'],
        answer: 1,
        explanation: 'Números permitem comparar e mostram a evolução de verdade.',
      },
      {
        prompt: 'Um teste falhou. Registrar ou não?',
        options: [
          'Apagar para não aparecer',
          'Registrar só se der certo depois',
          'Só o técnico pode registrar falhas',
          'Registrar o que aconteceu e o que a equipe aprendeu',
        ],
        answer: 3,
        explanation: 'Falhas bem registradas mostram o processo e evitam repetir o erro.',
      },
      {
        prompt: 'Quando é melhor escrever o registro?',
        options: ['No mesmo dia, com os detalhes frescos', 'No fim da temporada', 'Só antes da competição', 'Quando sobrar tempo'],
        answer: 0,
        explanation: 'Depois de alguns dias os detalhes se perdem.',
      },
      {
        prompt: 'O que vai no campo "Próximos passos"?',
        options: [
          'O placar da partida anterior',
          'A senha do robô',
          'O que a equipe vai fazer a seguir por causa do que aprendeu',
          'Nada',
        ],
        answer: 2,
        explanation: 'Os próximos passos ligam um registro ao seguinte e mostram a continuidade do trabalho.',
      },
    ],
  },
];

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

/** Nota de 0 a 100 (respostas em branco contam como erradas). */
export function scoreQuiz(quiz: QuizQuestion[], answers: (number | null)[]): { correct: number; total: number; score: number } {
  const total = quiz.length;
  const correct = quiz.reduce((sum, question, index) => sum + (answers[index] === question.answer ? 1 : 0), 0);
  return { correct, total, score: total ? Math.round((correct / total) * 100) : 0 };
}

export type LessonState = 'passed' | 'tried' | 'new';

export function lessonState(progress: LessonProgress | undefined): LessonState {
  if (!progress) return 'new';
  return progress.passed_at || progress.best_score >= PASSING_SCORE ? 'passed' : 'tried';
}

/** Resumo da trilha de uma pessoa (só lições que existem no app). */
export function trailSummary(progress: LessonProgress[]): { passed: number; total: number; average: number | null; next: Lesson | null } {
  const byId = new Map(progress.map((item) => [item.lesson_id, item]));
  let passed = 0;
  let sum = 0;
  let tried = 0;
  let next: Lesson | null = null;
  for (const lesson of LESSONS) {
    const item = byId.get(lesson.id);
    if (item) {
      tried += 1;
      sum += item.best_score;
    }
    if (lessonState(item) === 'passed') passed += 1;
    else if (!next) next = lesson;
  }
  return { passed, total: LESSONS.length, average: tried ? Math.round(sum / tried) : null, next };
}
