import type { CalendarReminder } from '../types/cadence';

export interface GoogleTokenResult {
  accessToken: string;
  expiresInSec: number;
}

interface GoogleEventDateTime {
  date?: string;
  dateTime?: string;
}

interface GoogleEventReminderOverride {
  method?: 'popup' | 'email';
  minutes?: number;
}

interface GoogleCalendarApiEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: GoogleEventDateTime;
  end?: GoogleEventDateTime;
  attendees?: { displayName?: string; email?: string }[];
  reminders?: {
    useDefault?: boolean;
    overrides?: GoogleEventReminderOverride[];
  };
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleCodeClient {
  requestCode: () => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    }) => void;
  }) => GoogleTokenClient;
  initCodeClient?: (config: {
    client_id: string;
    scope: string;
    ux_mode?: 'popup' | 'redirect';
    access_type?: string;
    prompt?: string;
    callback: (resp: {
      code?: string;
      error?: string;
      error_description?: string;
    }) => void;
  }) => GoogleCodeClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/drive.file',
].join(' ');

let gisPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisPromise) return gisPromise;

  gisPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () =>
        reject(new Error('Failed to load Google Sign-In script.'))
      );
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisPromise = null;
      reject(new Error('Could not load Google Sign-In script. Check internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gisPromise;
}

export async function requestGoogleAccessToken(
  clientId: string,
  scopes: string = GOOGLE_OAUTH_SCOPES,
  silent = false
): Promise<GoogleTokenResult> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Enter your Google OAuth Client ID first.');
  }
  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Sign-In library did not initialize.');
  }

  return new Promise<GoogleTokenResult>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: scopes,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Google sign-in cancelled.'
            )
          );
          return;
        }
        resolve({
          accessToken: resp.access_token,
          expiresInSec: Number(resp.expires_in) || 3500,
        });
      },
    });
    tokenClient.requestAccessToken({ prompt: silent ? '' : 'consent' });
  });
}

export async function requestGoogleAuthCode(
  clientId: string,
  scopes: string = GOOGLE_OAUTH_SCOPES
): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Enter your Google OAuth Client ID first.');
  }
  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  const initCodeClient = oauth2?.initCodeClient;
  if (!initCodeClient) {
    throw new Error('Google Code Client did not initialize.');
  }

  return new Promise<string>((resolve, reject) => {
    const codeClient = initCodeClient({
      client_id: trimmed,
      scope: scopes,
      ux_mode: 'popup',
      access_type: 'offline',
      prompt: 'consent',
      callback: (resp) => {
        if (resp.error || !resp.code) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Google sign-in cancelled.'
            )
          );
          return;
        }
        resolve(resp.code);
      },
    });
    codeClient.requestCode();
  });
}

export async function exchangeGoogleAuthCodeViaProxy(
  proxyUrl: string,
  code: string
): Promise<{
  accessToken: string;
  expiresInSec: number;
  refreshToken?: string;
}> {
  const cleanUrl = proxyUrl.trim().replace(/\/+$/, '');
  const resp = await fetch(`${cleanUrl}/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirect_uri: 'postmessage' }),
  });
  const data = (await resp.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  } | null;
  if (!resp.ok || !data?.access_token) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        `Token exchange failed (HTTP ${resp.status})`
    );
  }
  return {
    accessToken: data.access_token,
    expiresInSec: Number(data.expires_in) || 3500,
    refreshToken: data.refresh_token,
  };
}

export async function refreshGoogleAccessTokenViaProxy(
  proxyUrl: string,
  refreshToken: string
): Promise<{ accessToken: string; expiresInSec: number }> {
  const cleanUrl = proxyUrl.trim().replace(/\/+$/, '');
  const resp = await fetch(`${cleanUrl}/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const data = (await resp.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  } | null;
  if (!resp.ok || !data?.access_token) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        `Token refresh failed (HTTP ${resp.status})`
    );
  }
  return {
    accessToken: data.access_token,
    expiresInSec: Number(data.expires_in) || 3500,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toLocalHHMM(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function classifyCategory(
  summary: string,
  description?: string
): CalendarReminder['category'] {
  const text = `${summary} ${description ?? ''}`.toLowerCase();
  if (
    /\b(bill|emi|sip|tax|rent|insurance|credit card|bank|groww|invest|salary)\b/.test(
      text
    )
  ) {
    return 'Finance & Bills';
  }
  if (
    /\b(standup|sync|review|office|client|vp|sprint|sla|ops|meeting|deployment)\b/.test(
      text
    )
  ) {
    return 'Job';
  }
  if (
    /\b(readymadefiles|expertcivil|livfloor|startup|mvp|launch|seo|design)\b/.test(
      text
    )
  ) {
    return 'Startup';
  }
  return 'Couple & Personal';
}

export async function fetchGoogleCalendarEvents(opts: {
  accessToken: string;
  calendarId?: string;
  timeMinIso?: string;
  timeMaxIso?: string;
}): Promise<Omit<CalendarReminder, 'id'>[]> {
  const calId = encodeURIComponent((opts.calendarId || 'primary').trim());
  const now = new Date();
  const min =
    opts.timeMinIso ??
    new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
  const max =
    opts.timeMaxIso ??
    new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59).toISOString();

  const url = new URL(
    `https://www.googleapis.com/calendar/v3/calendars/${calId}/events`
  );
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('maxResults', '100');
  url.searchParams.set('timeMin', min);
  url.searchParams.set('timeMax', max);

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${opts.accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new Error(
        'Google Calendar token expired or unauthorized. Reconnect Google Calendar.'
      );
    }
    throw new Error(
      `Google Calendar fetch failed (${res.status}): ${errText.slice(0, 140)}`
    );
  }

  const data = (await res.json()) as { items?: GoogleCalendarApiEvent[] };
  const items = data.items ?? [];

  return items
    .filter((ev) => ev.status !== 'cancelled' && ev.summary)
    .map((ev) => {
      let dateStr = toLocalIsoDate(new Date());
      let startTime = '09:00';
      let endTime = '10:00';

      if (ev.start?.dateTime) {
        const s = new Date(ev.start.dateTime);
        if (!Number.isNaN(s.getTime())) {
          dateStr = toLocalIsoDate(s);
          startTime = toLocalHHMM(s);
        }
        if (ev.end?.dateTime) {
          const e = new Date(ev.end.dateTime);
          if (!Number.isNaN(e.getTime())) {
            endTime = toLocalHHMM(e);
          }
        }
      } else if (ev.start?.date) {
        dateStr = ev.start.date;
        startTime = '09:00';
        endTime = '10:00';
      }

      const overrides = ev.reminders?.overrides ?? [];
      const firstOverride = overrides[0];
      const hasEmail = overrides.some((o) => o.method === 'email');
      const hasPopup = overrides.some((o) => o.method === 'popup');
      const notifyMethod: CalendarReminder['notifyMethod'] =
        overrides.length === 0
          ? ev.reminders?.useDefault === false
            ? 'none'
            : 'popup'
          : hasEmail && hasPopup
            ? 'both'
            : hasEmail
              ? 'email'
              : 'popup';

      return {
        title: ev.summary || 'Google Event',
        date: dateStr,
        time: startTime,
        endTime,
        location: ev.location || undefined,
        notes: ev.description || undefined,
        participants: ev.attendees
          ?.map((a) => a.displayName || a.email || '')
          .filter(Boolean)
          .slice(0, 6),
        category: classifyCategory(ev.summary || '', ev.description),
        syncedToGoogle: true,
        googleEventId: ev.id,
        notifyMinutesBefore:
          typeof firstOverride?.minutes === 'number'
            ? firstOverride.minutes
            : 15,
        notifyMethod,
      };
    });
}

function buildReminderOverrides(
  minutesBefore = 15,
  method: CalendarReminder['notifyMethod'] = 'popup'
): GoogleEventReminderOverride[] {
  if (method === 'none') return [];
  const mins = Math.max(0, Math.min(40320, minutesBefore));
  if (method === 'both') {
    return [
      { method: 'popup', minutes: mins },
      { method: 'email', minutes: mins },
    ];
  }
  return [{ method, minutes: mins }];
}

function toRfc3339Local(dateIso: string, hhmm: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hh, mm] = (hhmm || '09:00').split(':').map(Number);
  const local = new Date(
    y || 2026,
    (m || 1) - 1,
    d || 1,
    hh || 9,
    mm || 0,
    0
  );
  const offsetMin = -local.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMin);
  const offH = pad2(Math.floor(absOffset / 60));
  const offM = pad2(absOffset % 60);
  return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())}T${pad2(local.getHours())}:${pad2(local.getMinutes())}:00${sign}${offH}:${offM}`;
}

export async function pushEventToGoogleCalendar(opts: {
  accessToken: string;
  calendarId?: string;
  reminder: CalendarReminder;
}): Promise<{ googleEventId: string }> {
  const calId = encodeURIComponent((opts.calendarId || 'primary').trim());
  const r = opts.reminder;
  const startIso = toRfc3339Local(r.date, r.time || '09:00');
  const endHm =
    r.endTime ||
    (() => {
      const [h, m] = (r.time || '09:00').split(':').map(Number);
      const nextH = Math.min(23, (h || 9) + 1);
      return `${pad2(nextH)}:${pad2(m || 0)}`;
    })();
  const endIso = toRfc3339Local(r.date, endHm);

  const overrides = buildReminderOverrides(
    r.notifyMinutesBefore ?? 15,
    r.notifyMethod ?? 'popup'
  );

  const body = {
    summary: r.title,
    location: r.location,
    description:
      r.notes ||
      `Scheduled in VeeOS (${r.category})${r.participants?.length ? ` · With: ${r.participants.join(', ')}` : ''}`,
    start: {
      dateTime: startIso,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    },
    end: {
      dateTime: endIso,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    },
    reminders: {
      useDefault: false,
      overrides,
    },
  };

  const isUpdate = Boolean(r.googleEventId);
  const endpoint = isUpdate
    ? `https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(r.googleEventId!)}`
    : `https://www.googleapis.com/calendar/v3/calendars/${calId}/events`;

  const res = await fetch(endpoint, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${opts.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new Error('Google token expired. Reconnect Google Calendar.');
    }
    throw new Error(
      `Failed to send to Google Calendar (${res.status}): ${errText.slice(0, 140)}`
    );
  }

  const created = (await res.json()) as { id: string };
  return { googleEventId: created.id };
}

function parseIcsDateTime(raw: string): { date: string; time: string } | null {
  const clean = raw.trim().replace(/^.*:/, '');
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(
    clean
  );
  if (!match) return null;
  const [, y, m, d, hh, mm, ss, z] = match;
  if (z === 'Z' && hh && mm) {
    const utcDate = new Date(
      Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss || 0))
    );
    return { date: toLocalIsoDate(utcDate), time: toLocalHHMM(utcDate) };
  }
  return {
    date: `${y}-${m}-${d}`,
    time: hh && mm ? `${hh}:${mm}` : '09:00',
  };
}

export function parseIcsEvents(icsText: string): Omit<CalendarReminder, 'id'>[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const results: Omit<CalendarReminder, 'id'>[] = [];

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] ?? '';
    const getProp = (name: string): string | undefined => {
      const re = new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, 'im');
      const m = re.exec(body);
      return m ? m[1].replace(/\\n/g, '\n').replace(/\\,/g, ',').trim() : undefined;
    };

    const summary = getProp('SUMMARY');
    const dtStartRaw = getProp('DTSTART');
    if (!summary || !dtStartRaw) continue;
    const start = parseIcsDateTime(dtStartRaw);
    if (!start) continue;

    const dtEndRaw = getProp('DTEND');
    const end = dtEndRaw ? parseIcsDateTime(dtEndRaw) : null;
    const uid = getProp('UID');
    const location = getProp('LOCATION');
    const description = getProp('DESCRIPTION');

    results.push({
      title: summary,
      date: start.date,
      time: start.time,
      endTime: end?.time,
      location: location || undefined,
      notes: description || undefined,
      category: classifyCategory(summary, description),
      syncedToGoogle: true,
      googleEventId: uid,
      notifyMinutesBefore: 15,
      notifyMethod: 'popup',
    });
  }

  return results;
}

export async function fetchIcsFromUrl(
  url: string
): Promise<Omit<CalendarReminder, 'id'>[]> {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new Error('Enter a valid .ics URL.');
  }
  const res = await fetch(trimmed);
  if (!res.ok) {
    throw new Error(`Could not fetch iCal feed (HTTP ${res.status}).`);
  }
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new Error('URL did not return valid iCalendar (.ics) data.');
  }
  return parseIcsEvents(text);
}

export async function requestBrowserNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  const perm = await Notification.requestPermission();
  return perm;
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }
  try {
    new Notification(title, { body, tag: `cadence-${title}` });
    return true;
  } catch {
    return false;
  }
}
