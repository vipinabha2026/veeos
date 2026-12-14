import type { CustomSpace, SpaceEntry, ViewId } from '../types/cadence';
import type { CopilotAction } from '../types/copilot';

export interface CopilotHighlightItem {
  label: string;
  title: string;
  meta: string;
  tone?: 'blue' | 'emerald' | 'violet' | 'amber' | 'rose';
  view?: ViewId;
  spaceId?: string;
  proposedAction?: CopilotAction;
}

export interface ParsedCopilotPayload {
  headline?: string;
  reply: string;
  highlights?: CopilotHighlightItem[];
  proposed_actions?: CopilotAction[];
  wasSanitized: boolean;
}

function stripMarkdownFences(raw: string): string {
  let s = raw.trim();
  s = s.replace(/^```(?:json)?\s*/i, '');
  s = s.replace(/\s*```$/i, '');
  return s.trim();
}

function decodeJsonStringEscapes(str: string): string {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .replace(/\\t/g, ' ');
}

function extractStringField(source: string, key: string): string | undefined {
  const regex = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, 'i');
  const match = source.match(regex);
  if (match && match[1]) {
    return decodeJsonStringEscapes(match[1]).trim();
  }
  // Partial / streaming unterminated string fallback for "reply"
  const partialRegex = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`, 'i');
  const partial = source.match(partialRegex);
  if (partial && partial[1]) {
    return decodeJsonStringEscapes(partial[1]).trim();
  }
  return undefined;
}

function extractBalancedObjectsInArray(
  source: string,
  arrayKey: string
): Record<string, unknown>[] {
  const keyRegex = new RegExp(`"${arrayKey}"\\s*:\\s*\\[`, 'i');
  const keyMatch = keyRegex.exec(source);
  if (!keyMatch) return [];

  const startIdx = keyMatch.index + keyMatch[0].length;
  const results: Record<string, unknown>[] = [];

  let i = startIdx;
  let inString = false;
  let escapeNext = false;
  let depth = 0;
  let objStart = -1;

  while (i < source.length) {
    const ch = source[i];
    if (escapeNext) {
      escapeNext = false;
      i += 1;
      continue;
    }
    if (ch === '\\') {
      escapeNext = true;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      i += 1;
      continue;
    }
    if (!inString) {
      if (ch === ']' && depth === 0) break;
      if (ch === '{') {
        if (depth === 0) objStart = i;
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0 && objStart !== -1) {
          const slice = source.slice(objStart, i + 1);
          try {
            const parsedObj = JSON.parse(slice) as Record<string, unknown>;
            results.push(parsedObj);
          } catch {
            // Skip incomplete or malformed inner object cleanly
          }
          objStart = -1;
        }
      }
    }
    i += 1;
  }

  return results;
}

function looksLikeRawJson(text: string): boolean {
  const trimmed = text.trim();
  return (
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    /^\s*```json/i.test(trimmed) ||
    (/"headline"\s*:|"reply"\s*:|"highlights"\s*:|"proposed_actions"\s*:/i.test(
      trimmed
    ))
  );
}

function normalizeTone(
  rawTone: unknown,
  labelHint = ''
): NonNullable<CopilotHighlightItem['tone']> {
  const t = String(rawTone ?? '').trim().toLowerCase();
  if (t === 'blue' || t === 'sky' || t === 'cyan') return 'blue';
  if (t === 'emerald' || t === 'green' || t === 'teal') return 'emerald';
  if (t === 'amber' || t === 'yellow' || t === 'orange') return 'amber';
  if (t === 'rose' || t === 'red' || t === 'pink') return 'rose';
  if (t === 'violet' || t === 'purple' || t === 'indigo') return 'violet';

  const hint = labelHint.toLowerCase();
  if (/(work|office|calendar)/.test(hint)) return 'blue';
  if (/(project|readymade|expertcivil|livfloor|startup)/.test(hint)) return 'emerald';
  if (/(personal|family|travel|home|trip)/.test(hint)) return 'amber';
  return 'violet';
}

function pickFirstString(
  obj: Record<string, unknown>,
  keys: string[]
): string {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  }
  return '';
}

function normalizeHighlights(raw: unknown): CopilotHighlightItem[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;

  const cleaned: CopilotHighlightItem[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (!text) continue;
      const parts = text.split(/\s+[—–-]\s+|\s*[·•|]\s*/).filter(Boolean);
      cleaned.push({
        label: 'Item',
        title: parts[0] ?? text,
        meta: parts.slice(1).join(' · '),
        tone: 'blue',
      });
      continue;
    }

    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const label =
        pickFirstString(rec, [
          'label',
          'zone',
          'category',
          'type',
          'tag',
          'section',
          'project',
          'status',
        ]) || 'Item';
      const title = pickFirstString(rec, [
        'title',
        'name',
        'item',
        'task',
        'event',
        'summary',
        'subject',
        'heading',
        'text',
      ]);
      const meta = pickFirstString(rec, [
        'meta',
        'details',
        'detail',
        'description',
        'subtitle',
        'info',
        'duration',
        'time',
        'dueDate',
        'due',
        'value',
        'amount',
      ]);

      if (!title && !meta) continue;

      const resolvedTitle = title || meta;
      const resolvedMeta = title ? meta : '';

      cleaned.push({
        label,
        title: resolvedTitle,
        meta: resolvedMeta,
        tone: normalizeTone(rec.tone ?? rec.color, `${label} ${resolvedTitle}`),
        view:
          typeof rec.view === 'string'
            ? (rec.view as ViewId)
            : undefined,
        proposedAction:
          rec.proposedAction && typeof rec.proposedAction === 'object'
            ? (rec.proposedAction as CopilotAction)
            : undefined,
      });
    }
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Safely parses Cadence Co-Pilot LLM output, handling markdown fences,
 * truncated streams, and partial JSON without ever exposing raw `{ ... }` JSON.
 */
export function parseCopilotResponse(rawText: string): ParsedCopilotPayload {
  const cleaned = stripMarkdownFences(rawText);
  if (!cleaned) {
    return {
      reply: 'Analyzing your cross-zone workspace...',
      wasSanitized: false,
    };
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonCandidate =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    const obj = JSON.parse(jsonCandidate) as {
      headline?: unknown;
      reply?: unknown;
      highlights?: unknown;
      proposed_actions?: unknown;
      actions?: unknown;
    };
    const headline =
      typeof obj.headline === 'string' && obj.headline.trim()
        ? obj.headline.trim()
        : undefined;
    const reply =
      typeof obj.reply === 'string' && obj.reply.trim()
        ? obj.reply.trim()
        : headline ?? 'Done — review the updated details below.';
    const highlights = normalizeHighlights(obj.highlights);
    const proposed_actions = Array.isArray(obj.proposed_actions)
      ? (obj.proposed_actions as CopilotAction[])
      : Array.isArray(obj.actions)
        ? (obj.actions as CopilotAction[])
        : undefined;

    return {
      headline,
      reply,
      highlights,
      proposed_actions,
      wasSanitized: false,
    };
  } catch {
    // Recovery mode for truncated / streamed / slightly malformed JSON
    const headline = extractStringField(cleaned, 'headline');
    const partialReply = extractStringField(cleaned, 'reply');
    const highlights =
      normalizeHighlights(
        extractBalancedObjectsInArray(cleaned, 'highlights')
      ) ?? [];
    const proposed = extractBalancedObjectsInArray(cleaned, 'proposed_actions');
    const legacyActions = extractBalancedObjectsInArray(cleaned, 'actions');
    const proposed_actions = (
      proposed.length > 0 ? proposed : legacyActions
    ) as unknown as CopilotAction[];

    if (
      headline ||
      partialReply ||
      highlights.length > 0 ||
      proposed_actions.length > 0
    ) {
      return {
        headline,
        reply:
          partialReply ??
          headline ??
          'Cross-zone summary prepared from your live workspace.',
        highlights: highlights.length > 0 ? highlights : undefined,
        proposed_actions:
          proposed_actions.length > 0 ? proposed_actions : undefined,
        wasSanitized: true,
      };
    }

    if (looksLikeRawJson(cleaned)) {
      const stripped = cleaned
        .replace(/[{}[\]"`]/g, ' ')
        .replace(/\b(headline|reply|highlights|proposed_actions|actions|label|title|meta|tone|view)\s*:/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      return {
        headline: 'Response Formatting Issue',
        reply:
          stripped.length > 16
            ? stripped.slice(0, 280)
            : 'Unable to parse structured response cleanly. Please retry or rephrase your prompt.',
        wasSanitized: true,
      };
    }

    return {
      reply: cleaned,
      wasSanitized: false,
    };
  }
}

/**
 * Splits a highlight `meta` string into a prominent primary metric value
 * (currency figure, duration, percentage, or count) and muted subtext.
 */
export function extractHighlightMetric(meta?: string): {
  value: string;
  subtext: string;
} {
  if (!meta) return { value: '', subtext: '' };
  const trimmed = meta.trim();
  if (!trimmed) return { value: '', subtext: '' };

  // Pattern 1: Bullet/pipe separated value + subtext e.g. "8.1 IMDb • Political Thriller"
  const dotParts = trimmed.split(/\s*[·•|]\s*/).filter(Boolean);
  if (dotParts.length > 1) {
    if (dotParts[0].length <= 20) {
      return {
        value: dotParts[0],
        subtext: dotParts.slice(1).join(' · '),
      };
    }
    return {
      value: '',
      subtext: dotParts.join(' · '),
    };
  }

  // Pattern 2: Leading currency/duration/number chunk e.g. "₹28,08,000 across 6 assets"
  const leadingMatch = trimmed.match(
    /^([+-]?(?:[₹$€]\s*[\d,]+(?:\.\d+)?(?:\/\w+)?|\d+(?:\.\d+)?(?:%|m|h|x)?))(?:\s+)(.+)$/i
  );
  if (leadingMatch) {
    return {
      value: leadingMatch[1].trim(),
      subtext: leadingMatch[2].trim(),
    };
  }

  // Pattern 3: Only promote short compact metrics/times/badges to the right-aligned `value` slot;
  // descriptive phrases go into `subtext` underneath the title to prevent wrapping collisions.
  const isCompactMetric =
    trimmed.length <= 20 &&
    (/^[₹$€+\-\d]/.test(trimmed) || trimmed.split(/\s+/).length <= 3);
  if (isCompactMetric) {
    return { value: trimmed, subtext: '' };
  }

  return { value: '', subtext: trimmed };
}

function inferDefaultSpaceId(txt: string): string | undefined {
  if (/(garden|watering|vermicompost|plant|balcony|seedling)/.test(txt)) {
    return 'space-gardening';
  }
  if (/(tenant|painting|repair|room repair|home & tenants)/.test(txt)) {
    return 'space-home-tenants';
  }
  if (/(movie|film|watchlist|wishlist|watch)/.test(txt)) {
    return 'space-wishlist-movies';
  }
  if (/(coorg|homestay|trips & travel)/.test(txt)) {
    return 'space-trips-travel';
  }
  return undefined;
}

export function resolveHighlightTarget(
  hl: CopilotHighlightItem,
  spaces?: CustomSpace[],
  spaceEntries?: SpaceEntry[]
): { view: ViewId; spaceId?: string } {
  const titleLower = (hl.title ?? '').trim().toLowerCase();
  const labelLower = (hl.label ?? '').trim().toLowerCase();
  const actionSpaceLower = (hl.proposedAction?.targetSpace ?? '')
    .trim()
    .toLowerCase();
  const txt = `${hl.label ?? ''} ${hl.title ?? ''} ${hl.meta ?? ''}`.toLowerCase();

  // 1. Exact/substring match against live Space Entries (e.g. "Gardening Watering & Feed Schedule")
  if (spaceEntries && spaceEntries.length > 0 && titleLower) {
    const matchedEntry =
      spaceEntries.find((e) => e.title.toLowerCase() === titleLower) ??
      spaceEntries.find(
        (e) =>
          titleLower.length >= 4 &&
          (e.title.toLowerCase().includes(titleLower) ||
            titleLower.includes(e.title.toLowerCase()))
      );
    if (matchedEntry) {
      return { view: 'spaces', spaceId: matchedEntry.spaceId };
    }
  }

  // 2. Match against live Space names (e.g. "Gardening", "Home & Tenants", "Groceries")
  if (spaces && spaces.length > 0) {
    const matchedSpace = spaces.find((sp) => {
      const spLower = sp.name.toLowerCase();
      return (
        spLower === labelLower ||
        spLower === titleLower ||
        spLower === actionSpaceLower ||
        (spLower.length >= 4 && txt.includes(spLower))
      );
    });
    if (matchedSpace) {
      return { view: 'spaces', spaceId: matchedSpace.id };
    }
  }

  if (hl.view) {
    return { view: hl.view, spaceId: hl.spaceId };
  }

  // 3. Space & Checklist keyword detection BEFORE calendar ("Schedule" in "Gardening Watering & Feed Schedule")
  const inferredSpaceId = inferDefaultSpaceId(txt);
  if (
    inferredSpaceId ||
    /(checklist|grocer|space\b)/.test(txt) ||
    Boolean(hl.proposedAction?.targetSpace)
  ) {
    return { view: 'spaces', spaceId: inferredSpaceId };
  }

  if (/(plot|land|property|asset|rent|valuation)/.test(txt)) {
    return { view: 'assets' };
  }
  if (/(invest|wallet|cashflow|expense|income|bill|groww|reserve|emergency|fund|₹|\$|€)/.test(txt)) {
    return { view: 'finance' };
  }
  if (/(trip|travel|family|couple|stay|hotel|train|flight)/.test(txt)) {
    return { view: 'life' };
  }
  if (/(calendar|meeting|call|event|conflict|slot|pm|am|\d{1,2}:\d{2}|schedule)/.test(txt)) {
    return { view: 'calendar' };
  }
  if (/(report|hour|analytic|on-time)/.test(txt)) {
    return { view: 'reports' };
  }
  if (/(note|memo)/.test(txt)) {
    return { view: 'notes' };
  }
  if (/(startup|venture|readymadefiles|expertcivil|livfloor|mrr)/.test(txt)) {
    return { view: 'startups' };
  }
  return { view: 'dashboard' };
}

export function inferViewFromHighlight(
  hl: CopilotHighlightItem,
  spaces?: CustomSpace[],
  spaceEntries?: SpaceEntry[]
): ViewId {
  return resolveHighlightTarget(hl, spaces, spaceEntries).view;
}
