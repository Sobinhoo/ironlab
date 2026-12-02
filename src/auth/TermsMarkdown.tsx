import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Texto dos termos (Markdown com tabelas). HTML embutido no texto não é
 * interpretado: o react-markdown o ignora por padrão.
 */
export default function TermsMarkdown({ markdown }: { markdown: string }) {
  return (
    <div className="terms-md">
      <Markdown remarkPlugins={[remarkGfm]}>{markdown}</Markdown>
    </div>
  );
}
