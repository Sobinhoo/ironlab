import { useState, type ReactNode } from 'react';
import { Check, Copy, Download, Info, ShieldCheck, TriangleAlert } from 'lucide-react';
import ironLabSource from '../../../robot/ftc/IronLab.java?raw';
import ironLabBlocksSource from '../../../robot/ftc/IronLabBlocks.java?raw';
import ironLabExampleSource from '../../../robot/ftc/IronLabExemplo.java?raw';
import { downloadFile } from '../../utils/testSessions';
import { Tabs, type TabItem } from '../ui/primitives';
import { useToast } from '../ui/feedbackContext';

type PathId = 'android-studio' | 'onbotjava' | 'blocks';

type RobotFile = { name: string; source: string; role: string };

const FILES: Record<'bridge' | 'example' | 'blocks', RobotFile> = {
  bridge: { name: 'IronLab.java', source: ironLabSource, role: 'A ponte. Sempre necessário.' },
  example: { name: 'IronLabExemplo.java', source: ironLabExampleSource, role: 'OpMode pronto para testar.' },
  blocks: { name: 'IronLabBlocks.java', source: ironLabBlocksSource, role: 'Cria os blocos do IRONLab.' },
};

const PATHS: TabItem<PathId>[] = [
  { id: 'android-studio', label: 'Android Studio' },
  { id: 'onbotjava', label: 'OnBotJava' },
  { id: 'blocks', label: 'Blocos' },
];

const JAVA_SNIPPET = `// 1. No init, antes do waitForStart():
IronLab.iniciar(hardwareMap);

// 2. Dentro do laço while (opModeIsActive()):
IronLab.atualizar();

// 3. Depois do laço:
IronLab.parar();`;

const JAVA_LIGHT_SNIPPET = `// Modo leve (1 leitura por segundo), porta 8765:
IronLab.iniciar(hardwareMap, 8765, false);`;

const PACKAGE_PATH = 'TeamCode/src/main/java/org/firstinspires/ftc/teamcode/';

function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Use o botão Baixar.', tone: 'warning' });
    }
  }
  return (
    <button type="button" className="btn btn--sm btn--ghost" onClick={() => void copy()}>
      {copied ? <Check /> : <Copy />} {copied ? 'Copiado' : label}
    </button>
  );
}

function Snippet({ code }: { code: string }) {
  return (
    <div className="snippet">
      <pre className="code-block">{code}</pre>
      <div className="snippet__copy">
        <CopyButton text={code} />
      </div>
    </div>
  );
}

function FileList({ files }: { files: RobotFile[] }) {
  return (
    <ul className="robot-files">
      {files.map((file) => (
        <li key={file.name} className="robot-file">
          <div className="robot-file__text">
            <code>{file.name}</code>
            <span className="subtle small">{file.role}</span>
          </div>
          <div className="button-row">
            <CopyButton text={file.source} label="Copiar código" />
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => downloadFile(file.source, file.name, 'text/x-java;charset=utf-8')}
            >
              <Download /> Baixar
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Step({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <li>
      <strong>{title}</strong>
      {children && <div className="install-step__body">{children}</div>}
    </li>
  );
}

function AndroidStudioPath() {
  return (
    <ol className="steps install-steps">
      <Step title="Abra o projeto da equipe no Android Studio.">
        É o projeto <code>FtcRobotController</code> do SDK oficial da FTC. A ponte foi testada com o SDK 12.0.
      </Step>
      <Step title="Baixe os arquivos e coloque-os na pasta do TeamCode.">
        <p>
          Pasta: <code>{PACKAGE_PATH}</code>. Os arquivos já usam o pacote <code>org.firstinspires.ftc.teamcode</code>.
        </p>
        <FileList files={[FILES.bridge, FILES.example]} />
      </Step>
      <Step title="Instale no robô.">
        Conecte o Control Hub (USB ou Wi-Fi) e clique em <strong>Run</strong> (▶). O Android Studio compila e instala o
        app Robot Controller.
      </Step>
      <Step title="Teste com o OpMode de exemplo.">
        No Driver Station, escolha o TeleOp <strong>IRONLab - Exemplo</strong>, aperte INIT e depois ▶.
      </Step>
      <Step title="Leve para o seu OpMode.">
        <p>Acrescente estas três linhas ao OpMode que a equipe já usa:</p>
        <Snippet code={JAVA_SNIPPET} />
      </Step>
    </ol>
  );
}

function OnBotJavaPath() {
  return (
    <ol className="steps install-steps">
      <Step title="Conecte o computador ao Wi-Fi do robô.">
        Abra <code>http://192.168.43.1:8080</code> no navegador e entre em <strong>OnBotJava</strong>.
      </Step>
      <Step title="Envie os arquivos para o robô.">
        <p>
          Baixe os arquivos e use <strong>Upload Files</strong> no OnBotJava. Outra opção: crie um arquivo com o mesmo
          nome e cole o código copiado. Eles devem ficar na pasta <code>org/firstinspires/ftc/teamcode</code>.
        </p>
        <FileList files={[FILES.bridge, FILES.example]} />
      </Step>
      <Step title="Compile.">
        Clique em <strong>Build Everything</strong> e espere a mensagem de sucesso. Se aparecer erro, confira se o nome do
        arquivo é exatamente <code>IronLab.java</code>.
      </Step>
      <Step title="Teste com o OpMode de exemplo.">
        No Driver Station, escolha o TeleOp <strong>IRONLab - Exemplo</strong>, aperte INIT e depois ▶.
      </Step>
      <Step title="Leve para o seu OpMode.">
        <p>Acrescente estas três linhas ao OpMode que a equipe já usa:</p>
        <Snippet code={JAVA_SNIPPET} />
      </Step>
    </ol>
  );
}

function BlocksPath() {
  return (
    <ol className="steps install-steps">
      <Step title="Instale a ponte e os blocos pelo OnBotJava (uma vez só).">
        <p>
          Os blocos do IRONLab são escritos em Java. Com o computador no Wi-Fi do robô, abra{' '}
          <code>http://192.168.43.1:8080</code> → <strong>OnBotJava</strong>, envie os dois arquivos com{' '}
          <strong>Upload Files</strong> e clique em <strong>Build Everything</strong>.
        </p>
        <FileList files={[FILES.bridge, FILES.blocks]} />
      </Step>
      <Step title="Abra o seu OpMode no editor de Blocos.">
        Recarregue a página dos Blocos depois do Build, para os blocos novos aparecerem.
      </Step>
      <Step title="Encontre os blocos do IRONLab.">
        Na lista de categorias, abra <strong>Java Classes → IronLabBlocks</strong>. Há três blocos: <code>iniciar</code>,{' '}
        <code>atualizar</code> e <code>parar</code>.
      </Step>
      <Step title="Monte assim:">
        <ul className="install-blocks">
          <li>
            <code>iniciar</code> (porta <code>8765</code>, modo laboratório <code>true</code>) logo no começo, antes de{' '}
            <em>waitForStart</em>;
          </li>
          <li>
            <code>atualizar</code> dentro do <em>repetir enquanto opModeIsActive</em>;
          </li>
          <li>
            <code>parar</code> depois do laço.
          </li>
        </ul>
      </Step>
      <Step title="Salve e rode o OpMode no Driver Station." />
    </ol>
  );
}

export default function InstallView({ hubAddress, onConnect }: { hubAddress: string; onConnect: () => void }) {
  const [path, setPath] = useState<PathId>('android-studio');

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Instalação no robô</h1>
          <p className="view__lead">
            A ponte do IRONLab roda no Control Hub e envia ao app a leitura de motores, servos e bateria. Escolha como a
            equipe programa o robô.
          </p>
        </div>
      </header>

      <div className="callout callout--info">
        <ShieldCheck />
        <span>
          <strong>Somente leitura.</strong> A ponte só envia leituras: nada que chega pela rede comanda o robô. Se ela
          falhar, o OpMode continua funcionando normalmente.
        </span>
      </div>

      <section className="install-card" aria-label="Como a equipe programa o robô">
        <Tabs items={PATHS} value={path} onChange={setPath} label="Forma de programar o robô" />
        <div className="install-card__body" role="tabpanel">
          {path === 'android-studio' && <AndroidStudioPath />}
          {path === 'onbotjava' && <OnBotJavaPath />}
          {path === 'blocks' && <BlocksPath />}
        </div>
      </section>

      <section className="install-card" aria-labelledby="install-connect">
        <h2 className="section-title" id="install-connect">
          Conectar o IRONLab
        </h2>
        <ol className="steps install-steps">
          <Step title="Use o app desktop do IRONLab.">
            O site não consegue falar com o robô: o navegador bloqueia HTTP a partir de páginas HTTPS.
          </Step>
          <Step title="Ligue o computador ao Wi-Fi do robô e rode o OpMode com a ponte." />
          <Step title="Clique em Conectar na barra superior.">
            <p>
              Endereço atual: <code>{hubAddress}</code>. O padrão é <code>192.168.43.1:8765</code>.
            </p>
            <div className="button-row">
              <button type="button" className="btn btn--primary btn--sm" onClick={onConnect}>
                Abrir conexão
              </button>
            </div>
          </Step>
          <Step title="Confira os nomes.">
            Cada motor e servo do mapa precisa ter o <strong>mesmo nome</strong> da configuração do Robot Controller. É
            pelo nome que a leitura encontra o componente.
          </Step>
        </ol>
      </section>

      <section className="install-card" aria-labelledby="install-modes">
        <h2 className="section-title" id="install-modes">
          Modo laboratório × modo leve
        </h2>
        <p className="subtle">
          O modo laboratório (padrão) lê 4 vezes por segundo, bom para a bancada. O modo leve lê 1 vez por segundo e pesa
          menos no loop do robô.
        </p>
        <Snippet code={JAVA_LIGHT_SNIPPET} />
        <div className="callout callout--warn">
          <TriangleAlert />
          <span>
            Use a ponte em <strong>treinos e testes</strong>. Em partidas oficiais, tire a chamada de{' '}
            <code>iniciar</code> do OpMode.
          </span>
        </div>
      </section>

      <section className="install-card" aria-labelledby="install-trouble">
        <h2 className="section-title" id="install-trouble">
          Quando algo não funciona
        </h2>
        <dl className="install-faq">
          <div>
            <dt>"Sem resposta de 192.168.43.1:8765"</dt>
            <dd>O computador não está no Wi-Fi do robô, o OpMode com a ponte não foi iniciado ou a porta está diferente.</dd>
          </div>
          <div>
            <dt>"Aguardando OpMode"</dt>
            <dd>
              A ponte está no ar, mas <code>atualizar()</code> não está sendo chamado. Confira se o OpMode passou do INIT
              para o ▶ e se a linha está dentro do laço.
            </dd>
          </div>
          <div>
            <dt>Conecta, mas um motor não aparece</dt>
            <dd>O nome no mapa é diferente do nome na configuração do robô. Ajuste um dos dois.</dd>
          </div>
          <div>
            <dt>Erro ao compilar no OnBotJava</dt>
            <dd>
              O nome do arquivo precisa ser igual ao da classe (<code>IronLab.java</code>) e ficar na pasta{' '}
              <code>org/firstinspires/ftc/teamcode</code>.
            </dd>
          </div>
        </dl>
        <p className="install-note subtle small">
          <Info aria-hidden="true" /> Sem robô por perto? Escolha o <strong>Simulador</strong> em Conectar para treinar com
          leituras de exemplo.
        </p>
      </section>
    </div>
  );
}
