import React, { useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from '../utils/googleCalendarSync';
import { getDriveFolderUrl } from '../utils/googleDriveSync';
import { selectRemindersForZone } from '../utils/zoneFirewall';
import { Modal } from './Modal';

interface GoogleCalendarModalProps {
  open: boolean;
  onClose: () => void;
}

const NOTIFY_MINUTE_OPTIONS = [
  { value: 0, label: 'At event time (0m)' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

export function GoogleCalendarModal({ open, onClose }: GoogleCalendarModalProps) {
  const {
    state,
    googleAccessToken,
    setGoogleAccessToken,
    updateGoogleCalendarConfig,
    connectGoogleCalendarOAuth,
    fetchGoogleCalendarNow,
    importIcsEventsText,
    syncAllPendingNotificationsToGoogle,
    syncLocalFilesToDrive,
    pendingCalendarSyncCount,
    flushPendingCalendarSync,
    registerCalendarPushWatch,
  } = useCadence();

  const cfg = state.googleCalendarConfig ?? {
    calendarId: 'primary',
    autoPushWithNotification: true,
    defaultNotifyMinutes: 15,
    defaultNotifyMethod: 'popup' as const,
    browserNotificationsEnabled: false,
  };

  const [manualToken, setManualToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const icsFileRef = useRef<HTMLInputElement>(null);

  const pendingPushCount = selectRemindersForZone(
    state.calendarReminders,
    state.activeZone,
    state.partnerMode
  ).filter((r) => !r.syncedToGoogle || !r.googleEventId).length;

  const handleOAuthConnect = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await connectGoogleCalendarOAuth();
    setBusy(false);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: 'Connected to Google Calendar. Ready to fetch events and send notifications.',
      });
    } else {
      setStatusMsg({
        ok: false,
        text: res.error || 'Could not connect to Google Calendar.',
      });
    }
  };

  const handleFetchNow = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await fetchGoogleCalendarNow();
    setBusy(false);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: `Synced Google Calendar: ${res.imported} added, ${res.updated} updated.`,
      });
    } else {
      setStatusMsg({
        ok: false,
        text: res.error || 'Could not fetch events.',
      });
    }
  };

  const handlePushAll = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await syncAllPendingNotificationsToGoogle();
    setBusy(false);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: `Sent ${res.pushed} event(s) with notifications to Google Calendar.`,
      });
    } else {
      setStatusMsg({
        ok: false,
        text: res.error || 'Could not push events.',
      });
    }
  };

  const handleSyncDriveFiles = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await syncLocalFilesToDrive();
    setBusy(false);
    setStatusMsg({
      ok: res.ok,
      text: res.error
        ? res.error
        : res.uploaded > 0
          ? `Uploaded ${res.uploaded} file(s) to Google Drive (VeeOS Files).`
          : 'All local Vault & Note files are already synced to Google Drive.',
    });
  };

  const handleIcsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const { imported } = importIcsEventsText(content);
      setStatusMsg({
        ok: true,
        text: `Imported ${imported} event(s) from ${file.name}.`,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleToggleBrowserAlerts = async () => {
    if (cfg.browserNotificationsEnabled) {
      updateGoogleCalendarConfig({ browserNotificationsEnabled: false });
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      updateGoogleCalendarConfig({ browserNotificationsEnabled: true });
      sendBrowserNotification(
        'VeeOS Notifications Enabled',
        'You will get alerts before your scheduled events.'
      );
      setStatusMsg({ ok: true, text: 'Browser notifications enabled.' });
    } else {
      setStatusMsg({
        ok: false,
        text: 'Please allow notifications in your browser address bar.',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Google Calendar & Notifications"
      subtitle="Fetch events from Google Calendar and send native popup/email notifications directly."
      accentColor="#4F46E5"
      maxWidthClass="max-w-xl"
    >
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        {statusMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-[12px] font-medium ${
              statusMsg.ok
                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Section 1: Live Google Account Sync */}
        <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-[#111827]">
                1. Connect Google Calendar &amp; Drive API
              </div>
              <p className="text-[11.5px] text-[#6B7280]">
                Sync Calendar events/reminders and back up Vault &amp; Note files to Google Drive (VeeOS Files).
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                googleAccessToken
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#F3F4F6] text-[#6B7280]'
              }`}
            >
              {googleAccessToken ? 'Connected' : 'Not Connected'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#374151]">
                Google OAuth Client ID
              </label>
              <input
                type="text"
                value={cfg.clientId ?? ''}
                onChange={(e) =>
                  updateGoogleCalendarConfig({ clientId: e.target.value })
                }
                placeholder="123456789-xxxx.apps.googleusercontent.com"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] text-[#111827] focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#374151]">
                Calendar ID
              </label>
              <input
                type="text"
                value={cfg.calendarId}
                onChange={(e) =>
                  updateGoogleCalendarConfig({
                    calendarId: e.target.value || 'primary',
                  })
                }
                placeholder="primary"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] text-[#111827]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleOAuthConnect()}
              className="rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#4338CA] disabled:opacity-50"
            >
              {googleAccessToken ? 'Reconnect Google' : 'Sign In with Google'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleFetchNow()}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
            >
              Fetch Events Now
            </button>

            <button
              type="button"
              disabled={busy || !googleAccessToken || pendingPushCount === 0}
              onClick={() => void handlePushAll()}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
            >
              Send Notifications ({pendingPushCount})
            </button>

            <button
              type="button"
              disabled={busy || !googleAccessToken}
              onClick={() => void handleSyncDriveFiles()}
              className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-[12px] font-medium text-[#4338CA] hover:bg-[#E0E7FF] disabled:opacity-50"
            >
              Sync Files to Drive
            </button>

            {cfg.driveFolderId && (
              <a
                href={getDriveFolderUrl(cfg.driveFolderId)}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4F46E5] hover:bg-[#EEF2FF]"
              >
                Open Drive Folder ↗
              </a>
            )}

            {googleAccessToken && (
              <button
                type="button"
                onClick={() => setGoogleAccessToken(null)}
                className="text-[11px] font-medium text-[#6B7280] hover:text-red-600"
              >
                Disconnect
              </button>
            )}
          </div>

          {/* Optional 1-Time Permanent Zero-Popup Refresh Worker */}
          <details className="pt-1 text-[11.5px]">
            <summary className="flex cursor-pointer items-center justify-between font-medium text-[#4F46E5]">
              <span>1-Time Permanent Sync Setup (Zero Popups Across PCs)</span>
              {cfg.oauthRefreshToken && (
                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                  Refresh Token Saved
                </span>
              )}
            </summary>
            <div className="mt-2 space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3">
              <p className="text-[11px] leading-relaxed text-[#6B7280]">
                Deploy <code className="rounded bg-[#F3F4F6] px-1">cloudflare/google-oauth-worker.js</code> on Cloudflare Workers with <code className="rounded bg-[#F3F4F6] px-1">GOOGLE_CLIENT_ID</code> &amp; <code className="rounded bg-[#F3F4F6] px-1">GOOGLE_CLIENT_SECRET</code>, paste its URL below, and click <strong>Sign In with Google</strong> once. After that, tokens refresh silently forever on every PC with zero popups.
              </p>
              <input
                type="url"
                value={cfg.oauthProxyUrl ?? ''}
                onChange={(e) =>
                  updateGoogleCalendarConfig({ oauthProxyUrl: e.target.value })
                }
                placeholder="https://veeos-google-oauth.your-name.workers.dev"
                className="w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFC] px-2.5 py-1.5 text-[12px] text-[#111827] focus:border-[#4F46E5] focus:outline-none"
              />
              {cfg.oauthRefreshToken && (
                <div className="flex items-center justify-between text-[11px] text-[#059669]">
                  <span>Permanent refresh token stored in your database.</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateGoogleCalendarConfig({ oauthRefreshToken: undefined })
                    }
                    className="font-medium text-[#6B7280] hover:text-red-600"
                  >
                    Clear Token
                  </button>
                </div>
              )}
            </div>
          </details>

          {/* Workspace-to-Calendar Mapping & Two-Way Push Channel */}
          <details className="pt-1 text-[11.5px]">
            <summary className="flex cursor-pointer items-center justify-between font-medium text-[#4F46E5]">
              <span>Workspace Calendars &amp; Push Notifications</span>
              {pendingCalendarSyncCount > 0 && (
                <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                  {pendingCalendarSyncCount} queued
                </span>
              )}
            </summary>
            <div className="mt-2 space-y-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3">
              <p className="text-[11px] text-[#6B7280]">
                Map each workspace to a dedicated Google Calendar ID (or leave blank to use <code className="rounded bg-[#F3F4F6] px-1">primary</code> with color coding &amp; <code className="rounded bg-[#F3F4F6] px-1">[Zone]</code> prefixes).
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['Work', 'Projects', 'Personal'] as const).map((z) => (
                  <label key={z} className="text-[11px] font-medium text-[#374151]">
                    {z} Calendar ID
                    <input
                      type="text"
                      value={cfg.workspaceCalendarMap?.[z] ?? ''}
                      onChange={(e) =>
                        updateGoogleCalendarConfig({
                          workspaceCalendarMap: {
                            ...(cfg.workspaceCalendarMap ?? {}),
                            [z]: e.target.value,
                          },
                        })
                      }
                      placeholder={cfg.calendarId || 'primary'}
                      className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFC] px-2 py-1 text-[11.5px] text-[#111827]"
                    />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="url"
                  value={cfg.webhookUrl ?? ''}
                  onChange={(e) =>
                    updateGoogleCalendarConfig({ webhookUrl: e.target.value })
                  }
                  placeholder="Optional HTTPS webhook URL for events.watch push"
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFC] px-2.5 py-1 text-[11.5px] text-[#111827]"
                />
                <button
                  type="button"
                  disabled={busy || !googleAccessToken || !(cfg.webhookUrl ?? '').trim()}
                  onClick={async () => {
                    setBusy(true);
                    const res = await registerCalendarPushWatch(cfg.webhookUrl ?? '');
                    setBusy(false);
                    setStatusMsg({
                      ok: res.ok,
                      text: res.ok
                        ? `Registered Google Calendar push watch (${res.resourceId}).`
                        : res.error || 'Watch registration failed.',
                    });
                  }}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
                >
                  Enable Push Watch
                </button>
                {pendingCalendarSyncCount > 0 && googleAccessToken && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      const res = await flushPendingCalendarSync();
                      setBusy(false);
                      setStatusMsg({
                        ok: res.ok,
                        text: `Flushed ${res.flushed} queued calendar update(s).`,
                      });
                    }}
                    className="rounded-lg bg-[#059669] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#047857]"
                  >
                    Flush Queued ({pendingCalendarSyncCount})
                  </button>
                )}
              </div>
            </div>
          </details>

          {/* Optional Direct Access Token for quick testing */}
          <details className="pt-1 text-[11.5px]">
            <summary className="cursor-pointer font-medium text-[#4F46E5]">
              Or paste a temporary Google Access Token directly
            </summary>
            <div className="mt-2 flex gap-2">
              <input
                type="password"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="ya29.a0..."
                className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!manualToken.trim()) return;
                  setGoogleAccessToken(manualToken.trim(), 3500);
                  setManualToken('');
                  setStatusMsg({
                    ok: true,
                    text: 'Access token saved for this session. Click Fetch Events Now.',
                  });
                }}
                className="rounded-lg bg-[#111827] px-3 py-1.5 text-[11.5px] font-medium text-white"
              >
                Use Token
              </button>
            </div>
          </details>
        </div>

        {/* Section 2: Notification Rules */}
        <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-[13px] font-semibold text-[#111827]">
            2. Google Notification Defaults
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-[#374151]">
                Notify Before Event
              </label>
              <select
                value={cfg.defaultNotifyMinutes}
                onChange={(e) =>
                  updateGoogleCalendarConfig({
                    defaultNotifyMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[12px]"
              >
                {NOTIFY_MINUTE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#374151]">
                Google Alert Type
              </label>
              <select
                value={cfg.defaultNotifyMethod}
                onChange={(e) =>
                  updateGoogleCalendarConfig({
                    defaultNotifyMethod: e.target.value as
                      | 'popup'
                      | 'email'
                      | 'both',
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[12px]"
              >
                <option value="popup">Popup Notification (Phone &amp; Web)</option>
                <option value="email">Email Notification</option>
                <option value="both">Popup + Email</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-[12px] text-[#374151]">
            <input
              type="checkbox"
              checked={cfg.autoPushWithNotification}
              onChange={(e) =>
                updateGoogleCalendarConfig({
                  autoPushWithNotification: e.target.checked,
                })
              }
              className="accent-[#4F46E5]"
            />
            Automatically send new VeeOS events + notifications to Google Calendar when connected
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5">
            <div className="text-[11.5px] text-[#6B7280]">
              Desktop browser alerts:{' '}
              <strong className="text-[#111827]">
                {cfg.browserNotificationsEnabled ? 'Enabled' : 'Off'}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleBrowserAlerts()}
                className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                {cfg.browserNotificationsEnabled
                  ? 'Turn Off Desktop Alerts'
                  : 'Enable Desktop Alerts'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const perm = await requestBrowserNotificationPermission();
                  if (perm === 'granted') {
                    sendBrowserNotification(
                      'VeeOS Reminder Test',
                      'Your Google & local notifications are working.'
                    );
                    setStatusMsg({
                      ok: true,
                      text: 'Test notification sent.',
                    });
                  } else {
                    setStatusMsg({
                      ok: false,
                      text: 'Browser notifications blocked or unsupported.',
                    });
                  }
                }}
                className="rounded-lg bg-[#F3F4F6] px-2.5 py-1 text-[11.5px] font-medium text-[#374151] hover:bg-[#E5E7EB]"
              >
                Test Alert
              </button>
            </div>
          </div>
        </div>

        {/* Section 3: .ics Feed / File Import */}
        <div className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-[13px] font-semibold text-[#111827]">
            3. Import via iCal (.ics) Feed or File
          </div>
          <p className="text-[11.5px] text-[#6B7280]">
            Paste a public `.ics` URL or upload an exported Google Calendar `.ics` file without OAuth setup.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={cfg.icsFeedUrl ?? ''}
              onChange={(e) =>
                updateGoogleCalendarConfig({ icsFeedUrl: e.target.value })
              }
              placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
              className="min-w-[200px] flex-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[12px]"
            />
            <button
              type="button"
              onClick={() => icsFileRef.current?.click()}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
            >
              Upload .ics File
            </button>
            <input
              ref={icsFileRef}
              type="file"
              accept=".ics,text/calendar"
              onChange={handleIcsUpload}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
