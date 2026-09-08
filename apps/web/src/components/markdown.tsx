import { Fragment, type ReactNode } from 'react';

/**
 * Rendu Markdown minimal (titres ##/###, gras **, listes - et 1., paragraphes).
 * Suffisant pour les articles du centre d'aide ; pas de HTML arbitraire, donc
 * pas de risque d'injection.
 */
function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={i} className="font-semibold text-ink">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushList = (): void => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(
      list.ordered ? (
        <ol key={blocks.length} className="ml-5 list-decimal space-y-1.5 text-sm leading-relaxed text-muted">
          {items}
        </ol>
      ) : (
        <ul key={blocks.length} className="ml-5 list-disc space-y-1.5 text-sm leading-relaxed text-muted marker:text-faint">
          {items}
        </ul>
      ),
    );
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === '') {
      flushList();
      continue;
    }
    const h3 = line.match(/^###\s+(.*)/);
    const h2 = line.match(/^##\s+(.*)/);
    const ul = line.match(/^[-*]\s+(.*)/);
    const ol = line.match(/^\d+\.\s+(.*)/);
    if (h2) {
      flushList();
      blocks.push(
        <h2 key={blocks.length} className="mt-6 text-lg font-medium tracking-tight text-ink">
          {inline(h2[1] ?? '')}
        </h2>,
      );
    } else if (h3) {
      flushList();
      blocks.push(
        <h3 key={blocks.length} className="mt-4 text-sm font-semibold tracking-tight text-ink">
          {inline(h3[1] ?? '')}
        </h3>,
      );
    } else if (ul) {
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(ul[1] ?? '');
    } else if (ol) {
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(ol[1] ?? '');
    } else {
      flushList();
      blocks.push(
        <p key={blocks.length} className="text-sm leading-relaxed text-muted">
          {inline(line)}
        </p>,
      );
    }
  }
  flushList();

  return <div className="space-y-3">{blocks}</div>;
}
