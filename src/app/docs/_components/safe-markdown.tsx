"use client";

import React from "react";
import { CheckSquare, Square } from "lucide-react";

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let index = 0;

  const pattern =
    /(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\*\*[^*]+\*\*)|(__[^_]+__)|(~~[^~]+~~)|(\*[^*\s][^*]*?\*)|(_[^_\s][^_]*?_)/;

  while (remaining.length > 0) {
    const match = pattern.exec(remaining);
    if (!match || match.index === undefined) {
      nodes.push(remaining);
      break;
    }

    if (match.index > 0) {
      nodes.push(remaining.slice(0, match.index));
    }

    const token = match[0];
    const k = `${keyPrefix}-${index++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={k}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-rose-700"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[")) {
      const sep = token.indexOf("](");
      const label = token.slice(1, sep);
      const rawUrl = token.slice(sep + 2, -1);
      const safeUrl = sanitizeHref(rawUrl);
      if (safeUrl) {
        const external =
          safeUrl.startsWith("http://") || safeUrl.startsWith("https://");
        nodes.push(
          <a
            key={k}
            href={safeUrl}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            className="font-medium text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={k} className="font-semibold text-slate-900">
          {renderInline(token.slice(2, -2), k)}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={k} className="text-slate-400 line-through">
          {renderInline(token.slice(2, -2), k)}
        </del>
      );
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      nodes.push(
        <em key={k} className="italic text-slate-800">
          {renderInline(token.slice(1, -1), k)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    remaining = remaining.slice(match.index + token.length);
  }

  return nodes;
}

function isTableDivider(line: string) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
  return (
    cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function splitTableRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function SafeMarkdown({
  content,
  onToggleChecklist,
  onConvertChecklistLine,
}: {
  content: string;
  onToggleChecklist?: (lineIndex: number) => void;
  onConvertChecklistLine?: (lineIndex: number, text: string) => void;
}) {
  if (!content.trim()) {
    return (
      <p className="py-8 text-sm italic text-slate-400">
        Nothing to preview yet. Switch to Write or Split mode to start drafting.
      </p>
    );
  }

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100"
        >
          {lang && (
            <div className="border-b border-slate-800 px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-6">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${i}`} className="my-6 border-slate-200" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const classes =
        level === 1
          ? "mt-6 mb-3 text-2xl font-bold tracking-tight text-slate-900"
          : level === 2
            ? "mt-5 mb-2.5 text-xl font-semibold tracking-tight text-slate-900"
            : level === 3
              ? "mt-4 mb-2 text-base font-semibold text-slate-800"
              : "mt-3 mb-1.5 text-sm font-semibold text-slate-800";
      const Tag = (`h${level}` as "h1" | "h2" | "h3" | "h4");
      blocks.push(
        <Tag key={`h-${i}`} className={classes}>
          {renderInline(text, `h-${i}`)}
        </Tag>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      const start = i;
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={`quote-${start}`}
          className="my-4 border-l-4 border-indigo-300 bg-indigo-50/40 px-4 py-2.5 text-sm leading-6 text-slate-700"
        >
          {quoteLines.map((qLine, idx) => (
            <p key={idx}>{renderInline(qLine, `q-${start}-${idx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableDivider(lines[i + 1])
    ) {
      const start = i;
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`table-${start}`}
          className="my-4 overflow-x-auto rounded-lg border border-slate-200"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                {headers.map((header, idx) => (
                  <th key={idx} className="px-3.5 py-2.5 font-semibold">
                    {renderInline(header, `th-${start}-${idx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/60">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 text-slate-600">
                      {renderInline(row[cIdx] || "", `td-${start}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Checklist items (- [ ] or - [x])
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const start = i;
      const items: Array<{ lineIdx: number; checked: boolean; text: string }> =
        [];
      while (
        i < lines.length &&
        /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])
      ) {
        const m = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]);
        if (m) {
          items.push({
            lineIdx: i,
            checked: m[1].toLowerCase() === "x",
            text: m[2],
          });
        }
        i++;
      }
      blocks.push(
        <ul key={`chk-${start}`} className="my-3 space-y-1.5">
          {items.map((item) => (
            <li
              key={item.lineIdx}
              className="group flex items-start gap-2.5 rounded-lg px-2 py-1 text-sm hover:bg-slate-50"
            >
              <button
                type="button"
                onClick={() => onToggleChecklist?.(item.lineIdx)}
                disabled={!onToggleChecklist}
                aria-label={
                  item.checked ? "Uncheck checklist item" : "Check checklist item"
                }
                className={`mt-0.5 shrink-0 ${
                  item.checked
                    ? "text-indigo-600"
                    : "text-slate-400 hover:text-indigo-600"
                }`}
              >
                {item.checked ? (
                  <CheckSquare size={16} />
                ) : (
                  <Square size={16} />
                )}
              </button>
              <span
                className={`flex-1 leading-6 ${
                  item.checked ? "text-slate-400 line-through" : "text-slate-700"
                }`}
              >
                {renderInline(item.text, `chk-${item.lineIdx}`)}
              </span>
              {onConvertChecklistLine && (
                <button
                  type="button"
                  onClick={() =>
                    onConvertChecklistLine(item.lineIdx, item.text)
                  }
                  className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 opacity-0 transition hover:border-indigo-200 hover:text-indigo-600 group-hover:opacity-100"
                >
                  To task
                </button>
              )}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const start = i;
      const items: string[] = [];
      while (
        i < lines.length &&
        /^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])
      ) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${start}`}
          className="my-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-700"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${start}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const start = i;
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${start}`}
          className="my-3 list-decimal space-y-1.5 pl-5 text-sm leading-6 text-slate-700"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${start}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${start}`} className="my-3 text-sm leading-7 text-slate-700">
        {renderInline(paraLines.join(" "), `p-${start}`)}
      </p>
    );
  }

  return <div className="max-w-none">{blocks}</div>;
}
