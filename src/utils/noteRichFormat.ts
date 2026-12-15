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

  for (const line of lines) {
    const trimmed = line.trim();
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
