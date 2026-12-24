import React from 'react';

function renderInlineBoldAndCode(text: string): React.ReactNode[] {
  // Tokenize **bold** and `code` safely using React elements only
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[0.9em] font-mono text-cyan-700 dark:text-cyan-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-500 dark:text-slate-400">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Safe lightweight Markdown renderer using strictly native JSX nodes (no dangerouslySetInnerHTML).
 */
export function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return <div key={index} className="h-1" aria-hidden="true" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={index} className="text-sm font-semibold text-slate-900 dark:text-white pt-1">
              {renderInlineBoldAndCode(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={index} className="text-base font-semibold text-slate-900 dark:text-white pt-2">
              {renderInlineBoldAndCode(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={index} className="text-lg font-semibold text-slate-900 dark:text-white pt-1">
              {renderInlineBoldAndCode(line.slice(2))}
            </h2>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <p
              key={index}
              className="text-xs italic text-slate-500 dark:text-slate-400 bg-slate-100/70 dark:bg-[#0b111e] rounded-lg px-3 py-2 border border-slate-200/70 dark:border-[#1a2538]"
            >
              {renderInlineBoldAndCode(line.slice(2))}
            </p>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={index} className="flex items-start gap-2 pl-2">
              <span className="text-cyan-500 mt-1.5 w-1 h-1 rounded-full bg-current shrink-0" aria-hidden="true" />
              <p className="min-w-0">{renderInlineBoldAndCode(line.slice(2))}</p>
            </div>
          );
        }
        const numbered = line.match(/^(\d+)\.\s+(.*)$/);
        if (numbered) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400 mt-0.5 shrink-0">
                {numbered[1]}.
              </span>
              <p className="min-w-0">{renderInlineBoldAndCode(numbered[2])}</p>
            </div>
          );
        }
        return <p key={index}>{renderInlineBoldAndCode(line)}</p>;
      })}
    </div>
  );
}
