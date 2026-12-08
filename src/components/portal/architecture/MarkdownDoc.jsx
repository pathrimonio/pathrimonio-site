import React, { useMemo } from 'react';
import { parseInline, parseMarkdownBlocks } from '../../../lib/docs/markdownBlocks';

function Inline({ tokens }) {
  return tokens.map((token, idx) => {
    if (token.type === 'code') {
      return (
        <code key={idx} className="px-1 py-0.5 rounded bg-surface-container-highest border border-outline-variant/60 font-mono text-[0.85em] text-primary">
          {token.text}
        </code>
      );
    }
    if (token.type === 'strong') return <strong key={idx} className="text-white font-semibold"><Inline tokens={token.children} /></strong>;
    if (token.type === 'em') return <em key={idx}><Inline tokens={token.children} /></em>;
    if (token.type === 'link') {
      const external = /^https?:\/\//i.test(token.href);
      return (
        <a
          key={idx}
          href={token.href}
          className="text-primary underline underline-offset-2 hover:brightness-110"
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          <Inline tokens={token.children} />
        </a>
      );
    }
    return <React.Fragment key={idx}>{token.text}</React.Fragment>;
  });
}

const text = (value) => <Inline tokens={parseInline(value)} />;

const HEADING_CLASS = {
  1: 'text-xl sm:text-2xl mt-2 mb-3',
  2: 'text-lg mt-6 mb-2 pb-1.5 border-b border-outline-variant/60',
  3: 'text-base mt-5 mb-1.5',
  4: 'text-sm mt-4 mb-1'
};

export default function MarkdownDoc({ markdown }) {
  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);

  return (
    <article className="font-jakarta text-[13px] leading-relaxed text-on-surface-variant max-w-3xl">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const Tag = `h${Math.min(block.level, 4)}`;
            return (
              <Tag key={idx} className={`font-space font-semibold text-white tracking-tight ${HEADING_CLASS[Math.min(block.level, 4)]}`}>
                {text(block.text)}
              </Tag>
            );
          }
          case 'rule':
            return <hr key={idx} className="my-5 border-outline-variant/60" />;
          case 'code':
            return (
              <pre key={idx} className="my-3 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/70 overflow-x-auto">
                <code className="font-mono text-[12px] text-on-surface whitespace-pre">{block.text}</code>
              </pre>
            );
          case 'table':
            return (
              <div key={idx} className="my-3 overflow-x-auto rounded-lg border border-outline-variant/70">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-surface-container-high">
                    <tr>
                      {block.header.map((cell, c) => (
                        <th key={c} className="px-3 py-2 font-space font-semibold text-white border-b border-outline-variant/70">{text(cell)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-b border-outline-variant/40 last:border-0 align-top">
                        {row.map((cell, c) => (
                          <td key={c} className="px-3 py-2">{text(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag key={idx} className={`my-2 space-y-1 ${block.ordered ? 'list-decimal' : 'list-disc'} pl-5`}>
                {block.items.map((item, i) => (
                  <li key={i} style={{ marginLeft: `${item.depth * 1.1}rem` }}>{text(item.text)}</li>
                ))}
              </ListTag>
            );
          }
          case 'quote':
            return (
              <blockquote key={idx} className="my-3 pl-3 border-l-2 border-primary/60 text-on-surface">
                {text(block.text)}
              </blockquote>
            );
          default:
            return <p key={idx} className="my-2">{text(block.text)}</p>;
        }
      })}
    </article>
  );
}
