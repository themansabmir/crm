function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHref(raw: string) {
  try {
    const url = new URL(raw, window.location.origin);
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

function inlineHtml(raw: string) {
  let value = escapeHtml(raw);
  value = value.replace(/`([^`]+)`/g, "<code>$1</code>");
  value = value.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  value = value.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  value = value.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  value = value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, href: string) => {
    const safe = safeHref(href);
    return safe ? `<a href="${escapeHtml(safe)}">${label}</a>` : label;
  });
  return value;
}

export function markdownToEditorHtml(markdown: string) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    if (line.trim().startsWith("```")) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith("```")) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line.trim());
    if (heading) { const tag = `h${heading[1].length}`; blocks.push(`<${tag}>${inlineHtml(heading[2])}</${tag}>`); index++; continue; }
    if (/^>\s?/.test(line.trim())) {
      const quote: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index].trim())) quote.push(lines[index++].trim().replace(/^>\s?/, ""));
      blocks.push(`<blockquote><p>${inlineHtml(quote.join(" "))}</p></blockquote>`);
      continue;
    }
    if (line.includes("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
      const rows = [line, lines[index + 1]];
      index += 2;
      while (index < lines.length && lines[index].includes("|")) rows.push(lines[index++]);
      const parsed = rows.filter((row, rowIndex) => rowIndex !== 1).map((row) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim()));
      blocks.push(`<table><tbody>${parsed.map((row, rowIndex) => `<tr>${row.map((cell) => `<${rowIndex === 0 ? "th" : "td"}>${inlineHtml(cell)}</${rowIndex === 0 ? "th" : "td"}>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) items.push(lines[index++].replace(/^\s*[-*]\s+/, ""));
      blocks.push(`<ul>${items.map((item) => `<li>${inlineHtml(item.replace(/^\[[ xX]\]\s+/, "☐ "))}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) items.push(lines[index++].replace(/^\s*\d+\.\s+/, ""));
      blocks.push(`<ol>${items.map((item) => `<li>${inlineHtml(item)}</li>`).join("")}</ol>`);
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !/^(#{1,3})\s/.test(lines[index].trim()) && !lines[index].trim().startsWith("```")) paragraph.push(lines[index++]);
    blocks.push(`<p>${inlineHtml(paragraph.join(" "))}</p>`);
  }
  return blocks.join("");
}

export function editorHtmlToMarkdown(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  function inline(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (!(node instanceof HTMLElement)) return "";
    const body = Array.from(node.childNodes).map(inline).join("");
    switch (node.tagName) {
      case "STRONG": case "B": return `**${body}**`;
      case "EM": case "I": return `*${body}*`;
      case "DEL": case "S": case "STRIKE": return `~~${body}~~`;
      case "CODE": return `\`${body}\``;
      case "A": {
        const href = safeHref(node.getAttribute("href") || "");
        return href ? `[${body}](${href})` : body;
      }
      case "BR": return "\n";
      default: return body;
    }
  }

  function block(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent || "").trim();
    if (!(node instanceof HTMLElement)) return "";
    const children = Array.from(node.childNodes);
    const body = children.map(inline).join("").trim();
    switch (node.tagName) {
      case "H1": return `# ${body}`;
      case "H2": return `## ${body}`;
      case "H3": return `### ${body}`;
      case "H4": return `#### ${body}`;
      case "P": return body;
      case "BLOCKQUOTE": return body.split("\n").map((line) => `> ${line}`).join("\n");
      case "PRE": return `\`\`\`\n${node.textContent || ""}\n\`\`\``;
      case "UL": case "OL": return Array.from(node.children).map((item, i) => {
        const value = inline(item);
        if (node.tagName === "UL" && value.startsWith("☐ ")) return `- [ ] ${value.slice(2)}`;
        return `${node.tagName === "OL" ? `${i + 1}.` : "-"} ${value}`;
      }).join("\n");
      case "TABLE": {
        const rows = Array.from(node.querySelectorAll("tr")).map((row) => Array.from(row.children).map((cell) => inline(cell).replaceAll("|", "\\|").trim()));
        if (!rows.length) return "";
        return [
          `| ${rows[0].join(" | ")} |`,
          `| ${rows[0].map(() => "---").join(" | ")} |`,
          ...rows.slice(1).map((row) => `| ${row.join(" | ")} |`),
        ].join("\n");
      }
      default: return children.map(block).filter(Boolean).join("\n\n") || body;
    }
  }

  return Array.from(root.childNodes).map(block).filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
