export type DateRangePreset =
  | 'all'
  | 'today'
  | '7d'
  | '30d'
  | 'this_month'
  | 'this_year'
  | 'custom';

export interface DateRangeFilterValue {
  preset: DateRangePreset;
  from: string; // YYYY-MM-DD or ''
  to: string; // YYYY-MM-DD or ''
}

export const DEFAULT_DATE_RANGE: DateRangeFilterValue = {
  preset: 'all',
  from: '',
  to: '',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function extractYmd(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Exact date-only string YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // ISO timestamp -> convert to local calendar YYYY-MM-DD so Today matches local date
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalYmd(parsed);
    }
    return trimmed.slice(0, 10);
  }

  // Fallback general date parse (e.g., "Dec 12, 2026" or "12 Dec 2026")
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return toLocalYmd(parsed);
  }
  return null;
}

export function resolveDateRangeBounds(
  filter: DateRangeFilterValue
): { from: string; to: string } {
  const now = new Date();
  const today = toLocalYmd(now);

  switch (filter.preset) {
    case 'all':
      return { from: '', to: '' };
    case 'today':
      return { from: today, to: today };
    case '7d': {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      return { from: toLocalYmd(start), to: today };
    }
    case '30d': {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      return { from: toLocalYmd(start), to: today };
    }
    case 'this_month': {
      const start = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: start, to: toLocalYmd(lastDay) };
    }
    case 'this_year': {
      return {
        from: `${now.getFullYear()}-01-01`,
        to: `${now.getFullYear()}-12-31`,
      };
    }
    case 'custom': {
      const f = filter.from.trim();
      const t = filter.to.trim();
      if (f && t && f > t) {
        return { from: t, to: f };
      }
      return { from: f, to: t };
    }
  }
}

export function isDateFilterActive(filter: DateRangeFilterValue): boolean {
  if (filter.preset === 'all') return false;
  if (filter.preset === 'custom') {
    return Boolean(filter.from.trim() || filter.to.trim());
  }
  return true;
}

export function isDateInRange(
  rawDate: string | undefined,
  filter: DateRangeFilterValue
): boolean {
  const bounds = resolveDateRangeBounds(filter);
  if (!bounds.from && !bounds.to) return true;

  const ymd = extractYmd(rawDate);
  if (!ymd) return false;

  if (bounds.from && ymd < bounds.from) return false;
  if (bounds.to && ymd > bounds.to) return false;
  return true;
}

export function isAnyDateInRange(
  candidates: Array<string | undefined>,
  filter: DateRangeFilterValue
): boolean {
  const bounds = resolveDateRangeBounds(filter);
  if (!bounds.from && !bounds.to) return true;
  return candidates.some((c) => isDateInRange(c, filter));
}

function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: y !== new Date().getFullYear() ? '2-digit' : undefined,
  });
}

export function formatDateFilterSummary(
  filter: DateRangeFilterValue
): string {
  switch (filter.preset) {
    case 'all':
      return 'All Dates';
    case 'today':
      return 'Today';
    case '7d':
      return 'Last 7d';
    case '30d':
      return 'Last 30d';
    case 'this_month':
      return 'This Month';
    case 'this_year':
      return 'This Year';
    case 'custom': {
      const { from, to } = resolveDateRangeBounds(filter);
      if (from && to) return `${shortDate(from)} – ${shortDate(to)}`;
      if (from) return `From ${shortDate(from)}`;
      if (to) return `Until ${shortDate(to)}`;
      return 'Custom Date';
    }
  }
}
