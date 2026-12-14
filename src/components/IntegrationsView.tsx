import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';
import type { AssetClass, CalendarReminder } from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { selectRemindersForZone } from '../utils/zoneFirewall';
import { formatTime12h } from '../utils/timeFormat';
import { BrandLogo } from './BrandLogo';
import { GoogleCalendarModal } from './GoogleCalendarModal';
import { Modal } from './Modal';

function buildGoogleCalendarUrl(r: CalendarReminder): string {
  const cleanDate = r.date.replace(/-/g, '');
  const cleanTime = r.time.replace(':', '') + '00';
  const start = `${cleanDate}T${cleanTime}`;
  const endHour = String(
    Math.min(23, Number(r.time.split(':')[0] || 9) + 1)
  ).padStart(2, '0');
  const endMin = r.time.split(':')[1] || '00';
  const end = `${cleanDate}T${endHour}${endMin}00`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: r.title,
    dates: `${start}/${end}`,
    details: `Synced from VeeOS Life OS (${r.category})`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function IntegrationsView({
  onOpenCloudSync,
}: {
  onOpenCloudSync?: () => void;
}) {
  const { user } = useAuth();
  const {
    state,
    cloudSyncStatus,
    googleAccessToken,
    fetchGoogleCalendarNow,
    pushReminderToGoogle,
    syncAllPendingNotificationsToGoogle,
    setGeminiApiKey,
    addCalendarReminder,
    toggleReminderGoogleSync,
    deleteCalendarReminder,
    syncIntegration,
    disconnectIntegration,
    importGrowwHoldings,
    addTransaction,
  } = useCadence();

  const [reminderModal, setReminderModal] = useState(false);
  const [gcalModal, setGcalModal] = useState(false);
  const [growwModal, setGrowwModal] = useState(false);
  const [aiModal, setAiModal] = useState(false);
  const [upiModal, setUpiModal] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [gcalBusy, setGcalBusy] = useState(false);
  const [reminderDateFilter, setReminderDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const zoneReminders = useMemo(
    () =>
      selectRemindersForZone(
        state.calendarReminders,
        state.activeZone,
        state.partnerMode
      ),
    [state.calendarReminders, state.activeZone, state.partnerMode]
  );

  const visibleReminders = useMemo(
    () =>
      zoneReminders.filter((r) =>
        isDateInRange(r.date, reminderDateFilter)
      ),
    [zoneReminders, reminderDateFilter]
  );

  // Reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState('2026-12-16');
  const [remTime, setRemTime] = useState('18:00');
  const [remCategory, setRemCategory] =
    useState<CalendarReminder['category']>('Couple & Personal');
  const [remNotifyMinutes, setRemNotifyMinutes] = useState<number>(
    state.googleCalendarConfig?.defaultNotifyMinutes ?? 15
  );
  const [remNotifyMethod, setRemNotifyMethod] = useState<
    NonNullable<CalendarReminder['notifyMethod']>
  >(state.googleCalendarConfig?.defaultNotifyMethod ?? 'popup');

  // Groww paste/CSV import
  const [growwText, setGrowwText] = useState(
    'Parag Parikh Flexi Cap Direct, Equity / Index, 180000, 214000\nHDFC Mid-Cap Opportunities, Equity / Index, 120000, 142000'
  );

  // Gemini Key
  const [apiKeyInput, setApiKeyInput] = useState(state.geminiApiKey ?? '');

  // UPI CSV paste
  const [upiText, setUpiText] = useState(
    'Swiggy Couple Dinner, Expense, 1850\nZerodha / Groww SIP, Expense, 15000'
  );

  const notify = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(null), 3500);
  };

  const handleExportIcs = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//VeeOS Life OS//EN',
    ];
    zoneReminders.forEach((r) => {
      const dt = r.date.replace(/-/g, '');
      const tm = r.time.replace(':', '') + '00';
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${r.id}@cadence-os`);
      lines.push(`DTSTART:${dt}T${tm}`);
      lines.push(`SUMMARY:${r.title}`);
      lines.push(`DESCRIPTION:Category: ${r.category}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cadence-google-calendar-sync.ics';
    a.click();
    URL.revokeObjectURL(url);
    syncIntegration('int-gcal');
    notify('Exported .ics file — open it to import into Google Calendar.');
  };

  const handleGrowwImport = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = growwText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = lines.map((line) => {
      const parts = line.split(',').map((p) => p.trim());
      return {
        name: parts[0] || 'Groww Holding',
        assetClass: (parts[1] as AssetClass) || 'Equity / Index',
        investedAmount: Number(parts[2]) || 0,
        currentValue: Number(parts[3]) || Number(parts[2]) || 0,
        notes: 'Imported from Groww',
      };
    });

    importGrowwHoldings(parsed);
    syncIntegration('int-groww', `Synced ${parsed.length} Groww holdings`);
    setGrowwModal(false);
    notify(`Synced ${parsed.length} Groww holdings into Finance & Invest.`);
  };

  const handleUpiImport = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = upiText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let count = 0;
    lines.forEach((line) => {
      const [title, typeRaw, amtRaw] = line.split(',').map((p) => p.trim());
      const amt = Number(amtRaw);
      if (title && amt > 0) {
        addTransaction({
          title,
          type: typeRaw?.toLowerCase() === 'income' ? 'Income' : 'Expense',
          category: 'UPI / Imported',
          amount: amt,
          date: new Date().toISOString().slice(0, 10),
          recurring: false,
        });
        count += 1;
      }
    });
    syncIntegration('int-upi', `Imported ${count} entries`);
    setUpiModal(false);
    notify(`Imported ${count} transactions into Cashflow Ledger.`);
  };

  const handleSaveReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    addCalendarReminder({
      title: remTitle,
      date: remDate,
      time: remTime,
      category: remCategory,
      syncedToGoogle: false,
      notifyMinutesBefore: remNotifyMinutes,
      notifyMethod: remNotifyMethod,
    });
    setRemTitle('');
    setReminderModal(false);
    notify(
      googleAccessToken
        ? 'Reminder saved & pushed to Google Calendar with alert.'
        : 'Reminder saved.'
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#18191B]">
            Connected Apps, Groww &amp; Google Calendar
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6C6E68]">
            Connect your investments, Google Calendar, AI helper, and bank/travel imports.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenCloudSync && (
            <button
              type="button"
              onClick={onOpenCloudSync}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-medium transition-colors ${
                user && cloudSyncStatus === 'synced'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                  : 'border-[#E5E7E0] bg-white text-[#18191B] hover:bg-[#F3F4EE]'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: !user
                    ? '#9CA3AF'
                    : cloudSyncStatus === 'synced'
                      ? '#10B981'
                      : cloudSyncStatus === 'error'
                        ? '#EF4444'
                        : '#F59E0B',
                }}
              />
              <span>
                {user
                  ? `Cloud Sync (${cloudSyncStatus === 'synced' ? 'Synced' : cloudSyncStatus})`
                  : 'Connect Cloud Sync'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setGcalModal(true)}
            className="rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-4 py-2 text-[12.5px] font-medium text-[#4338CA] hover:bg-[#E0E7FF]"
          >
            {googleAccessToken
              ? 'Google Calendar & Drive Connected'
              : 'Connect Google Calendar & Drive'}
          </button>
          <button
            type="button"
            onClick={() => setReminderModal(true)}
            className="rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
          >
            + Add Calendar Reminder
          </button>
          <button
            type="button"
            onClick={handleExportIcs}
            className="rounded-full border border-[#E5E7E0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
          >
            Export (.ics)
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-full border border-[#A7F3D0] bg-[#DCFCE7] px-4 py-2 text-[12.5px] font-medium text-[#15803D]">
          {statusBanner}
        </div>
      )}

      {/* BEGL Provider Cards Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {state.integrations.map((app) => {
          const connected = app.status === 'Connected';
          return (
            <div
              key={app.id}
              className="flex flex-col justify-between rounded-[20px] border border-[#E5E7E0] bg-white p-5 transition-colors hover:border-[#D6D8CE]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#F3F4EE] px-2.5 py-0.5 text-[10.5px] font-medium text-[#6C6E68]">
                    {app.category}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      connected
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {app.status}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <BrandLogo name={app.name} size="md" />
                  <h2 className="text-[15px] font-semibold text-[#18191B]">
                    {app.name}
                  </h2>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#6C6E68]">
                  {app.description}
                </p>
              </div>

              <div className="mt-4 space-y-2.5 border-t border-[#EAECE5] pt-3">
                {app.lastSyncedAt && (
                  <div className="rounded-xl bg-[#F5F6F0] px-3 py-1.5 text-[11px] text-[#6C6E68]">
                    {app.accountLabel} · {app.lastSyncedAt}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {app.id === 'int-groww' && (
                    <button
                      type="button"
                      onClick={() => setGrowwModal(true)}
                      className="flex-1 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                    >
                      Sync Groww Holdings
                    </button>
                  )}
                  {app.id === 'int-gcal' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setGcalModal(true)}
                        className="flex-1 rounded-full bg-[#4F46E5] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#4338CA]"
                      >
                        {googleAccessToken
                          ? 'Manage & Sync'
                          : 'Connect Google'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!googleAccessToken) {
                            setGcalModal(true);
                            return;
                          }
                          setGcalBusy(true);
                          const res = await fetchGoogleCalendarNow();
                          setGcalBusy(false);
                          notify(
                            res.ok
                              ? `Fetched Google events: ${res.imported} added, ${res.updated} updated.`
                              : res.error || 'Could not fetch Google events.'
                          );
                        }}
                        disabled={gcalBusy}
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE] disabled:opacity-50"
                      >
                        {googleAccessToken ? 'Fetch Now' : '.ics'}
                      </button>
                    </>
                  )}
                  {app.id === 'int-gemini' && (
                    <button
                      type="button"
                      onClick={() => setAiModal(true)}
                      className="flex-1 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                    >
                      Configure Gemini API
                    </button>
                  )}
                  {app.id === 'int-upi' && (
                    <button
                      type="button"
                      onClick={() => setUpiModal(true)}
                      className="flex-1 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                    >
                      Import UPI / CSV
                    </button>
                  )}
                  {(app.id === 'int-github' || app.id === 'int-travel') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (connected) disconnectIntegration(app.id);
                        else {
                          syncIntegration(app.id, 'Connected');
                          notify(`Connected ${app.name}.`);
                        }
                      }}
                      className="flex-1 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                    >
                      {connected ? 'Disconnect' : 'Connect App'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Google Calendar Reminders & Tasks Sync List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#18191B]">
              Google Calendar Reminders ({zoneReminders.length})
            </h2>
            <span className="text-[12px] text-[#6C6E68]">
              {googleAccessToken
                ? 'Live Google Calendar API connected — push events with popup/email notifications.'
                : 'Connect Google Calendar for direct notifications, or use instant links below.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter
              value={reminderDateFilter}
              onChange={setReminderDateFilter}
              variant="popover"
              align="right"
              label="Date"
            />
            <button
              type="button"
              disabled={gcalBusy}
              onClick={async () => {
                if (!googleAccessToken) {
                  setGcalModal(true);
                  return;
                }
                setGcalBusy(true);
                const res = await fetchGoogleCalendarNow();
                setGcalBusy(false);
                notify(
                  res.ok
                    ? `Fetched ${res.imported} new and updated ${res.updated} Google Calendar events.`
                    : res.error || 'Fetch failed.'
                );
              }}
              className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE] disabled:opacity-50"
            >
              Fetch from Google
            </button>
            <button
              type="button"
              disabled={gcalBusy}
              onClick={async () => {
                if (!googleAccessToken) {
                  setGcalModal(true);
                  return;
                }
                setGcalBusy(true);
                const res = await syncAllPendingNotificationsToGoogle();
                setGcalBusy(false);
                notify(
                  res.ok
                    ? `Sent ${res.pushed} events with notifications to Google Calendar.`
                    : res.error || 'Sync failed.'
                );
              }}
              className="rounded-full bg-[#4F46E5] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#4338CA] disabled:opacity-50"
            >
              Send All Notifications
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-[20px] border border-[#E5E7E0] bg-white">
          <ul className="divide-y divide-[#EAECE5]">
            {visibleReminders.map((r) => {
              const mins =
                r.notifyMinutesBefore ??
                state.googleCalendarConfig?.defaultNotifyMinutes ??
                15;
              const method =
                r.notifyMethod ??
                state.googleCalendarConfig?.defaultNotifyMethod ??
                'popup';
              return (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#FAFBF8]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-medium text-[#18191B]">
                        {r.title}
                      </span>
                      <span className="rounded-full bg-[#ECEEFE] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4338CA]">
                        {r.category}
                      </span>
                      {method !== 'none' && (
                        <span className="rounded-full bg-[#F3F4EE] px-2 py-0.5 text-[10px] font-medium text-[#6C6E68] tabular-nums">
                          {mins === 0 ? 'At start' : `${mins}m before`} ·{' '}
                          {method === 'both'
                            ? 'Popup + Email'
                            : method === 'email'
                              ? 'Email'
                              : 'Popup'}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#6C6E68] tabular-nums">
                      {r.date} at {formatTime12h(r.time)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {googleAccessToken && (
                      <button
                        type="button"
                        disabled={gcalBusy}
                        onClick={async () => {
                          setGcalBusy(true);
                          const res = await pushReminderToGoogle(r.id);
                          setGcalBusy(false);
                          notify(
                            res.ok
                              ? `Sent "${r.title}" notification to Google Calendar.`
                              : res.error || 'Failed to push notification.'
                          );
                        }}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${
                          r.googleEventId
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#4F46E5] text-white hover:bg-[#4338CA]'
                        }`}
                      >
                        {r.googleEventId
                          ? 'Synced · Resend Alert'
                          : 'Send Notification'}
                      </button>
                    )}
                    <a
                      href={buildGoogleCalendarUrl(r)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        if (!r.syncedToGoogle) toggleReminderGoogleSync(r.id);
                      }}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${
                        r.syncedToGoogle
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'border border-[#E5E7E0] bg-white text-[#18191B] hover:bg-[#F3F4EE]'
                      }`}
                    >
                      {r.syncedToGoogle
                        ? 'Saved · Open Google'
                        : 'Open Google Calendar'}
                    </a>
                    <button
                      type="button"
                      onClick={() => deleteCalendarReminder(r.id)}
                      className="rounded-full px-2.5 py-1 text-[11px] text-[#8C8E87] hover:bg-red-50 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* MODAL: GROWW SYNC */}
      <Modal
        open={growwModal}
        onClose={() => setGrowwModal(false)}
        title="Import Groww Holdings"
        subtitle="Paste your Groww stocks or mutual funds CSV lines (Name, Asset Class, Invested, Current)"
        accentColor="#059669"
      >
        <form onSubmit={handleGrowwImport} className="space-y-4">
          <textarea
            rows={5}
            value={growwText}
            onChange={(e) => setGrowwText(e.target.value)}
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[12px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setGrowwModal(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Import to Portfolio
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: GEMINI API KEY */}
      <Modal
        open={aiModal}
        onClose={() => setAiModal(false)}
        title="Set Up Gemini AI Helper"
        subtitle='Paste your AI Studio key (starts with "AIza...") — synced automatically via Cloud Sync'
        accentColor="#6D28D9"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setGeminiApiKey(apiKeyInput);
            syncIntegration(
              'int-gemini',
              apiKeyInput.trim() ? 'Gemini 3.5 Flash-Lite API' : 'Local Smart Mode'
            );
            setAiModal(false);
            notify('Saved AI Co-Pilot configuration.');
          }}
          className="space-y-4"
        >
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="AIzaSy... (leave blank for local smart mode)"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
          />
          {apiKeyInput.trim() && !apiKeyInput.trim().startsWith('AIza') && (
            <p className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
              Note: Standard Google AI Studio Gemini keys start with{' '}
              <code>AIza</code>. Tokens starting with <code>AQ.</code> or
              OAuth tokens are not accepted by the Gemini REST API.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAiModal(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#6D28D9] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Save AI Settings
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: UPI / BANK CSV */}
      <Modal
        open={upiModal}
        onClose={() => setUpiModal(false)}
        title="Import UPI / Bank Statement Entries"
        subtitle="Format: Description, Income/Expense, Amount"
        accentColor="#0F172A"
      >
        <form onSubmit={handleUpiImport} className="space-y-4">
          <textarea
            rows={4}
            value={upiText}
            onChange={(e) => setUpiText(e.target.value)}
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[12px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUpiModal(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F172A] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Import Transactions
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD REMINDER */}
      <Modal
        open={reminderModal}
        onClose={() => setReminderModal(false)}
        title="Add Calendar Reminder"
        subtitle="Save to VeeOS and push to Google Calendar"
        accentColor="#1D4ED8"
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Reminder Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="e.g. Pay Credit Card Bill or Anniversary Dinner"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Date
              </label>
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Time
              </label>
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={remCategory}
                onChange={(e) =>
                  setRemCategory(
                    e.target.value as CalendarReminder['category']
                  )
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-2 text-[12px]"
              >
                <option value="Couple & Personal">Couple & Personal</option>
                <option value="Job">Job</option>
                <option value="Startup">Startup</option>
                <option value="Finance & Bills">Finance & Bills</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Google Notification Timing
              </label>
              <select
                value={remNotifyMinutes}
                onChange={(e) => setRemNotifyMinutes(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12px]"
              >
                <option value={0}>At event start</option>
                <option value={5}>5 minutes before</option>
                <option value={10}>10 minutes before</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Notification Channel
              </label>
              <select
                value={remNotifyMethod}
                onChange={(e) =>
                  setRemNotifyMethod(
                    e.target.value as NonNullable<
                      CalendarReminder['notifyMethod']
                    >
                  )
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12px]"
              >
                <option value="popup">Google Popup Alert</option>
                <option value="email">Google Email Alert</option>
                <option value="both">Popup + Email</option>
                <option value="none">No Notification</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReminderModal(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Save Reminder
            </button>
          </div>
        </form>
      </Modal>

      <GoogleCalendarModal
        open={gcalModal}
        onClose={() => setGcalModal(false)}
      />
    </div>
  );
}
