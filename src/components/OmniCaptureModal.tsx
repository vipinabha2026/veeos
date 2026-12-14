import { AnimatePresence, motion } from 'framer-motion';
import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import {
  formatMoney,
  type CadenceState,
  type EnergyLevel,
  type EnergyRequired,
  type FinanceBucket,
  type NoteScope,
  type UpcomingEvent,
  type Zone,
} from '../types/cadence';
import {
  classifyCaptureCrossZone,
  minutesToHHMM,
  parseTimeToMinutes,
} from '../utils/aiIntelligence';
import {
  formatEnergyRequiredLabel,
  zoneToDefaultReminderCategory,
} from '../utils/zoneFirewall';
import { formatTime12h } from '../utils/timeFormat';
import {
  AiIcon,
  CheckIcon,
  CloseIcon,
  MicIcon,
  StopIcon,
  VolumeIcon,
} from './Icons';

interface ParsedChip {
  id: string;
  kind: 'expense' | 'income' | 'reminder' | 'task' | 'grocery';
  title: string;
  amount?: number;
  bucket?: FinanceBucket;
  selected: boolean;
}

interface SmartRoutePreview {
  destination:
    | 'finance'
    | 'space-movies'
    | 'space-home'
    | 'upcoming'
    | 'note'
    | 'event'
    | 'focus-queue';
  zone: Zone;
  projectTag?: string;
  energyRequired: EnergyRequired;
  badge: string;
  badgeClass: string;
  summary: string;
  title: string;
  noteScope?: NoteScope;
  amount?: number;
  bucket?: FinanceBucket;
  txType?: 'Income' | 'Expense';
  eventDate?: string;
  extractedTime?: string;
  eventKind?: UpcomingEvent['kind'];
  energy?: EnergyLevel;
  durationMinutes?: number;
  targetProjectId?: string;
  confirmationText: string;
}

interface OmniCaptureModalProps {
  open: boolean;
  onClose: () => void;
}

function buildSmartRoutePreview(
  raw: string,
  state: CadenceState
): SmartRoutePreview | null {
  const res = classifyCaptureCrossZone(raw, state);
  if (!res) return null;

  const zoneColors: Record<Zone, string> = {
    Work: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
    Projects: 'border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]',
    Personal: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  };

  if (res.kind === 'finance') {
    return {
      destination: 'finance',
      zone: res.zone,
      projectTag: res.projectTag,
      energyRequired: res.energyRequired,
      badge: `Auto-Route → ${res.zone} · ${res.bucket} Money`,
      badgeClass: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
      summary: res.confirmationText,
      title: res.title,
      amount: res.amount,
      bucket: res.bucket,
      txType: res.txType,
      confirmationText: res.confirmationText,
    };
  }

  if (res.kind === 'space-movies') {
    return {
      destination: 'space-movies',
      zone: res.zone,
      energyRequired: res.energyRequired,
      badge: 'Auto-Route → Personal · Watchlist',
      badgeClass: zoneColors.Personal,
      summary: res.confirmationText,
      title: res.title,
      confirmationText: res.confirmationText,
    };
  }

  if (res.kind === 'space-home') {
    return {
      destination: 'space-home',
      zone: res.zone,
      energyRequired: res.energyRequired,
      badge: 'Auto-Route → Personal · Home & Tenants',
      badgeClass: zoneColors.Personal,
      summary: res.confirmationText,
      title: res.title,
      amount: res.amount,
      confirmationText: res.confirmationText,
    };
  }

  if (res.kind === 'upcoming') {
    return {
      destination: 'upcoming',
      zone: res.zone,
      projectTag: res.projectTag,
      energyRequired: res.energyRequired,
      badge: `Auto-Route → ${res.zone} · ${res.eventKind ?? 'Reminder'}`,
      badgeClass: zoneColors[res.zone],
      summary: `${res.confirmationText} (${res.extractedDate})`,
      title: res.title,
      eventDate: res.extractedDate,
      eventKind: res.eventKind,
      confirmationText: res.confirmationText,
    };
  }

  if (res.kind === 'note') {
    return {
      destination: 'note',
      zone: res.zone,
      projectTag: res.projectTag,
      energyRequired: res.energyRequired,
      badge: `Auto-Route → ${res.zone} · Notes`,
      badgeClass: 'border-[#C7D2FE] bg-[#ECEEFE] text-[#4338CA]',
      summary: res.confirmationText,
      title: res.title,
      noteScope: res.noteScope,
      confirmationText: res.confirmationText,
    };
  }

  if (res.kind === 'event') {
    return {
      destination: 'event',
      zone: res.zone,
      projectTag: res.projectTag,
      energyRequired: res.energyRequired,
      badge: `Auto-Route → ${res.zone} · Calendar`,
      badgeClass: zoneColors[res.zone],
      summary: res.confirmationText,
      title: res.title,
      eventDate: res.extractedDate,
      extractedTime: res.extractedTime,
      durationMinutes: res.durationMinutes,
      confirmationText: res.confirmationText,
    };
  }

  return {
    destination: 'focus-queue',
    zone: res.zone,
    projectTag: res.projectTag,
    energyRequired: res.energyRequired,
    badge: `Auto-Route → ${res.zone}${res.projectTag ? ` · ${res.projectTag}` : ''} · ${formatEnergyRequiredLabel(res.energyRequired)} · ${res.durationMinutes}m`,
    badgeClass: zoneColors[res.zone],
    summary: res.confirmationText,
    title: res.title,
    energy: res.energy,
    durationMinutes: res.durationMinutes,
    targetProjectId: res.targetProjectId,
    confirmationText: res.confirmationText,
  };
}

function parseLocally(raw: string): ParsedChip[] {
  const clauses = raw
    .split(/(?:,|;|\band\b|\bthen\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  return clauses.map((clause, idx) => {
    const lower = clause.toLowerCase();
    const numMatch = clause.replace(/,/g, '').match(/(\d+)/);

    if (
      lower.includes('paid') ||
      lower.includes('spent') ||
      lower.includes('rs.') ||
      lower.includes('rs ') ||
      lower.includes('₹') ||
      lower.includes('$') ||
      lower.includes('€') ||
      lower.includes('expense')
    ) {
      const amount = numMatch ? Number(numMatch[1]) : 500;
      const bucket: FinanceBucket =
        lower.includes('venture') ||
        lower.includes('startup') ||
        lower.includes('server') ||
        lower.includes('ad')
          ? 'Startup'
          : lower.includes('joint') ||
              lower.includes('trip') ||
              lower.includes('plot') ||
              lower.includes('wife')
            ? 'Joint'
            : 'Personal';
      return {
        id: `chip-${idx}`,
        kind: 'expense',
        title: clause.replace(/^(paid|spent)\s*/i, '').trim(),
        amount,
        bucket,
        selected: true,
      };
    }

    if (
      lower.includes('grocery') ||
      lower.includes('milk') ||
      lower.includes('fruits') ||
      lower.includes('vegetables') ||
      lower.includes('buy ') ||
      lower.includes('home list')
    ) {
      const cleaned = clause
        .replace(/^(add|put)\s+/i, '')
        .replace(/\s+to\s+(home\s+)?grocery\s+list$/i, '')
        .trim();
      return {
        id: `chip-${idx}`,
        kind: 'grocery',
        title: cleaned || clause,
        selected: true,
      };
    }

    if (
      lower.includes('remind') ||
      lower.includes('tonight') ||
      lower.includes('tomorrow')
    ) {
      const cleaned = clause.replace(/^remind( me to)?\s+/i, '').trim();
      return {
        id: `chip-${idx}`,
        kind: 'reminder',
        title: cleaned || clause,
        selected: true,
      };
    }

    return {
      id: `chip-${idx}`,
      kind: 'task',
      title: clause,
      selected: true,
    };
  });
}

export function OmniCaptureModal({ open, onClose }: OmniCaptureModalProps) {
  const {
    state,
    addTransaction,
    aiScheduleWithConflictCheck,
    addGroceryItem,
    addTask,
    addSpaceEntry,
    addUpcomingEvent,
    addNote,
  } = useCadence();

  const [text, setText] = useState('');
  const [chips, setChips] = useState<ParsedChip[]>([]);
  const [parsing, setParsing] = useState(false);
  const [routedNotice, setRoutedNotice] = useState<string | null>(null);
  const isStrictOffice = !state.partnerMode && state.activeZone === 'Work';
  const isStrictStartup = !state.partnerMode && state.activeZone === 'Projects';

  const allowedVoiceScopes = useMemo<NoteScope[]>(() => {
    if (state.partnerMode || state.activeZone === 'Personal') {
      return ['Personal', 'Finance & Wealth'];
    }
    if (state.activeZone === 'Work') return ['Office'];
    return ['Startup'];
  }, [state.partnerMode, state.activeZone]);

  const [voiceNoteScope, setVoiceNoteScope] = useState<NoteScope>(
    allowedVoiceScopes[0] ?? 'Office'
  );
  const effectiveVoiceNoteScope = allowedVoiceScopes.includes(voiceNoteScope)
    ? voiceNoteScope
    : (allowedVoiceScopes[0] ?? 'Office');

  const voice = useVoiceRecorder({
    onFinalTranscript: (spoken) => {
      setText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
    },
  });

  const liveRoute = useMemo(
    () => buildSmartRoutePreview(text, state),
    [text, state]
  );

  const defaultModeProjectId = useMemo(() => {
    return (
      state.projects.find((p) => p.status === 'Active')?.id ??
      state.projects[0]?.id ??
      ''
    );
  }, [state.projects]);

  if (!open) return null;

  const isMultiClause = /(?:,|;|\band\b|\bthen\b)/i.test(text);

  const handleSaveRecordedVoiceMemo = async () => {
    const res = await voice.stopAudioRecording();
    if (!res) return;
    const labelTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const transcriptText = (res.transcript || text).trim();
    addNote({
      title: transcriptText
        ? transcriptText.slice(0, 60)
        : `Voice Note · ${labelTime}`,
      content: transcriptText,
      scope: effectiveVoiceNoteScope,
      folder: effectiveVoiceNoteScope === 'Office' ? 'On the Go' : 'Voice Memos',
      tags: ['Voice', 'Quick Capture'],
      audioClips: [
        {
          id: res.id,
          label: `Voice Memo · ${labelTime}`,
          durationSec: res.durationSec,
          createdAt: new Date().toISOString(),
          mimeType: res.mimeType,
          transcript: transcriptText || undefined,
        },
      ],
    });
    setText('');
    setRoutedNotice(`Saved Voice Note to ${effectiveVoiceNoteScope} Notebook`);
    window.setTimeout(() => {
      setRoutedNotice(null);
      onClose();
    }, 900);
  };

  const executeSingleSmartRoute = (route: SmartRoutePreview) => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultProj = route.targetProjectId || defaultModeProjectId;
    let finalConfirm = route.confirmationText;

    if (route.destination === 'finance') {
      addTransaction({
        title: route.title,
        type: route.txType ?? 'Expense',
        bucket: route.bucket ?? 'Personal',
        category:
          route.bucket === 'Joint'
            ? 'Living & Couple'
            : route.bucket === 'Startup'
              ? 'Startup Ops'
              : 'Quick Capture',
        amount: route.amount ?? 0,
        date: today,
        recurring: false,
      });
    } else if (route.destination === 'space-movies') {
      addSpaceEntry({
        spaceId: 'space-wishlist-movies',
        title: route.title,
        status: 'Queued',
        dueDate: 'Weekend Watchlist',
        notes: 'Captured via Smart Quick Capture',
      });
    } else if (route.destination === 'space-home') {
      addSpaceEntry({
        spaceId: 'space-home-tenants',
        title: route.title,
        status: 'Pending',
        cost: route.amount,
        dueDate: today,
        notes: 'Captured via Smart Quick Capture',
      });
    } else if (route.destination === 'upcoming') {
      addUpcomingEvent({
        title: route.title,
        date: route.eventDate ?? today,
        kind: route.eventKind ?? 'Birthday',
        zone: route.zone,
        projectTag: route.projectTag,
        energyRequired: route.energyRequired,
        note: 'Captured via Smart Quick Capture',
      });
    } else if (route.destination === 'note') {
      addNote({
        title: route.title.slice(0, 65),
        content: route.title,
        scope: route.noteScope ?? 'Personal',
        zone: route.zone,
        projectTag: route.projectTag,
        energyRequired: route.energyRequired,
        folder: route.noteScope === 'Office' ? 'Meetings & 1:1s' : 'On the Go',
        tags: ['Quick Capture'],
      });
    } else if (route.destination === 'event') {
      const startTime = route.extractedTime ?? '10:00';
      const endMins =
        (parseTimeToMinutes(startTime) ?? 600) + (route.durationMinutes ?? 60);
      const sched = aiScheduleWithConflictCheck(
        {
          title: route.title,
          date: route.eventDate ?? today,
          time: startTime,
          endTime: minutesToHHMM(endMins),
          category: zoneToDefaultReminderCategory(route.zone),
          zone: route.zone,
          projectTag: route.projectTag,
          energyRequired: route.energyRequired,
          syncedToGoogle: false,
        },
        { autoShiftOnConflict: true, bufferMinutes: 10 }
      );
      if (sched.conflictReport.hasConflict) {
        finalConfirm = `Scheduled in ${route.zone} at ${formatTime12h(sched.scheduledTime)} (auto-shifted for buffer protection)`;
      }
    } else if (defaultProj) {
      addTask({
        title: route.title,
        projectId: defaultProj,
        zone: route.zone,
        projectTag: route.projectTag,
        energyRequired: route.energyRequired,
        energy: route.energy ?? 'Low Admin',
        durationMinutes: route.durationMinutes ?? 25,
        assignee: 'Me',
        delegationStatus: 'Actionable',
      });
    }

    setRoutedNotice(finalConfirm);
    setText('');
    setChips([]);
    window.setTimeout(() => {
      setRoutedNotice(null);
      onClose();
    }, 1150);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setRoutedNotice(null);

    if (!isMultiClause && liveRoute) {
      executeSingleSmartRoute(liveRoute);
      return;
    }

    setParsing(true);
    if (state.geminiApiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Split this multi-intent capture into a JSON array of objects with fields: kind ("expense"|"income"|"reminder"|"task"|"grocery"), title (string), amount (number optional), bucket ("Personal"|"Joint"|"Startup" optional). Return ONLY valid JSON array, no markdown. Input: ${text}`,
                    },
                  ],
                },
              ],
            }),
          }
        );

        if (res.ok) {
          const data = await res.json();
          const rawOut =
            data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          const jsonMatch = rawOut.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const arr = JSON.parse(jsonMatch[0]) as Omit<
              ParsedChip,
              'id' | 'selected'
            >[];
            if (Array.isArray(arr) && arr.length > 0) {
              setChips(
                arr.map((c, idx) => ({
                  ...c,
                  id: `ai-${idx}`,
                  selected: true,
                }))
              );
              setParsing(false);
              return;
            }
          }
        }
      } catch {
        // fallback to local parser
      }
    }

    setChips(parseLocally(text));
    setParsing(false);
  };

  const handleRouteAll = () => {
    const selected = chips.filter((c) => c.selected);
    if (selected.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const touchedZones = new Set<Zone>();

    selected.forEach((chip) => {
      const classified = classifyCaptureCrossZone(chip.title, state);
      if (chip.kind === 'expense' || chip.kind === 'income') {
        const z: Zone = classified?.zone === 'Projects' ? 'Projects' : 'Personal';
        touchedZones.add(z);
        addTransaction({
          title: chip.title,
          type: chip.kind === 'income' ? 'Income' : 'Expense',
          bucket: chip.bucket ?? 'Personal',
          category: 'Omni-Capture',
          amount: chip.amount ?? 500,
          date: today,
          recurring: false,
        });
      } else if (chip.kind === 'grocery') {
        touchedZones.add('Personal');
        addGroceryItem(chip.title, 'Grocery');
      } else if (chip.kind === 'reminder') {
        const z = classified?.zone ?? state.activeZone;
        touchedZones.add(z);
        const startT = classified?.extractedTime ?? (z === 'Work' ? '10:30' : '20:30');
        aiScheduleWithConflictCheck(
          {
            title: chip.title,
            date: classified?.extractedDate ?? today,
            time: startT,
            endTime: minutesToHHMM((parseTimeToMinutes(startT) ?? 630) + 45),
            category: zoneToDefaultReminderCategory(z),
            zone: z,
            projectTag: classified?.projectTag,
            energyRequired: classified?.energyRequired ?? 'Recovery',
            syncedToGoogle: false,
          },
          { autoShiftOnConflict: true, bufferMinutes: 10 }
        );
      } else {
        const z = classified?.zone ?? state.activeZone;
        touchedZones.add(z);
        addTask({
          title: chip.title,
          projectId: classified?.targetProjectId || defaultModeProjectId,
          zone: z,
          projectTag: classified?.projectTag,
          energyRequired: classified?.energyRequired ?? 'Recovery',
          energy: classified?.energy ?? 'Low Admin',
          durationMinutes: classified?.durationMinutes ?? 20,
        });
      }
    });

    const zonesText = Array.from(touchedZones).join(', ');
    setRoutedNotice(`Saved ${selected.length} items (${zonesText}).`);
    setChips([]);
    setText('');
    window.setTimeout(() => {
      setRoutedNotice(null);
      onClose();
    }, 1050);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/25 px-4 pt-20 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Smart Quick Capture"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-xl overflow-hidden rounded-[24px] border border-[#E5E7E0] bg-[#FAFBF8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7E0] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#18191B] text-white">
              <AiIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#18191B]">
                Quick Capture · Text &amp; Voice
              </h2>
              <p className="text-[11.5px] text-[#6C6E68]">
                Auto-routes across Work, Projects &amp; Personal without breaking your active view.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (voice.isDictating) voice.stopDictation();
              if (voice.isRecordingAudio) voice.cancelAudioRecording();
              onClose();
            }}
            aria-label="Close Capture"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7E0] bg-white text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (chips.length > 0) setChips([]);
              }}
              placeholder='Try "Office note: Q1 SLA points", "₹450 dinner with wife", or speak via Voice'
              className="w-full rounded-2xl border border-[#E5E7E0] bg-white px-4 py-2.5 text-[13.5px] text-[#18191B] placeholder:text-[#8C8E87] focus:border-[#4F46E5] focus:outline-none"
            />

            {/* Voice-to-Text + Audio Voice Memo Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7E0] bg-white px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={voice.isRecordingAudio}
                  onClick={() => voice.toggleDictation('en-IN')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-50 ${
                    voice.isDictating && !voice.isRecordingAudio
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#ECEEFE] text-[#4338CA] hover:bg-[#E0E7FF]'
                  }`}
                >
                  {voice.isDictating && !voice.isRecordingAudio ? (
                    <>
                      <StopIcon className="h-3.5 w-3.5" />
                      <span>Stop Dictation</span>
                    </>
                  ) : (
                    <>
                      <MicIcon className="h-3.5 w-3.5" />
                      <span>Voice → Text</span>
                    </>
                  )}
                </button>

                {!voice.isRecordingAudio ? (
                  <button
                    type="button"
                    onClick={() => void voice.startAudioRecording()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                  >
                    <VolumeIcon className="h-3.5 w-3.5 text-[#059669]" />
                    <span>Record Voice Note</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-3 py-1 text-[11.5px] font-semibold text-[#B91C1C] tabular-nums">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#DC2626]" />
                    <span>
                      {String(Math.floor(voice.elapsedSec / 60)).padStart(2, '0')}:
                      {String(voice.elapsedSec % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSaveRecordedVoiceMemo()}
                      className="rounded-full bg-[#18191B] px-2.5 py-0.5 text-[10.5px] font-medium text-white"
                    >
                      Save Memo
                    </button>
                    <button
                      type="button"
                      onClick={() => voice.cancelAudioRecording()}
                      className="rounded-full px-1.5 py-0.5 text-[10.5px] text-[#7F1D1D]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-[#6C6E68]">
                <span>Save Voice to:</span>
                <select
                  aria-label="Voice Note Notebook"
                  value={effectiveVoiceNoteScope}
                  onChange={(e) => setVoiceNoteScope(e.target.value as NoteScope)}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-2 py-0.5 text-[11px] font-medium text-[#18191B]"
                >
                  {allowedVoiceScopes.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc === 'Finance & Wealth' ? 'Finance' : sc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(voice.interimTranscript || voice.voiceError) && (
              <div className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px]">
                {voice.voiceError ? (
                  <span className="text-[#B91C1C]">{voice.voiceError}</span>
                ) : (
                  <span className="italic text-[#4338CA]">
                    Listening: {voice.interimTranscript}
                  </span>
                )}
              </div>
            )}

            {/* Live Smart Routing Badge */}
            {liveRoute && !isMultiClause && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7E0] bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${liveRoute.badgeClass}`}
                  >
                    {liveRoute.badge}
                  </span>
                  <span className="text-[12px] text-[#4B5563] tabular-nums">
                    {liveRoute.destination === 'finance' &&
                    liveRoute.amount !== undefined
                      ? `${liveRoute.txType} · ${formatMoney(liveRoute.amount, state.currency)} in ${liveRoute.bucket}`
                      : liveRoute.summary}
                  </span>
                </div>
                <span className="text-[11px] text-[#8C8E87]">
                  Press Enter to route
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {isStrictOffice ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setText('Office note: Review Q1 vendor buffer')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Office note: ...
                    </button>
                    <button
                      type="button"
                      onClick={() => setText('Review Q4 supplier SLA 15m')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Review Q4 SLA 15m
                    </button>
                    <button
                      type="button"
                      onClick={() => setText('Draft Ops handoff checklist 45m')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Ops checklist 45m
                    </button>
                  </>
                ) : isStrictStartup ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setText('Startup note: Ship pricing experiment')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Startup note: ...
                    </button>
                    <button
                      type="button"
                      onClick={() => setText('Build SEO landing page 120m')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Build landing 120m
                    </button>
                  </>
                ) : (
                  <>
                    {!state.partnerMode && (
                      <button
                        type="button"
                        onClick={() => setText('Office note: Review Q1 vendor buffer')}
                        className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                      >
                        Office note: ...
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setText('₹450 dinner with wife')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      ₹450 dinner
                    </button>
                    <button
                      type="button"
                      onClick={() => setText('Watch Interstellar')}
                      className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[#4B5563] hover:bg-[#F3F4EE]"
                    >
                      Watch Interstellar
                    </button>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={!text.trim() || parsing}
                className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#2A2C30] disabled:opacity-40"
              >
                {parsing
                  ? 'Parsing...'
                  : isMultiClause
                    ? 'Parse Multiple'
                    : 'Capture'}
              </button>
            </div>
          </form>

          {routedNotice && (
            <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-[12.5px] font-medium text-[#065F46]">
              {routedNotice}
            </div>
          )}

          {chips.length > 0 && (
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Detected Actions ({chips.filter((c) => c.selected).length})
              </div>
              <ul className="space-y-2">
                <AnimatePresence>
                  {chips.map((chip, idx) => (
                    <motion.li
                      key={chip.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04 }}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2"
                    >
                      <label className="flex min-w-0 flex-1 items-center gap-2.5 text-[12.5px]">
                        <input
                          type="checkbox"
                          checked={chip.selected}
                          onChange={() =>
                            setChips((prev) =>
                              prev.map((p) =>
                                p.id === chip.id
                                  ? { ...p, selected: !p.selected }
                                  : p
                              )
                            )
                          }
                          className="accent-[#059669]"
                        />
                        <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#111827]">
                          {chip.kind}
                          {chip.bucket ? ` · ${chip.bucket}` : ''}
                        </span>
                        <span className="truncate font-medium text-[#111827]">
                          {chip.title}
                        </span>
                      </label>
                      {chip.amount !== undefined && (
                        <span className="shrink-0 text-[12px] font-semibold text-[#059669] tabular-nums">
                          {formatMoney(chip.amount, state.currency)}
                        </span>
                      )}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRouteAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
                >
                  <CheckIcon className="h-4 w-4" />
                  <span>Confirm &amp; Route All</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
