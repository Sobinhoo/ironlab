import { Lightbulb, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { Advice } from '../../utils/portAdvisor';

const ICON = { error: OctagonAlert, warning: TriangleAlert, tip: Lightbulb };

/** Avisos de porta e de nome ao cadastrar ou editar um componente. */
export default function AdviceList({ advice }: { advice: Advice[] }) {
  if (advice.length === 0) return null;
  return (
    <ul className="advice-list">
      {advice.map((item) => {
        const Icon = ICON[item.level];
        return (
          <li key={`${item.level}:${item.text}`} className={`advice advice--${item.level}`}>
            <Icon aria-hidden="true" />
            <span>{item.text}</span>
          </li>
        );
      })}
    </ul>
  );
}
