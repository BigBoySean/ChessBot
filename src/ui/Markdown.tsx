import { Fragment, type ReactNode } from 'react';

/**
 * Minimal, dependency-free, XSS-safe markdown for coach responses: paragraphs,
 * `-`/`*` bullet lists, **bold**, and `inline code` (used for moves like `Nf6`).
 * Renders plain React nodes only — never raw HTML.
 */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Split on **bold** and `code`, keeping delimiters.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  parts.forEach((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) nodes.push(<strong key={i}>{part.slice(2, -2)}</strong>);
    else if (/^`[^`]+`$/.test(part)) nodes.push(<code key={i}>{part.slice(1, -1)}</code>);
    else if (part) nodes.push(<Fragment key={i}>{part}</Fragment>);
  });
  return nodes;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let key = 0;

  const flushList = () => {
    if (list.length) {
      const items = list;
      blocks.push(
        <ul key={`ul${key++}`}>
          {items.map((li, i) => (
            <li key={i}>{renderInline(li)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const m = line.match(/^\s*[-*]\s+(.*)$/);
    if (m) {
      list.push(m[1]!);
    } else {
      flushList();
      if (line.trim()) blocks.push(<p key={`p${key++}`}>{renderInline(line)}</p>);
    }
  }
  flushList();

  return <div className="md">{blocks}</div>;
}
