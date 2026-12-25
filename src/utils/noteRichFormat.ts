function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdownToHtml(raw: string): string {
  const parts = raw.split(
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|<u>.*?<\/u>|\[[^\]]+\]\([^)]+\))/g
  );
  return parts
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return `<strong>${escapeHtml(part.slice(2, -2))}</strong>`;
      }
      if (
        part.startsWith('*') &&
        part.endsWith('*') &&
        !part.startsWith('**') &&
        part.length > 2
      ) {
        return `<em>${escapeHtml(part.slice(1, -1))}</em>`;
      }
      if (part.startsWith('<u>') && part.endsWith('</u>')) {
        return `<u>${escapeHtml(part.slice(3, -4))}</u>`;
      }
      if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
        const splitIdx = part.indexOf('](');
        const label = part.slice(1, splitIdx);
        const rawHref = part.slice(splitIdx + 2, -1).trim();
        const safeHref = /^(https?:\/\/|mailto:|\/|#)/i.test(rawHref)
          ? rawHref
          : `https://${rawHref}`;
        return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`;
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      }
      return escapeHtml(part);
    })
    .join('');
}

export function markdownToEditorHtml(markdown: string): string {
  if (!markdown.trim()) return '<p><br></p>';
  const lines = markdown.split('\n');
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const isPipeRow = (s: string) => /^\|.*\|$/.test(s.trim());
  const isSeparatorRow = (s: string) =>
    /^\|(?:\s*:?-{2,}:?\s*\|)+$/.test(s.trim());
  const splitPipeCells = (s: string) =>
    s
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      isPipeRow(trimmed) &&
      i + 1 < lines.length &&
      isSeparatorRow(lines[i + 1])
    ) {
      closeLists();
      const headers = splitPipeCells(trimmed);
      i += 1; // skip separator
      const bodyRows: string[][] = [];
      while (i + 1 < lines.length && isPipeRow(lines[i + 1])) {
        i += 1;
        bodyRows.push(splitPipeCells(lines[i]));
      }
      const ths = headers
        .map((h) => `<th>${inlineMarkdownToHtml(h) || '<br>'}</th>`)
        .join('');
      const trs = bodyRows
        .map((row) => {
          const tds = headers
            .map((_, idx) => `<td>${inlineMarkdownToHtml(row[idx] ?? '') || '<br>'}</td>`)
            .join('');
          return `<tr>${tds}</tr>`;
        })
        .join('');
      out.push(`<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
      continue;
    }

    if (!trimmed) {
      closeLists();
      out.push('<p><br></p>');
      continue;
    }
    if (trimmed === '---') {
      closeLists();
      out.push('<hr>');
      continue;
    }
    if (line.startsWith('# ')) {
      closeLists();
      out.push(`<h2>${inlineMarkdownToHtml(line.slice(2))}</h2>`);
      continue;
    }
    if (line.startsWith('## ')) {
      closeLists();
      out.push(`<h3>${inlineMarkdownToHtml(line.slice(3))}</h3>`);
      continue;
    }
    if (line.startsWith('### ')) {
      closeLists();
      out.push(`<h4>${inlineMarkdownToHtml(line.slice(4))}</h4>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeLists();
      out.push(`<blockquote>${inlineMarkdownToHtml(line.slice(2))}</blockquote>`);
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${inlineMarkdownToHtml(line.slice(2))}</li>`);
      continue;
    }
    const olMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${inlineMarkdownToHtml(olMatch[2])}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${inlineMarkdownToHtml(line)}</p>`);
  }

  closeLists();
  return out.join('');
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? '').replace(/\u00A0/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'BR') return '';
  const inner = Array.from(el.childNodes).map(serializeInlineNode).join('');
  if (tag === 'STRONG' || tag === 'B') {
    return inner.trim() ? `**${inner}**` : inner;
  }
  if (tag === 'EM' || tag === 'I') {
    return inner.trim() ? `*${inner}*` : inner;
  }
  if (tag === 'U') {
    return inner.trim() ? `<u>${inner}</u>` : inner;
  }
  if (tag === 'CODE') {
    return inner.trim() ? `\`${inner}\`` : inner;
  }
  if (tag === 'A') {
    const href = el.getAttribute('href') || 'https://';
    return `[${inner || href}](${href})`;
  }
  if (tag === 'SPAN') {
    const style = el.style;
    let wrapped = inner;
    if (style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) {
      wrapped = `**${wrapped}**`;
    }
    if (style.fontStyle === 'italic') {
      wrapped = `*${wrapped}*`;
    }
    if (style.textDecoration.includes('underline')) {
      wrapped = `<u>${wrapped}</u>`;
    }
    return wrapped;
  }
  return inner;
}

export function editorHtmlToMarkdown(root: HTMLElement): string {
  const lines: string[] = [];

  const pushBlocks = (parent: Node) => {
    Array.from(parent.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const txt = (child.textContent ?? '').replace(/\u00A0/g, ' ').trim();
        if (txt) lines.push(txt);
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (tag === 'HR') {
        lines.push('---');
        return;
      }
      if (tag === 'H1' || tag === 'H2') {
        const txt = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
        lines.push(txt ? `# ${txt}` : '');
        return;
      }
      if (tag === 'H3') {
        const txt = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
        lines.push(txt ? `## ${txt}` : '');
        return;
      }
      if (tag === 'H4' || tag === 'H5' || tag === 'H6') {
        const txt = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
        lines.push(txt ? `### ${txt}` : '');
        return;
      }
      if (tag === 'BLOCKQUOTE') {
        const txt = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
        lines.push(txt ? `> ${txt}` : '');
        return;
      }
      if (tag === 'UL') {
        Array.from(el.children).forEach((li) => {
          const txt = Array.from(li.childNodes).map(serializeInlineNode).join('').trim();
          if (txt) lines.push(`- ${txt}`);
        });
        return;
      }
      if (tag === 'OL') {
        Array.from(el.children).forEach((li, i) => {
          const txt = Array.from(li.childNodes).map(serializeInlineNode).join('').trim();
          if (txt) lines.push(`${i + 1}. ${txt}`);
        });
        return;
      }
      if (tag === 'TABLE') {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (rows.length > 0) {
          const serializeRow = (tr: Element) =>
            Array.from(tr.children)
              .map((cell) =>
                Array.from(cell.childNodes)
                  .map(serializeInlineNode)
                  .join('')
                  .replace(/\|/g, '\\|')
                  .replace(/\n+/g, ' ')
                  .trim()
              );
          const headerCells = serializeRow(rows[0]);
          if (headerCells.length > 0) {
            lines.push(`| ${headerCells.join(' | ')} |`);
            lines.push(`| ${headerCells.map(() => '---').join(' | ')} |`);
            rows.slice(1).forEach((r) => {
              const cells = serializeRow(r);
              const padded = headerCells.map((_, idx) => cells[idx] ?? '');
              lines.push(`| ${padded.join(' | ')} |`);
            });
          }
        }
        return;
      }
      if (tag === 'P' || tag === 'DIV' || tag === 'LI') {
        // Check if nested block children exist
        const hasBlockChild = Array.from(el.children).some((c) =>
          ['P', 'DIV', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'HR'].includes(
            c.tagName.toUpperCase()
          )
        );
        if (hasBlockChild) {
          pushBlocks(el);
          return;
        }
        const txt = Array.from(el.childNodes).map(serializeInlineNode).join('');
        lines.push(txt);
        return;
      }

      const inline = serializeInlineNode(el);
      if (inline) lines.push(inline);
    });
  };

  pushBlocks(root);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}

/**
 * Sanitizes HTML pasted from Microsoft Word (.docx), Excel (.xlsx), Google Docs,
 * Google Sheets, or web pages while preserving tables, bold, italic, underline,
 * headings, lists, links, blockquotes, and code formatting.
 */
export function sanitizePastedHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') return rawHtml;

  const cleanedSource = rawHtml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(?:o|w|v|m):[^>]*>/gi, '');

  const doc = new DOMParser().parseFromString(cleanedSource, 'text/html');
  const body = doc.body;
  if (!body) return '';

  const ALLOWED_TAGS = new Set([
    'P',
    'BR',
    'HR',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'STRONG',
    'B',
    'EM',
    'I',
    'U',
    'S',
    'DEL',
    'CODE',
    'PRE',
    'BLOCKQUOTE',
    'UL',
    'OL',
    'LI',
    'A',
    'TABLE',
    'THEAD',
    'TBODY',
    'TFOOT',
    'TR',
    'TH',
    'TD',
  ]);

  const cleanNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (['SCRIPT', 'STYLE', 'META', 'LINK', 'XML', 'HEAD', 'TITLE'].includes(tag)) {
      return '';
    }

    const inner = Array.from(el.childNodes).map(cleanNode).join('');

    if (tag === 'BR') return '<br>';
    if (tag === 'HR') return '<hr>';

    // Preserve inline formatting encoded via Word/Excel <span> CSS styles
    if (tag === 'SPAN' || tag === 'FONT') {
      let out = inner;
      const fw = el.style?.fontWeight;
      const isBold = fw === 'bold' || (Number(fw) >= 600 && !Number.isNaN(Number(fw)));
      if (isBold) out = `<strong>${out}</strong>`;
      if (el.style?.fontStyle === 'italic') out = `<em>${out}</em>`;
      if (el.style?.textDecoration?.includes('underline')) out = `<u>${out}</u>`;
      return out;
    }

    if (tag === 'DIV') {
      return inner.trim() ? `<p>${inner}</p>` : '';
    }

    if (!ALLOWED_TAGS.has(tag)) {
      return inner;
    }

    if (tag === 'H1') return `<h2>${inner}</h2>`;
    if (tag === 'H5' || tag === 'H6') return `<h4>${inner}</h4>`;

    if (tag === 'A') {
      const rawHref = (el.getAttribute('href') ?? '').trim();
      if (!rawHref) return inner;
      const safeHref = /^(https?:\/\/|mailto:|\/|#)/i.test(rawHref)
        ? rawHref
        : `https://${rawHref}`;
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noreferrer">${inner || escapeHtml(safeHref)}</a>`;
    }

    if (tag === 'TH' || tag === 'TD') {
      const attrs: string[] = [];
      const cs = el.getAttribute('colspan');
      const rs = el.getAttribute('rowspan');
      if (cs && /^\d+$/.test(cs)) attrs.push(`colspan="${cs}"`);
      if (rs && /^\d+$/.test(rs)) attrs.push(`rowspan="${rs}"`);
      const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
      return `<${tag.toLowerCase()}${attrStr}>${inner || '<br>'}</${tag.toLowerCase()}>`;
    }

    const lower = tag.toLowerCase();
    return `<${lower}>${inner}</${lower}>`;
  };

  return Array.from(body.childNodes).map(cleanNode).join('');
}
