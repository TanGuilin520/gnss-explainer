import { useMemo } from 'react';
import katex from 'katex';

interface MathInlineProps {
  tex: string;
  className?: string;
}

export function MathInline({ tex, className = '' }: MathInlineProps) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: false,
        throwOnError: true,
        strict: 'warn',
      }),
    [tex],
  );
  return <span className={`inline-block align-baseline ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

interface MathBlockProps {
  tex: string;
  equationNumber?: string;
  caption?: string;
}

export function MathBlock({ tex, equationNumber, caption }: MathBlockProps) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: true,
        throwOnError: true,
        strict: 'warn',
      }),
    [tex],
  );

  return (
    <figure className="my-5">
      <div className="math-block-wrap relative flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 overflow-x-auto py-1" dangerouslySetInnerHTML={{ __html: html }} />
        {equationNumber && (
          <span className="font-mono-num shrink-0 text-xs text-slate-400 select-none">({equationNumber})</span>
        )}
      </div>
      {caption && <figcaption className="mt-1.5 text-xs text-slate-400">{caption}</figcaption>}
    </figure>
  );
}
