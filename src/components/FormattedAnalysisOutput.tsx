import React from 'react';

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[#0F172A] dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="font-mono-tabular break-all rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-[#1D4ED8] dark:bg-slate-800 dark:text-blue-300 sm:break-words sm:text-[12.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function formatCleanPlainText(raw: string): string {
  return raw
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (/^[-*_]{3,}$/.test(trimmed)) return '';
      // Strip markdown heading hashes (#, ##, ###, etc.)
      if (/^#{1,6}\s+/.test(trimmed)) {
        return trimmed.replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '');
      }
      // Normalize markdown bullets (- or *) to clean bullet symbol
      if (/^[-*+]\s+/.test(trimmed)) {
        return `• ${trimmed.replace(/^[-*+]\s+/, '').replace(/\*\*/g, '')}`;
      }
      return line.replace(/\*\*/g, '');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function FormattedAnalysisOutput({ content }: { content: string }) {
  const lines = content.split('\n');

  type Block =
    | { type: 'heading'; text: string }
    | { type: 'bullet'; items: Array<{ text: string; nested: boolean }> }
    | { type: 'numbered'; items: Array<{ num: string; text: string }> }
    | { type: 'paragraph'; text: string };

  const blocks: Block[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      continue;
    }

    // Markdown heading or standalone short bold/emoji section header
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    const boldHeadingMatch =
      !headingMatch &&
      trimmed.length <= 72 &&
      /^\*\*[^*]+\*\*:?$/.test(trimmed);

    if (headingMatch) {
      blocks.push({
        type: 'heading',
        text: headingMatch[1].replace(/^\*\*|\*\*$/g, '').trim(),
      });
      continue;
    }

    if (boldHeadingMatch) {
      blocks.push({
        type: 'heading',
        text: trimmed.replace(/^\*\*|\*\*:?$/g, '').replace(/:$/, '').trim(),
      });
      continue;
    }

    // Sub-bullet (indented or hollow bullet)
    const isIndented = /^\s{2,}(?:[-*+•◦]\s+)/.test(rawLine) || /^◦\s+/.test(trimmed);
    const bulletMatch = trimmed.match(/^(?:[-*+•◦])\s+(.+)$/);
    if (bulletMatch) {
      const last = blocks[blocks.length - 1];
      const item = { text: bulletMatch[1], nested: isIndented };
      if (last && last.type === 'bullet') {
        last.items.push(item);
      } else {
        blocks.push({ type: 'bullet', items: [item] });
      }
      continue;
    }

    // Numbered list
    const numMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (numMatch) {
      const last = blocks[blocks.length - 1];
      const item = { num: numMatch[1], text: numMatch[2] };
      if (last && last.type === 'numbered') {
        last.items.push(item);
      } else {
        blocks.push({ type: 'numbered', items: [item] });
      }
      continue;
    }

    // Detect clean emoji-led section header (e.g. "📌 Key Highlights" with no trailing period and <= 64 chars)
    const isEmojiHeading =
      trimmed.length <= 64 &&
      !/[.!?]$/.test(trimmed) &&
      /^[\p{Extended_Pictographic}\u2600-\u27BF]/u.test(trimmed) &&
      !trimmed.includes(': ');

    if (isEmojiHeading) {
      blocks.push({ type: 'heading', text: trimmed });
      continue;
    }

    blocks.push({ type: 'paragraph', text: trimmed });
  }

  return (
    <div className="space-y-3 text-[13.5px] leading-[1.6] text-[#1E293B] dark:text-slate-200 sm:space-y-3.5 sm:text-[14px] sm:leading-[1.65]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h3
              key={idx}
              className="pt-1.5 first:pt-0 break-words [overflow-wrap:anywhere] font-display text-[15px] font-bold tracking-[-0.01em] text-[#0F172A] dark:text-white sm:pt-2 sm:text-[15.5px]"
            >
              {renderInlineFormatting(block.text)}
            </h3>
          );
        }

        if (block.type === 'bullet') {
          return (
            <ul key={idx} className="space-y-1.5 sm:space-y-2">
              {block.items.map((item, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 sm:gap-2.5 ${item.nested ? 'pl-3.5 sm:pl-5' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-[8px] shrink-0 rounded-full ${
                      item.nested
                        ? 'h-1.5 w-1.5 border border-[#1C6BFF] bg-transparent'
                        : 'h-[6px] w-[6px] bg-[#1C6BFF]'
                    }`}
                  />
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {renderInlineFormatting(item.text)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'numbered') {
          return (
            <ol key={idx} className="space-y-1.5 sm:space-y-2">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 sm:gap-2.5">
                  <span className="font-mono-tabular mt-[1px] inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md bg-blue-50 px-1 text-[11.5px] font-semibold text-[#1C6BFF] dark:bg-blue-950/70 dark:text-blue-300">
                    {item.num}
                  </span>
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {renderInlineFormatting(item.text)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="break-words [overflow-wrap:anywhere]">
            {renderInlineFormatting(block.text)}
          </p>
        );
      })}
    </div>
  );
}
