/**
 * Formats a 24-hour "HH:MM" time string into 12-hour "h:mm AM/PM" format.
 * Leaves already formatted AM/PM strings untouched.
 */
export function formatTime12h(timeStr?: string | null): string {
  if (!timeStr) return '';
  const trimmed = timeStr.trim();
  if (!trimmed) return '';
  if (/[ap]\.?m\.?/i.test(trimmed)) {
    return trimmed;
  }
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (!match) return trimmed;
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    Number.isNaN(rawHour) ||
    Number.isNaN(minute) ||
    rawHour < 0 ||
    rawHour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return trimmed;
  }
  const period = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

/**
 * Formats a start/end time pair into "h:mm AM/PM to h:mm AM/PM".
 */
export function formatTimeRange12h(
  startTime?: string | null,
  endTime?: string | null
): string {
  const start = formatTime12h(startTime);
  const end = formatTime12h(endTime);
  if (start && end) return `${start} to ${end}`;
  return start || end || '';
}

/**
 * Replaces 24-hour HH:MM tokens and dash range separators inside arbitrary
 * display strings (e.g. "16:30–16:45" -> "4:30 PM to 4:45 PM").
 */
export function formatTimeRangeText12h(text: string): string {
  if (!text) return text;
  const converted = text.replace(
    /\b(\d{1,2}):(\d{2})\b(?:\s*(AM|PM|am|pm))?/g,
    (full, h, m, mer) => {
      if (mer) return full;
      return formatTime12h(`${h}:${m}`);
    }
  );
  return converted.replace(
    /(\d{1,2}:\d{2}\s*(?:AM|PM))\s*[–—-]\s*(\d{1,2}:\d{2}\s*(?:AM|PM))/gi,
    '$1 to $2'
  );
}
