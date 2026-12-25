import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RiArrowDownSLine, RiSideBarLine, RiTable2 } from 'react-icons/ri';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type {
  CadenceNote,
  NoteAttachment,
  NoteAudioClip,
  NoteScope,
  ViewId,
} from '../types/cadence';
import { getVaultFile } from '../utils/indexedDbFiles';
import {
  editorHtmlToMarkdown,
  markdownToEditorHtml,
  sanitizePastedHtml,
} from '../utils/noteRichFormat';
import {
  collectProjectTagsForProjects,
  inferProjectTagFromText,
  selectNotesForZone,
  selectProjectsForZone,
} from '../utils/zoneFirewall';
import {
  DEFAULT_DATE_RANGE,
  isAnyDateInRange,
  isDateFilterActive,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import {
  ArchiveIcon,
  ChecklistIcon,
  CopyIcon,
  ExpandIcon,
  FilterIcon,
  FolderIcon,
  LinkIcon,
  ListBulletIcon,
  ListNumberIcon,
  MicIcon,
  MoreIcon,
  NoteFileIcon,
  PauseIcon,
  PinFilledIcon,
  PinIcon,
  PlayIcon,
  PlusIcon,
  RedoIcon,
  SearchIcon,
  StarFilledIcon,
  StarIcon,
  StopIcon,
  TrashIcon,
  UndoIcon,
  UploadIcon,
  VolumeIcon,
} from './Icons';

interface NotesViewProps {
  onNavigate?: (view: ViewId) => void;
}

type SmartBucket =
  | 'all'
  | 'pinned'
  | 'starred'
  | 'voice'
  | 'shared'
  | 'archived';

function formatClipDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function VoiceClipCard({
  clip,
  onDelete,
  loadClip,
  googleAccessToken,
  cloudUserId,
  onConnectDrive,
}: {
  clip: NoteAudioClip;
  onDelete: () => void;
  loadClip: () => Promise<{
    dataUrl?: string;
    needsGoogleAuth?: boolean;
    error?: string;
  }>;
  googleAccessToken: string | null;
  cloudUserId?: string;
  onConnectDrive: () => Promise<void>;
}) {
  const [audioSrc, setAudioSrc] = useState<string | null>(
    clip.inlineDataUrl ?? null
  );
  const [missing, setMissing] = useState(false);
  const [needsDriveAuth, setNeedsDriveAuth] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(clip.durationSec);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let cancelled = false;
    void loadClip()
      .then((res) => {
        if (cancelled) return;
        if (res?.dataUrl) {
          setAudioSrc(res.dataUrl);
          setMissing(false);
          setNeedsDriveAuth(false);
          setErrorMsg(null);
        } else {
          setMissing(true);
          setNeedsDriveAuth(Boolean(res?.needsGoogleAuth));
          setErrorMsg(res?.error ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [clip.id, clip.driveFileId, clip.inlineDataUrl, googleAccessToken, cloudUserId]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      void el.play();
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
      <div className="flex items-center gap-3">
        {audioSrc ? (
          <>
            <audio
              ref={audioRef}
              src={audioSrc}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                setCurrentTime(0);
              }}
              onTimeUpdate={(e) =>
                setCurrentTime(Math.floor(e.currentTarget.currentTime))
              }
              onLoadedMetadata={(e) => {
                const dur = Math.floor(e.currentTarget.duration);
                if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? `Pause ${clip.label}` : `Play ${clip.label}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#4F46E5] text-white transition-colors hover:bg-[#4338CA]"
            >
              {playing ? (
                <PauseIcon className="h-3.5 w-3.5" />
              ) : (
                <PlayIcon className="h-3.5 w-3.5 translate-x-[0.5px]" />
              )}
            </button>
          </>
        ) : (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[#4338CA]">
            <VolumeIcon className="h-3.5 w-3.5" />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate">
              <span className="truncate text-[12px] font-semibold text-[#111827]">
                {clip.label}
              </span>
              <span className="text-[10.5px] text-[#9CA3AF] tabular-nums">
                {formatClipDuration(currentTime)} / {formatClipDuration(duration)}
              </span>
            </div>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete audio clip ${clip.label}`}
              className="rounded p-1 text-[#9CA3AF] hover:bg-red-50 hover:text-red-600"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            onClick={(e) => {
              const el = audioRef.current;
              if (!el || !duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              el.currentTime = ratio * duration;
              setCurrentTime(Math.floor(el.currentTime));
            }}
            className="mt-1.5 h-1.5 w-full cursor-pointer overflow-hidden rounded-full bg-[#EEF2FF]"
          >
            <div
              className="h-full rounded-full bg-[#4F46E5] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {missing && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-[#6B7280]">
              {needsDriveAuth ? (
                <>
                  <span>Stored in Google Drive on another device.</span>
                  <button
                    type="button"
                    onClick={() => void onConnectDrive()}
                    className="rounded-md bg-[#4F46E5] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#4338CA]"
                  >
                    Load from Google Drive
                  </button>
                </>
              ) : (
                <span>
                  {errorMsg ??
                    'Audio file unavailable on this device — re-attach or record again.'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {clip.transcript && (
        <div className="rounded-lg bg-[#F9FAFB] px-3 py-1.5 text-[11.5px] text-[#374151]">
          <span className="font-semibold text-[#111827]">Transcript: </span>
          {clip.transcript}
        </div>
      )}
    </div>
  );
}

function NoteAttachmentCard({
  att,
  loadAttachment,
  googleAccessToken,
  cloudUserId,
  onPreview,
  onConnectDrive,
  onDelete,
}: {
  att: NoteAttachment;
  loadAttachment: () => Promise<{
    dataUrl?: string;
    needsGoogleAuth?: boolean;
    error?: string;
  }>;
  googleAccessToken: string | null;
  cloudUserId?: string;
  onPreview: () => void;
  onConnectDrive: () => Promise<void>;
  onDelete: () => void;
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(
    att.inlineDataUrl ?? null
  );
  const [needsDriveAuth, setNeedsDriveAuth] = useState(false);

  const isImage = att.mimeType.startsWith('image/');

  useEffect(() => {
    let cancelled = false;
    if (!isImage && att.inlineDataUrl) return;
    void loadAttachment().then((res) => {
      if (cancelled) return;
      if (res?.dataUrl) {
        setThumbUrl(res.dataUrl);
        setNeedsDriveAuth(false);
      } else if (res?.needsGoogleAuth) {
        setNeedsDriveAuth(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [att.id, att.driveFileId, att.inlineDataUrl, googleAccessToken, cloudUserId, isImage]);

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      {isImage && thumbUrl ? (
        <button
          type="button"
          onClick={onPreview}
          className="relative h-28 w-full overflow-hidden bg-[#F9FAFB] text-left"
        >
          <img
            src={thumbUrl}
            alt={att.fileName}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        </button>
      ) : isImage && needsDriveAuth ? (
        <div className="flex h-28 flex-col items-center justify-center gap-1.5 bg-[#EEF2FF]/50 px-3 text-center">
          <span className="text-[10.5px] font-medium text-[#374151]">
            Image saved in Google Drive
          </span>
          <button
            type="button"
            onClick={() => void onConnectDrive()}
            className="rounded-md bg-[#4F46E5] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#4338CA]"
          >
            Load Image
          </button>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
        <button
          type="button"
          onClick={onPreview}
          className="flex min-w-0 flex-1 items-center gap-2 text-left font-medium text-[#111827] hover:text-[#4F46E5]"
        >
          <span className="shrink-0 rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B5563]">
            {isImage ? 'IMG' : 'FILE'}
          </span>
          <span className="truncate">{att.fileName}</span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {att.driveFileId ? (
            att.driveWebViewLink ? (
              <a
                href={att.driveWebViewLink}
                target="_blank"
                rel="noreferrer"
                title="Open in Google Drive"
                className="rounded-full bg-[#EFF6FF] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Drive ↗
              </a>
            ) : (
              <span className="rounded-full bg-[#EFF6FF] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1D4ED8]">
                Drive
              </span>
            )
          ) : att.cloudSynced || att.inlineDataUrl ? (
            <span className="rounded-full bg-[#ECFDF5] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#047857]">
              Cloud
            </span>
          ) : null}
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${att.fileName}`}
            className="rounded p-1 text-[#9CA3AF] hover:bg-red-50 hover:text-red-600"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

const SCOPE_META: Record<
  NoteScope,
  { dot: string; pillBg: string; pillText: string }
> = {
  Office: {
    dot: '#2563EB',
    pillBg: 'bg-[#DBEAFE]',
    pillText: 'text-[#1E40AF]',
  },
  Personal: {
    dot: '#059669',
    pillBg: 'bg-[#DCFCE7]',
    pillText: 'text-[#15803D]',
  },
  Startup: {
    dot: '#0D9488',
    pillBg: 'bg-[#CCFBF1]',
    pillText: 'text-[#0F766E]',
  },
  'Finance & Wealth': {
    dot: '#6D28D9',
    pillBg: 'bg-[#ECEEFE]',
    pillText: 'text-[#4338CA]',
  },
};

const NOTE_TEMPLATES: {
  id: string;
  label: string;
  scope: NoteScope;
  folder: string;
  title: string;
  content: string;
  tags: string[];
  checklist: string[];
}[] = [
  {
    id: 'tpl-meeting',
    label: 'Work Meeting Note',
    scope: 'Office',
    folder: 'Meetings & 1:1s',
    title: 'Weekly Team Meeting — Agenda & Next Steps',
    content:
      '# Meeting Notes\nDate: ' +
      new Date().toISOString().slice(0, 10) +
      '\n\n## Key Updates\n- Highlights:\n- Blockers or help needed:\n\n## Decisions Made\n- ',
    tags: ['Meeting', 'Work'],
    checklist: ['Send short 3-point summary to team', 'Update weekly sheet'],
  },
  {
    id: 'tpl-personal',
    label: 'Personal / Home Reflection',
    scope: 'Personal',
    folder: 'Personal & Family',
    title: 'Weekly Personal & Family Note',
    content:
      '# What Matters This Week\n\n## Family & Home\n- \n\n## Highlights & Health\n- ',
    tags: ['Personal', 'Journal'],
    checklist: ['Plan weekend dinner', 'Check upcoming family reminders'],
  },
  {
    id: 'tpl-spec',
    label: 'Project Plan & Ideas',
    scope: 'Startup',
    folder: 'Project Plans',
    title: 'Simple Project Plan',
    content:
      '# Goal\nWhat this project solves.\n\n## Focus Scope\n- Main steps:\n- Save for later:\n\n## Success Goal\n- ',
    tags: ['Plan', 'Project'],
    checklist: ['Finish first draft', 'Test main flow'],
  },
  {
    id: 'tpl-trip',
    label: 'Trip / Weekend Checklist',
    scope: 'Personal',
    folder: 'Couple & Travel',
    title: 'Weekend Escape Plan & Logistics',
    content:
      '# Route & Stay\n- Departure time:\n- Stay booking ref:\n\n## Food & Spots to Try\n- ',
    tags: ['Travel', 'Couple'],
    checklist: ['Check tyre pressure & FASTag', 'Download offline maps'],
  },
];

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatFullTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function stripMarkdown(md: string): string {
  return md
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^-\s+/gm, '• ')
    .trim();
}

export function NotesView({ onNavigate }: NotesViewProps = {}) {
  const { user } = useAuth();
  const {
    state,
    cloudSyncStatus,
    addNote,
    updateNote,
    appendNoteContent,
    toggleNotePin,
    toggleNoteStar,
    toggleNoteArchive,
    deleteNote,
    addNoteChecklistItem,
    toggleNoteChecklistItem,
    deleteNoteChecklistItem,
    addNoteAudioClip,
    deleteNoteAudioClip,
    addNoteAttachment,
    deleteNoteAttachment,
    saveAndSyncFile,
    loadCachedOrDriveFile,
    connectGoogleCalendarOAuth,
    googleAccessToken,
    addTask,
    copilotFocusTarget,
    setCopilotFocusTarget,
  } = useCadence();

  const isPartner = state.partnerMode;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const richEditorRef = useRef<HTMLDivElement>(null);
  const skipRichSyncRef = useRef(false);
  const lastRichNoteIdRef = useRef<string | undefined>(undefined);
  const lastRichModeRef = useRef<'write' | 'preview' | undefined>(undefined);
  const savedRichRangeRef = useRef<Range | null>(null);
  const audioUploadRef = useRef<HTMLInputElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<{
    att: NoteAttachment;
    dataUrl?: string;
    needsDriveAuth?: boolean;
    error?: string;
  } | null>(null);

  const [smartBucket, setSmartBucket] = useState<SmartBucket>('all');
  const [scopeFilter, setScopeFilter] = useState<'All' | NoteScope>('All');
  const [projectTagFilter, setProjectTagFilter] = useState<string>('All');
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [tagFilter, setTagFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');
  const [noteDateFilter, setNoteDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);
  const [selectedNoteId, setSelectedNoteId] = useState<string>(
    state.notes[0]?.id ?? ''
  );

  useEffect(() => {
    if (!copilotFocusTarget || copilotFocusTarget.kind !== 'note') return;
    const targetTitle = copilotFocusTarget.title?.toLowerCase() ?? '';
    const match =
      state.notes.find((n) => n.id === copilotFocusTarget.id) ??
      (targetTitle
        ? state.notes.find((n) => n.title.toLowerCase().includes(targetTitle))
        : undefined);
    if (match) {
      setSelectedNoteId(match.id);
    }
    setCopilotFocusTarget(null);
  }, [copilotFocusTarget, state.notes, setCopilotFocusTarget]);
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('preview');
  const [focusZen, setFocusZen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [listFiltersOpen, setListFiltersOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [railsCollapsed, setRailsCollapsed] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [newCheckInput, setNewCheckInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState<{
    open: boolean;
    start: number;
    end: number;
    label: string;
    url: string;
  } | null>(null);
  const linkUrlInputRef = useRef<HTMLInputElement>(null);
  const linkLabelInputRef = useRef<HTMLInputElement>(null);

  // Per-note Undo / Redo History Stack
  const [noteHistories, setNoteHistories] = useState<
    Record<
      string,
      {
        past: Array<{ title: string; content: string }>;
        future: Array<{ title: string; content: string }>;
      }
    >
  >({});
  const lastHistoryPushRef = useRef<{
    noteId: string;
    time: number;
    kind: 'typing' | 'format';
    len: number;
  } | null>(null);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2400);
  };

  const allowedScopes = useMemo<NoteScope[]>(() => {
    if (isPartner || state.activeZone === 'Personal') {
      return ['Personal', 'Finance & Wealth'];
    }
    if (state.activeZone === 'Work') return ['Office'];
    return ['Startup'];
  }, [isPartner, state.activeZone]);

  const isStrictOffice = !isPartner && state.activeZone === 'Work';
  const isStrictWorkOnly =
    !isPartner &&
    (state.activeZone === 'Work' || state.activeZone === 'Projects');

  const activeScopeFilter: 'All' | NoteScope =
    scopeFilter === 'All' || allowedScopes.includes(scopeFilter)
      ? scopeFilter
      : 'All';
  const activeSmartBucket: SmartBucket =
    isStrictWorkOnly && smartBucket === 'shared' ? 'all' : smartBucket;

  const projectTags = useMemo(
    () => collectProjectTagsForProjects(state.projects),
    [state.projects]
  );
  const activeProjectTagFilter =
    !isPartner &&
    state.activeZone === 'Projects' &&
    (projectTagFilter === 'All' || projectTags.includes(projectTagFilter))
      ? projectTagFilter
      : 'All';

  // Enforce strict UI Zone Firewall across all notes
  const accessibleNotes = useMemo(
    () => selectNotesForZone(state.notes, state.activeZone, isPartner),
    [state.notes, state.activeZone, isPartner]
  );

  const folders = useMemo(() => {
    const set = new Set<string>();
    accessibleNotes
      .filter((n) => !n.archived)
      .forEach((n) => {
        if (n.folder.trim()) set.add(n.folder.trim());
      });
    return Array.from(set).sort();
  }, [accessibleNotes]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    accessibleNotes
      .filter((n) => !n.archived)
      .forEach((n) => {
        n.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
      });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [accessibleNotes]);

  const activeFolderFilter =
    folderFilter === 'All' || folders.includes(folderFilter)
      ? folderFilter
      : 'All';
  const activeTagFilter =
    tagFilter === 'All' || allTags.some(([t]) => t === tagFilter)
      ? tagFilter
      : 'All';

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accessibleNotes
      .filter((n) => {
        if (activeSmartBucket === 'archived') {
          if (!n.archived) return false;
        } else {
          if (n.archived) return false;
          if (activeSmartBucket === 'pinned' && !n.pinned) return false;
          if (activeSmartBucket === 'starred' && !n.starred) return false;
          if (activeSmartBucket === 'voice' && !(n.audioClips && n.audioClips.length > 0))
            return false;
          if (activeSmartBucket === 'shared' && !n.sharedWithPartner) return false;
        }
        if (activeScopeFilter !== 'All' && n.scope !== activeScopeFilter) return false;
        if (activeProjectTagFilter !== 'All') {
          const noteTag =
            n.projectTag ??
            inferProjectTagFromText(`${n.title} ${n.content}`, state.projects);
          if (noteTag !== activeProjectTagFilter) return false;
        }
        if (activeFolderFilter !== 'All' && n.folder !== activeFolderFilter) return false;
        if (activeTagFilter !== 'All' && !n.tags.includes(activeTagFilter)) return false;
        if (!isAnyDateInRange([n.updatedAt, n.createdAt], noteDateFilter)) return false;
        if (q) {
          const haystack =
            `${n.title} ${n.content} ${n.folder} ${n.tags.join(' ')} ${(n.checklist ?? []).map((c) => c.text).join(' ')} ${(n.audioClips ?? []).map((a) => `${a.label} ${a.transcript ?? ''}`).join(' ')}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [
    accessibleNotes,
    activeSmartBucket,
    activeScopeFilter,
    activeProjectTagFilter,
    state.projects,
    activeFolderFilter,
    activeTagFilter,
    searchQuery,
    noteDateFilter,
    sortBy,
  ]);

  const activeNote: CadenceNote | undefined =
    filteredNotes.find((n) => n.id === selectedNoteId) ??
    accessibleNotes.find((n) => n.id === selectedNoteId) ??
    filteredNotes[0];

  const activeNoteIdRef = useRef<string | undefined>(activeNote?.id);
  useEffect(() => {
    activeNoteIdRef.current = activeNote?.id;
  }, [activeNote?.id]);

  useEffect(() => {
    if (editorMode !== 'preview' || !activeNote) {
      lastRichModeRef.current = editorMode;
      return;
    }
    const el = richEditorRef.current;
    if (!el) return;
    if (skipRichSyncRef.current) {
      skipRichSyncRef.current = false;
      lastRichNoteIdRef.current = activeNote.id;
      lastRichModeRef.current = editorMode;
      return;
    }
    const switchedNoteOrMode =
      lastRichNoteIdRef.current !== activeNote.id ||
      lastRichModeRef.current !== editorMode;
    const isFocused = document.activeElement === el;
    // Only rewrite innerHTML when switching note/mode, or when an external update
    // (undo/redo, voice transcript, realtime sync) arrives while not actively typing.
    if (switchedNoteOrMode || !isFocused) {
      const nextHtml = markdownToEditorHtml(activeNote.content);
      if (switchedNoteOrMode || el.innerHTML !== nextHtml) {
        el.innerHTML = nextHtml;
      }
      lastRichNoteIdRef.current = activeNote.id;
      lastRichModeRef.current = editorMode;
    }
  }, [activeNote?.id, activeNote?.content, editorMode]);

  const captureRichSelection = () => {
    const el = richEditorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRichRangeRef.current = range.cloneRange();
    }
  };

  const restoreRichSelection = (): Range | null => {
    const el = richEditorRef.current;
    if (!el) return null;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return null;
    if (savedRichRangeRef.current) {
      try {
        sel.removeAllRanges();
        sel.addRange(savedRichRangeRef.current);
        return savedRichRangeRef.current;
      } catch {
        // ignore detached range
      }
    }
    if (sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      return sel.getRangeAt(0);
    }
    const endRange = document.createRange();
    endRange.selectNodeContents(el);
    endRange.collapse(false);
    sel.removeAllRanges();
    sel.addRange(endRange);
    return endRange;
  };

  const syncRichDomToNote = (kind: 'typing' | 'format' = 'format') => {
    const el = richEditorRef.current;
    if (!el || !activeNote) return;
    const md = editorHtmlToMarkdown(el);
    skipRichSyncRef.current = true;
    commitNoteChange({ content: md }, kind);
  };

  const voice = useVoiceRecorder({
    onFinalTranscript: (spoken) => {
      const targetId = activeNoteIdRef.current;
      if (targetId) {
        const currentNote = state.notes.find((n) => n.id === targetId);
        if (currentNote) pushNoteSnapshot(currentNote, 'format');
        appendNoteContent(targetId, spoken);
      }
    },
  });

  const handleConnectDriveQuick = async () => {
    const res = await connectGoogleCalendarOAuth();
    if (res.ok) {
      flash('Google Drive connected — syncing files to VeeOS Files');
    } else {
      flash(
        res.error ??
          'Add your Google OAuth Client ID in Connected Apps / Calendar Sync first.'
      );
    }
  };

  const handleStopAndSaveVoiceNote = async () => {
    if (!activeNote) return;
    const result = await voice.stopAudioRecording();
    if (!result) return;
    const count = (activeNote.audioClips?.length ?? 0) + 1;
    let driveFileId: string | undefined;
    let cloudSynced = false;
    let inlineDataUrl: string | undefined;
    let driveError: string | undefined;

    const cached = await getVaultFile(result.id).catch(() => undefined);
    if (cached?.dataUrl) {
      const syncRes = await saveAndSyncFile({
        ...cached,
        fileName: `Voice Memo #${count} (${new Date().toISOString().slice(0, 10)}).webm`,
      });
      driveFileId = syncRes.driveFileId;
      cloudSynced = Boolean(syncRes.cloudSynced);
      inlineDataUrl = syncRes.inlineDataUrl;
      driveError = syncRes.driveError;
    }
    addNoteAudioClip(activeNote.id, {
      id: result.id,
      label: `Voice Memo #${count}`,
      durationSec: result.durationSec,
      createdAt: new Date().toISOString(),
      mimeType: result.mimeType,
      transcript: result.transcript,
      driveFileId,
      cloudSynced,
      inlineDataUrl,
    });
    flash(
      driveFileId
        ? `Saved Voice Memo & backed up to Drive (${formatClipDuration(result.durationSec)})`
        : driveError
          ? `Saved Voice Memo locally/cloud (Drive: ${driveError})`
          : cloudSynced || inlineDataUrl
            ? `Saved Voice Memo & synced across devices (${formatClipDuration(result.durationSec)})`
            : `Saved Voice Memo (${formatClipDuration(result.durationSec)})`
    );
  };

  const handleAttachAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      if (!dataUrl) return;
      const clipId = `voice-up-${Date.now().toString(36)}`;
      const syncRes = await saveAndSyncFile({
        id: clipId,
        fileName: file.name,
        fileType: file.type || 'audio/mpeg',
        dataUrl,
        sizeBytes: file.size,
        savedAt: new Date().toISOString(),
      });
      addNoteAudioClip(activeNote.id, {
        id: clipId,
        label: file.name,
        durationSec: 30,
        createdAt: new Date().toISOString(),
        mimeType: file.type || 'audio/mpeg',
        driveFileId: syncRes.driveFileId,
        cloudSynced: syncRes.cloudSynced,
        inlineDataUrl: syncRes.inlineDataUrl,
      });
      flash(
        syncRes.driveFileId
          ? `Attached "${file.name}" & synced to Google Drive`
          : syncRes.driveError
            ? `Attached "${file.name}" (Drive: ${syncRes.driveError})`
            : syncRes.cloudSynced || syncRes.inlineDataUrl
              ? `Attached "${file.name}" & synced across devices`
              : `Attached "${file.name}"`
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAttachNoteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      if (!dataUrl) return;
      const attId = `note-att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const syncRes = await saveAndSyncFile({
        id: attId,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        dataUrl,
        sizeBytes: file.size,
        savedAt: new Date().toISOString(),
      });
      addNoteAttachment(activeNote.id, {
        id: attId,
        fileName: file.name,
        mimeType: syncRes.fileType || file.type || 'application/octet-stream',
        sizeBytes: syncRes.sizeBytes ?? file.size,
        driveFileId: syncRes.driveFileId,
        driveWebViewLink: syncRes.driveWebViewLink,
        cloudSynced: syncRes.cloudSynced,
        inlineDataUrl: syncRes.inlineDataUrl,
        createdAt: new Date().toISOString(),
      });
      flash(
        syncRes.driveFileId
          ? `Uploaded "${file.name}" to Google Drive + synced`
          : syncRes.driveError
            ? `Saved "${file.name}" locally (Drive: ${syncRes.driveError})`
            : syncRes.cloudSynced || syncRes.inlineDataUrl
              ? `Saved "${file.name}" & synced across devices`
              : `Saved "${file.name}" locally`
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openNoteAttachmentPreview = async (att: NoteAttachment) => {
    setAttachmentPreview({ att, dataUrl: att.inlineDataUrl });
    const res = await loadCachedOrDriveFile({
      storageId: att.id,
      fileName: att.fileName,
      fileType: att.mimeType,
      inlineDataUrl: att.inlineDataUrl,
      driveFileId: att.driveFileId,
    });
    setAttachmentPreview({
      att,
      dataUrl: res.dataUrl,
      needsDriveAuth: res.needsGoogleAuth,
      error: res.error,
    });
  };

  const handleQuickVoiceNoteCreate = async () => {
    const newId = addNote({
      title: `Voice Note · ${new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      content: '',
      scope:
        activeScopeFilter !== 'All' && allowedScopes.includes(activeScopeFilter)
          ? activeScopeFilter
          : allowedScopes[0] ?? 'Personal',
      folder:
        isPartner || activeScopeFilter === 'Personal'
          ? 'Voice Memos'
          : 'On the Go',
      tags: ['Voice'],
    });
    setSmartBucket('all');
    setSearchQuery('');
    setNoteDateFilter(DEFAULT_DATE_RANGE);
    setSelectedNoteId(newId);
    activeNoteIdRef.current = newId;
    setEditorMode('write');
    setTemplatesOpen(false);
    await voice.startAudioRecording();
  };

  const handleCreateBlankNote = (presetScope?: NoteScope) => {
    const chosenScope =
      presetScope ??
      (activeScopeFilter !== 'All' && allowedScopes.includes(activeScopeFilter)
        ? activeScopeFilter
        : allowedScopes[0] ?? 'Personal');

    const newId = addNote({
      title: '',
      content: '',
      scope: chosenScope,
      folder:
        activeFolderFilter !== 'All'
          ? activeFolderFilter
          : chosenScope === 'Office'
            ? 'Meetings & 1:1s'
            : chosenScope === 'Startup'
              ? 'Product & Growth'
              : chosenScope === 'Finance & Wealth'
                ? 'Money Rules'
                : 'Personal & Family',
      tags: activeTagFilter !== 'All' ? [activeTagFilter] : [],
    });
    setSmartBucket('all');
    setSearchQuery('');
    setNoteDateFilter(DEFAULT_DATE_RANGE);
    setSelectedNoteId(newId);
    setEditorMode('write');
    setTemplatesOpen(false);
    flash('Created new note');
  };

  const handleCreateFromTemplate = (tpl: (typeof NOTE_TEMPLATES)[number]) => {
    const newId = addNote({
      title: tpl.title,
      content: tpl.content,
      scope: tpl.scope,
      folder: tpl.folder,
      tags: tpl.tags,
      checklist: tpl.checklist.map((text, idx) => ({
        id: `nc-${Date.now()}-${idx}`,
        text,
        done: false,
      })),
    });
    setSmartBucket('all');
    setScopeFilter('All');
    setFolderFilter('All');
    setTagFilter('All');
    setSelectedNoteId(newId);
    setEditorMode('write');
    setTemplatesOpen(false);
    flash(`Created "${tpl.label}"`);
  };

  const pushNoteSnapshot = (
    note: CadenceNote,
    kind: 'typing' | 'format',
    nextLen?: number
  ) => {
    const now = Date.now();
    const lastMeta = lastHistoryPushRef.current;
    const isTypingBurst =
      kind === 'typing' &&
      lastMeta &&
      lastMeta.noteId === note.id &&
      lastMeta.kind === 'typing' &&
      now - lastMeta.time < 550 &&
      Math.abs((nextLen ?? note.content.length) - lastMeta.len) <= 3;

    lastHistoryPushRef.current = {
      noteId: note.id,
      time: now,
      kind,
      len: nextLen ?? note.content.length,
    };

    setNoteHistories((prev) => {
      const existing = prev[note.id] ?? { past: [], future: [] };
      let nextPast = existing.past;
      if (!isTypingBurst) {
        const top = existing.past[existing.past.length - 1];
        if (!top || top.title !== note.title || top.content !== note.content) {
          nextPast = [
            ...existing.past.slice(-79),
            { title: note.title, content: note.content },
          ];
        }
      }
      return {
        ...prev,
        [note.id]: { past: nextPast, future: [] },
      };
    });
  };

  const commitNoteChange = (
    patch: { title?: string; content?: string },
    kind: 'typing' | 'format' = 'typing'
  ) => {
    if (!activeNote) return;
    pushNoteSnapshot(
      activeNote,
      kind,
      patch.content !== undefined ? patch.content.length : activeNote.content.length
    );
    updateNote(activeNote.id, patch);
  };

  const activeHistory = activeNote ? noteHistories[activeNote.id] : undefined;
  const canUndo = Boolean(activeHistory && activeHistory.past.length > 0);
  const canRedo = Boolean(activeHistory && activeHistory.future.length > 0);

  const handleUndoNote = () => {
    if (!activeNote) return;
    const bucket = noteHistories[activeNote.id];
    if (!bucket || bucket.past.length === 0) return;
    const prevSnap = bucket.past[bucket.past.length - 1];
    const remainingPast = bucket.past.slice(0, -1);
    lastHistoryPushRef.current = null;
    setNoteHistories((prev) => ({
      ...prev,
      [activeNote.id]: {
        past: remainingPast,
        future: [
          ...bucket.future,
          { title: activeNote.title, content: activeNote.content },
        ],
      },
    }));
    updateNote(activeNote.id, prevSnap);
  };

  const handleRedoNote = () => {
    if (!activeNote) return;
    const bucket = noteHistories[activeNote.id];
    if (!bucket || bucket.future.length === 0) return;
    const nextSnap = bucket.future[bucket.future.length - 1];
    const remainingFuture = bucket.future.slice(0, -1);
    lastHistoryPushRef.current = null;
    setNoteHistories((prev) => ({
      ...prev,
      [activeNote.id]: {
        past: [
          ...bucket.past,
          { title: activeNote.title, content: activeNote.content },
        ],
        future: remainingFuture,
      },
    }));
    updateNote(activeNote.id, nextSnap);
  };

  const resolveSelectionRange = (): {
    start: number;
    end: number;
    fromPreview: boolean;
  } => {
    if (!activeNote) return { start: 0, end: 0, fromPreview: false };
    const current = activeNote.content;
    const el = textareaRef.current;
    if (editorMode === 'write' && el) {
      return {
        start: el.selectionStart ?? current.length,
        end: el.selectionEnd ?? current.length,
        fromPreview: false,
      };
    }
    const winSel = window.getSelection()?.toString() ?? '';
    if (winSel.trim()) {
      const exactIdx = current.indexOf(winSel);
      if (exactIdx !== -1) {
        return {
          start: exactIdx,
          end: exactIdx + winSel.length,
          fromPreview: true,
        };
      }
      const trimmedSel = winSel.trim();
      const trimIdx = current.indexOf(trimmedSel);
      if (trimIdx !== -1) {
        return {
          start: trimIdx,
          end: trimIdx + trimmedSel.length,
          fromPreview: true,
        };
      }
    }
    return { start: current.length, end: current.length, fromPreview: true };
  };

  const applyInlineWrap = (
    prefix: string,
    suffix: string,
    placeholder: string
  ) => {
    if (!activeNote) return;
    if (editorMode === 'preview' && richEditorRef.current) {
      const range = restoreRichSelection();
      const cmd =
        prefix === '**' ? 'bold' : prefix === '*' ? 'italic' : 'underline';
      if (range && range.collapsed) {
        const tag = prefix === '**' ? 'strong' : prefix === '*' ? 'em' : 'u';
        const node = document.createElement(tag);
        node.textContent = placeholder;
        range.insertNode(node);
        const sel = window.getSelection();
        if (sel) {
          const r = document.createRange();
          r.selectNodeContents(node);
          sel.removeAllRanges();
          sel.addRange(r);
          savedRichRangeRef.current = r.cloneRange();
        }
      } else {
        document.execCommand(cmd, false);
        captureRichSelection();
      }
      syncRichDomToNote('format');
      return;
    }

    const current = activeNote.content;
    const { start, end } = resolveSelectionRange();

    const selected = current.slice(start, end);
    let next = current;
    let nextSelStart = start;
    let nextSelEnd = end;

    if (selected.length > 0) {
      // Unwrap if selection itself includes wrapper OR outer text matches wrapper
      const alreadyInner =
        selected.startsWith(prefix) &&
        selected.endsWith(suffix) &&
        selected.length >= prefix.length + suffix.length &&
        !(prefix === '*' && selected.startsWith('**'));
      const beforeMatch =
        start >= prefix.length &&
        current.slice(start - prefix.length, start) === prefix &&
        !(prefix === '*' && current.slice(start - 2, start) === '**');
      const afterMatch =
        current.slice(end, end + suffix.length) === suffix &&
        !(suffix === '*' && current.slice(end, end + 2) === '**');

      if (alreadyInner) {
        const inner = selected.slice(prefix.length, selected.length - suffix.length);
        next = current.slice(0, start) + inner + current.slice(end);
        nextSelStart = start;
        nextSelEnd = start + inner.length;
      } else if (beforeMatch && afterMatch) {
        next =
          current.slice(0, start - prefix.length) +
          selected +
          current.slice(end + suffix.length);
        nextSelStart = start - prefix.length;
        nextSelEnd = nextSelStart + selected.length;
      } else {
        const wrapped = `${prefix}${selected}${suffix}`;
        next = current.slice(0, start) + wrapped + current.slice(end);
        nextSelStart = start + prefix.length;
        nextSelEnd = nextSelStart + selected.length;
      }
    } else {
      const wrapped = `${prefix}${placeholder}${suffix}`;
      next = current.slice(0, start) + wrapped + current.slice(end);
      nextSelStart = start + prefix.length;
      nextSelEnd = nextSelStart + placeholder.length;
    }

    commitNoteChange({ content: next }, 'format');
    window.setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextSelStart, nextSelEnd);
      }
    }, 10);
  };

  const applyLinePrefix = (prefix: string) => {
    if (!activeNote) return;
    if (editorMode === 'preview' && richEditorRef.current) {
      restoreRichSelection();
      if (prefix === '- ') {
        document.execCommand('insertUnorderedList', false);
      } else if (prefix === '1. ') {
        document.execCommand('insertOrderedList', false);
      } else {
        const targetTag =
          prefix === '# '
            ? 'H2'
            : prefix === '## '
              ? 'H3'
              : prefix === '> '
                ? 'BLOCKQUOTE'
                : 'P';
        const currentBlock = (
          document.queryCommandValue('formatBlock') || ''
        ).toUpperCase();
        const nextTag = currentBlock === targetTag ? 'P' : targetTag;
        document.execCommand('formatBlock', false, nextTag);
      }
      captureRichSelection();
      syncRichDomToNote('format');
      return;
    }

    const current = activeNote.content;
    const { start, end } = resolveSelectionRange();

    const lineStart = current.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const rawLineEnd = current.indexOf('\n', end);
    const lineEnd = rawLineEnd === -1 ? current.length : rawLineEnd;

    const block = current.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const allHavePrefix = lines.every((l) => l.startsWith(prefix));

    const updatedLines = lines.map((line, i) => {
      if (allHavePrefix) {
        return line.slice(prefix.length);
      }
      if (prefix === '1. ') {
        const clean = line.replace(/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s+)/, '');
        return `${i + 1}. ${clean}`;
      }
      const clean = line.replace(/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s+)/, '');
      return `${prefix}${clean}`;
    });

    const replacement = updatedLines.join('\n');
    const next =
      current.slice(0, lineStart) + replacement + current.slice(lineEnd);
    commitNoteChange({ content: next }, 'format');

    window.setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(lineStart, lineStart + replacement.length);
      }
    }, 10);
  };

  const openLinkFormatter = () => {
    if (!activeNote) return;
    if (editorMode === 'preview' && richEditorRef.current) {
      captureRichSelection();
      const selText =
        savedRichRangeRef.current?.toString() ||
        window.getSelection()?.toString() ||
        '';
      const looksLikeUrl = /^(https?:\/\/|mailto:|www\.)/i.test(
        selText.trim()
      );
      setLinkDraft({
        open: true,
        start: 0,
        end: 0,
        label: looksLikeUrl ? '' : selText,
        url: looksLikeUrl ? selText.trim() : 'https://',
      });
      window.setTimeout(() => {
        if (selText && !looksLikeUrl) {
          linkUrlInputRef.current?.focus();
          linkUrlInputRef.current?.select();
        } else {
          linkLabelInputRef.current?.focus();
        }
      }, 15);
      return;
    }

    const current = activeNote.content;
    const { start, end } = resolveSelectionRange();
    const selected = current.slice(start, end);
    const looksLikeUrl = /^(https?:\/\/|mailto:|www\.)/i.test(selected.trim());

    setLinkDraft({
      open: true,
      start,
      end,
      label: looksLikeUrl ? '' : selected,
      url: looksLikeUrl ? selected.trim() : 'https://',
    });

    window.setTimeout(() => {
      if (selected && !looksLikeUrl) {
        linkUrlInputRef.current?.focus();
        linkUrlInputRef.current?.select();
      } else {
        linkLabelInputRef.current?.focus();
      }
    }, 15);
  };

  const handleApplyLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote || !linkDraft) return;
    const rawUrl = linkDraft.url.trim() || 'https://';
    const normalizedUrl =
      /^(https?:\/\/|mailto:|\/|#)/i.test(rawUrl)
        ? rawUrl
        : `https://${rawUrl}`;
    const labelText =
      linkDraft.label.trim() ||
      rawUrl.replace(/^https?:\/\//i, '') ||
      'Link';

    if (editorMode === 'preview' && richEditorRef.current) {
      const range = restoreRichSelection();
      if (range) {
        range.deleteContents();
        const anchor = document.createElement('a');
        anchor.href = normalizedUrl;
        anchor.target = '_blank';
        anchor.rel = 'noreferrer';
        anchor.textContent = labelText;
        range.insertNode(anchor);
        const space = document.createTextNode(' ');
        anchor.after(space);
        const sel = window.getSelection();
        if (sel) {
          const after = document.createRange();
          after.setStartAfter(space);
          after.collapse(true);
          sel.removeAllRanges();
          sel.addRange(after);
          savedRichRangeRef.current = after.cloneRange();
        }
      }
      syncRichDomToNote('format');
      setLinkDraft(null);
      flash(`Linked "${labelText}"`);
      return;
    }

    const current = activeNote.content;
    const safeStart = Math.min(linkDraft.start, current.length);
    const safeEnd = Math.min(Math.max(linkDraft.end, safeStart), current.length);
    const mdLink = `[${labelText}](${normalizedUrl})`;
    const next =
      current.slice(0, safeStart) + mdLink + current.slice(safeEnd);

    commitNoteChange({ content: next }, 'format');
    setLinkDraft(null);
    flash(`Linked "${labelText}"`);

    window.setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        const pos = safeStart + mdLink.length;
        el.setSelectionRange(pos, pos);
      }
    }, 15);
  };

  const insertTable = (rows = 3, cols = 3) => {
    if (!activeNote) return;
    setTableMenuOpen(false);
    if (editorMode === 'preview' && richEditorRef.current) {
      restoreRichSelection();
      const ths = Array.from({ length: cols }, (_, c) => `<th>Header ${c + 1}</th>`).join('');
      const bodyRows = Array.from({ length: Math.max(1, rows - 1) }, () => {
        const tds = Array.from({ length: cols }, () => '<td><br></td>').join('');
        return `<tr>${tds}</tr>`;
      }).join('');
      const html = `<table><thead><tr>${ths}</tr></thead><tbody>${bodyRows}</tbody></table><p><br></p>`;
      const ok = document.execCommand('insertHTML', false, html);
      if (!ok) {
        richEditorRef.current.insertAdjacentHTML('beforeend', html);
      }
      captureRichSelection();
      syncRichDomToNote('format');
      flash(`Inserted ${rows}×${cols} table`);
      return;
    }
    const header = `| ${Array.from({ length: cols }, (_, c) => `Header ${c + 1}`).join(' | ')} |`;
    const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
    const body = Array.from(
      { length: Math.max(1, rows - 1) },
      () => `| ${Array.from({ length: cols }, () => 'Cell').join(' | ')} |`
    ).join('\n');
    insertSnippet(`\n${header}\n${sep}\n${body}\n`);
    flash(`Inserted ${rows}×${cols} table`);
  };

  const addRowToLastTable = () => {
    if (!activeNote) return;
    setTableMenuOpen(false);
    if (editorMode === 'preview' && richEditorRef.current) {
      const tables = richEditorRef.current.querySelectorAll('table');
      const target = tables[tables.length - 1];
      if (!target) {
        insertTable(3, 3);
        return;
      }
      const cols = target.querySelector('tr')?.children.length || 3;
      const tbody = target.querySelector('tbody') || target;
      const tr = document.createElement('tr');
      for (let i = 0; i < cols; i++) {
        const td = document.createElement('td');
        td.innerHTML = '<br>';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
      syncRichDomToNote('format');
      flash('Added table row');
      return;
    }
    flash('Switch to Formatted mode or edit pipe rows directly');
  };

  const addColToLastTable = () => {
    if (!activeNote) return;
    setTableMenuOpen(false);
    if (editorMode === 'preview' && richEditorRef.current) {
      const tables = richEditorRef.current.querySelectorAll('table');
      const target = tables[tables.length - 1];
      if (!target) {
        insertTable(3, 3);
        return;
      }
      const rows = Array.from(target.querySelectorAll('tr'));
      rows.forEach((tr, idx) => {
        const cell = document.createElement(idx === 0 ? 'th' : 'td');
        cell.innerHTML = idx === 0 ? `Header ${tr.children.length + 1}` : '<br>';
        tr.appendChild(cell);
      });
      syncRichDomToNote('format');
      flash('Added table column');
    }
  };

  const insertSnippet = (snippet: string) => {
    if (!activeNote) return;
    if (editorMode === 'preview' && richEditorRef.current) {
      restoreRichSelection();
      if (snippet.trim() === '---') {
        document.execCommand('insertHorizontalRule', false);
      } else {
        document.execCommand('insertText', false, snippet);
      }
      captureRichSelection();
      syncRichDomToNote('format');
      return;
    }
    const el = textareaRef.current;
    const current = activeNote.content;
    if (!el) {
      commitNoteChange(
        { content: current ? `${current}\n${snippet}` : snippet },
        'format'
      );
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next =
      current.slice(0, start) + snippet + current.slice(end);
    commitNoteChange({ content: next }, 'format');
    window.setTimeout(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleCopyMarkdown = () => {
    if (!activeNote) return;
    const checklistMd = (activeNote.checklist ?? [])
      .map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`)
      .join('\n');
    const md = `# ${activeNote.title || 'Untitled Note'}\n\n${activeNote.content}${
      checklistMd ? `\n\n## Action Items\n${checklistMd}` : ''
    }`;
    void navigator.clipboard?.writeText(md);
    flash('Copied Markdown');
  };

  const handleSendToFocusTask = (taskText?: string) => {
    if (!activeNote) return;
    const text = (taskText || activeNote.title || 'Follow up on note').trim();
    const zoneProjects = selectProjectsForZone(
      state.projects,
      state.activeZone,
      isPartner
    );
    const projectId =
      zoneProjects.find((p) => p.status === 'Active')?.id ??
      zoneProjects[0]?.id ??
      state.projects[0]?.id;

    if (!projectId) return;
    addTask({
      title: text,
      projectId,
      energy: 'Low Admin',
      durationMinutes: 25,
    });
    flash(`Added "${text.slice(0, 28)}" to Today's Tasks`);
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote) return;
    const cleaned = newTagInput.trim().replace(/^#/, '');
    if (!cleaned || activeNote.tags.includes(cleaned)) {
      setNewTagInput('');
      return;
    }
    updateNote(activeNote.id, { tags: [...activeNote.tags, cleaned] });
    setNewTagInput('');
  };

  const handleAddCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote || !newCheckInput.trim()) return;
    addNoteChecklistItem(activeNote.id, newCheckInput);
    setNewCheckInput('');
  };

  const wordCount = activeNote
    ? activeNote.content
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 180));

  const scopeCounts = useMemo(() => {
    const active = accessibleNotes.filter((n) => !n.archived);
    return {
      Office: active.filter((n) => n.scope === 'Office').length,
      Personal: active.filter((n) => n.scope === 'Personal').length,
      Startup: active.filter((n) => n.scope === 'Startup').length,
      'Finance & Wealth': active.filter((n) => n.scope === 'Finance & Wealth')
        .length,
    };
  }, [accessibleNotes]);

  return (
    <div className="space-y-4">
      {/* Unified 3-Pane Notes Workspace */}
      <div className="flex min-h-[700px] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white lg:h-[calc(100vh-116px)] lg:flex-row">
        {/* PANE 1: NOTEBOOKS, SMART VIEWS & TAGS */}
        {!focusZen && !railsCollapsed && (
          <aside className="flex w-full shrink-0 flex-col justify-between overflow-y-auto border-b border-[#E5E7EB] bg-[#FAFAFC] p-2.5 lg:w-[186px] lg:border-r lg:border-b-0 2xl:w-[198px]">
            <div className="space-y-4">
              {/* Header + New Note & Voice Note */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h1 className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#111827]">
                    Notes
                  </h1>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen((v) => !v)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827]"
                  >
                    + Templates
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCreateBlankNote()}
                    className="flex items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#4F46E5] px-1.5 py-1.5 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#4338CA]"
                  >
                    <PlusIcon className="h-3 w-3 shrink-0" />
                    <span>New Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickVoiceNoteCreate()}
                    className="flex items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-1.5 py-1.5 text-[10.5px] font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB]"
                  >
                    <MicIcon className="h-3 w-3 shrink-0 text-[#4F46E5]" />
                    <span>Voice Note</span>
                  </button>
                </div>

                {templatesOpen && (
                  <div className="space-y-1 rounded-2xl border border-[#E5E7E0] bg-white p-2 shadow-lg">
                    <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                      Start from Template
                    </div>
                    {NOTE_TEMPLATES.filter((tpl) => {
                      if (isPartner) {
                        return tpl.scope !== 'Office' && tpl.scope !== 'Startup';
                      }
                      return allowedScopes.includes(tpl.scope);
                    }).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleCreateFromTemplate(tpl)}
                        className="block w-full rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>

                )}
              </div>

              {/* Smart Collections */}
              <div>
                <div className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                  Library
                </div>
                <div className="space-y-0.5">
                  {(
                    [
                      {
                        id: 'all',
                        label: 'All Notes',
                        count: accessibleNotes.filter((n) => !n.archived)
                          .length,
                      },
                      {
                        id: 'pinned',
                        label: 'Pinned',
                        count: accessibleNotes.filter(
                          (n) => !n.archived && n.pinned
                        ).length,
                      },
                      {
                        id: 'starred',
                        label: 'Favorites',
                        count: accessibleNotes.filter(
                          (n) => !n.archived && n.starred
                        ).length,
                      },
                      {
                        id: 'voice',
                        label: 'Voice Notes',
                        count: accessibleNotes.filter(
                          (n) =>
                            !n.archived &&
                            Boolean(n.audioClips && n.audioClips.length > 0)
                        ).length,
                      },
                      ...(!isStrictWorkOnly
                        ? [
                            {
                              id: 'shared',
                              label: 'Shared w/ Partner',
                              count: accessibleNotes.filter(
                                (n) => !n.archived && n.sharedWithPartner
                              ).length,
                            },
                          ]
                        : []),
                      {
                        id: 'archived',
                        label: 'Archive',
                        count: accessibleNotes.filter((n) => n.archived).length,
                      },
                    ] as { id: SmartBucket; label: string; count: number }[]
                  ).map((bucket) => {
                    const active =
                      activeSmartBucket === bucket.id &&
                      activeScopeFilter === 'All' &&
                      activeFolderFilter === 'All';
                    return (
                      <button
                        key={bucket.id}
                        type="button"
                        onClick={() => {
                          setSmartBucket(bucket.id);
                          setScopeFilter('All');
                          setFolderFilter('All');
                          setTagFilter('All');
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] transition-colors ${
                          active
                            ? 'bg-[#EEF2FF] font-semibold text-[#4338CA]'
                            : 'font-medium text-[#4B5563] hover:bg-[#F3F4F6]/80 hover:text-[#111827]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={active ? 'text-[#4F46E5]' : 'text-[#6B7280]'}>
                            {bucket.id === 'all' ? (
                              <NoteFileIcon className="h-3.5 w-3.5" />
                            ) : bucket.id === 'pinned' ? (
                              <PinIcon className="h-3.5 w-3.5" />
                            ) : bucket.id === 'starred' ? (
                              <StarIcon className="h-3.5 w-3.5" />
                            ) : bucket.id === 'voice' ? (
                              <MicIcon className="h-3.5 w-3.5" />
                            ) : (
                              <ArchiveIcon className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span>{bucket.label}</span>
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            active
                              ? 'bg-[#E0E7FF] text-[#4338CA]'
                              : 'bg-[#F3F4F6] text-[#6B7280]'
                          }`}
                        >
                          {bucket.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notebooks (Office vs Personal vs Startup vs Finance) */}
              <div>
                <div className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                  Notebooks
                </div>
                <div className="space-y-0.5">
                  {(
                    [
                      'Office',
                      'Personal',
                      'Startup',
                      'Finance & Wealth',
                    ] as NoteScope[]
                  )
                    .filter((sc) => allowedScopes.includes(sc))
                    .map((sc) => {
                      const active = activeScopeFilter === sc;
                      return (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            setSmartBucket('all');
                            setScopeFilter(active ? 'All' : sc);
                            setFolderFilter('All');
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] transition-colors ${
                            active
                              ? 'bg-[#EEF2FF] font-semibold text-[#4338CA]'
                              : 'font-medium text-[#4B5563] hover:bg-[#F3F4F6]/80 hover:text-[#111827]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <FolderIcon
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span className="truncate">
                              {sc === 'Startup' ? 'Side Projects' : sc}
                            </span>
                          </span>
                          <span className="rounded-full bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] text-[#6B7280] tabular-nums">
                            {scopeCounts[sc]}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Projects Sub-Filter when inside Projects zone */}
              {!isPartner && state.activeZone === 'Projects' && projectTags.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                    Projects Filter
                  </div>
                  <div className="flex flex-wrap gap-1 px-1">
                    <button
                      type="button"
                      onClick={() => setProjectTagFilter('All')}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                        activeProjectTagFilter === 'All'
                          ? 'bg-[#0D9488] text-white'
                          : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                      }`}
                    >
                      All Projects
                    </button>
                    {projectTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setProjectTagFilter(tag)}
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                          activeProjectTagFilter === tag
                            ? 'bg-[#0D9488] text-white'
                            : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                </div>
              )}

              {/* Folders */}
              {folders.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                    Folders
                  </div>
                  <div className="space-y-0.5">
                    {folders.map((folder) => {
                      const active = activeFolderFilter === folder;
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() =>
                            setFolderFilter(active ? 'All' : folder)
                          }
                          className={`block w-full truncate rounded-full px-3 py-1 text-left text-[11.5px] transition-colors ${
                            active
                              ? 'bg-[#ECEEFE] font-semibold text-[#4338CA]'
                              : 'text-[#555752] hover:bg-white/60 hover:text-[#18191B]'
                          }`}
                        >
                          {folder}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tags */}
              {allTags.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
                    Tags
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {allTags.map(([tag]) => {
                      const active = activeTagFilter === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTagFilter(active ? 'All' : tag)}
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#18191B] text-white'
                              : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                          }`}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {isPartner ? (
              <div className="mt-4 rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/70 p-2.5 text-[11px] text-[#92400E]">
                Partner View active — Work &amp; private project notes hidden.
              </div>
            ) : isStrictOffice ? (
              <div className="mt-4 rounded-2xl border border-[#C7D2FE] bg-[#ECEEFE]/80 p-2.5 text-[11px] text-[#3730A3]">
                Work mode active — Personal, Side Project &amp; Finance notes hidden.
              </div>
            ) : state.appMode !== 'all' ? (
              <div className="mt-4 rounded-2xl border border-[#E5E7E0] bg-white p-2.5 text-[11px] text-[#6C6E68]">
                Showing {allowedScopes.join(' & ')} notes only.
              </div>
            ) : null}
          </aside>
        )}

        {/* PANE 2: NOTE LIST FEED */}
        {!focusZen && !railsCollapsed && (
          <section className="flex w-full shrink-0 flex-col overflow-hidden border-b border-[#E5E7EB] bg-white lg:w-[222px] lg:border-r lg:border-b-0 2xl:w-[244px]">
            <div className="space-y-2 border-b border-[#F3F4F6] p-2.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex flex-1 items-center">
                  <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search notes, tags, folders..."
                    aria-label="Search notes"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pr-3 pl-8 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setListFiltersOpen((v) => !v)}
                  title="Filter by tags"
                  aria-label="Toggle tag filters"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    listFiltersOpen || activeTagFilter !== 'All'
                      ? 'border-[#818CF8] bg-[#EEF2FF] text-[#4338CA]'
                      : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <FilterIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              {listFiltersOpen && allTags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {allTags.map(([tag]) => {
                    const active = activeTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setTagFilter(active ? 'All' : tag)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          active
                            ? 'bg-[#4F46E5] text-white'
                            : 'bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#6B7280]">
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums">
                    {filteredNotes.length}{' '}
                    {filteredNotes.length === 1 ? 'note' : 'notes'}
                  </span>
                  <DateRangeFilter
                    value={noteDateFilter}
                    onChange={setNoteDateFilter}
                    variant="popover"
                    align="left"
                    label="Date"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSortBy((s) => (s === 'updated' ? 'title' : 'updated'))
                  }
                  className="rounded-lg px-2 py-0.5 font-medium hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  Sort: {sortBy === 'updated' ? 'Recent' : 'Title'} ▾
                </button>
              </div>
              {isDateFilterActive(noteDateFilter) && (
                <div className="flex items-center justify-between rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-[10.5px] text-[#4338CA]">
                  <span>Filtering notes by date range</span>
                  <button
                    type="button"
                    onClick={() => setNoteDateFilter(DEFAULT_DATE_RANGE)}
                    className="font-semibold hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {filteredNotes.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
                  <p className="text-[13px] font-medium text-[#18191B]">
                    No matching notes
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6C6E68]">
                    Try another filter or create a new note.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCreateBlankNote()}
                    className="mt-3 rounded-full bg-[#18191B] px-3.5 py-1.5 text-[11.5px] font-medium text-white"
                  >
                    + New Note
                  </button>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isSelected = activeNote?.id === note.id;
                  const meta = SCOPE_META[note.scope];
                  const snippet = stripMarkdown(note.content) || 'No content yet…';
                  const checkTotal = note.checklist?.length ?? 0;
                  const checkDone =
                    note.checklist?.filter((c) => c.done).length ?? 0;

                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      className={`block w-full rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? 'border-[#818CF8] bg-[#F8FAFF] ring-1 ring-[#818CF8]/25'
                          : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:bg-[#FAFAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.pillBg} ${meta.pillText}`}
                        >
                          {note.scope}
                        </span>
                        <div className="flex items-center gap-1.5 text-[10.5px] text-[#8C8E87] tabular-nums">
                          {note.pinned && (
                            <span className="rounded bg-[#ECEEFE] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#4338CA]">
                              Pinned
                            </span>
                          )}
                          {note.starred && (
                            <span className="text-[#D97706]">★</span>
                          )}
                          <span>{formatRelativeDate(note.updatedAt)}</span>
                        </div>
                      </div>

                      <div className="mt-1.5 truncate text-[13px] font-semibold text-[#18191B]">
                        {note.title || 'Untitled Note'}
                      </div>

                      <div className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#6C6E68]">
                        {snippet}
                      </div>

                      {(checkTotal > 0 ||
                        (note.audioClips?.length ?? 0) > 0 ||
                        note.tags.length > 0) && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                          {(note.audioClips?.length ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECEEFE] px-2 py-0.5 font-semibold text-[#4338CA] tabular-nums">
                              <MicIcon className="h-2.5 w-2.5" />
                              {note.audioClips?.length} voice
                            </span>
                          )}
                          {checkTotal > 0 && (
                            <span className="rounded-full bg-[#F3F4EE] px-2 py-0.5 font-medium text-[#18191B] tabular-nums">
                              {checkDone}/{checkTotal} tasks
                            </span>
                          )}
                          {note.tags.slice(0, 2).map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-[#F3F4EE] px-2 py-0.5 text-[#6C6E68]"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* PANE 3: RICH DISTRACTION-FREE EDITOR CANVAS */}
        <section
          aria-label="Note Editor"
          className="flex min-w-0 flex-1 flex-col bg-white"
        >
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="rounded-full bg-[#F3F4EE] px-3.5 py-1 text-[11px] font-medium text-[#6C6E68]">
                Notes
              </div>
              <h2 className="mt-2.5 text-[16px] font-semibold text-[#18191B]">
                Select a note or create a fresh one
              </h2>
              <p className="mt-1 max-w-sm text-[12.5px] text-[#6C6E68]">
                {isStrictOffice
                  ? 'Keep work meetings, guides, and action items organized without personal clutter.'
                  : 'Keep work meetings, guides, personal journals, and trip lists neatly organized.'}
              </p>
              <button
                type="button"
                onClick={() => handleCreateBlankNote()}
                className="mt-4 rounded-full bg-[#18191B] px-5 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
              >
                + Create Note
              </button>
            </div>
          ) : (
            <>
              {/* Sticky Editor Control Bar & Formatting Toolbar */}
              <div className="sticky top-0 z-20 shrink-0 bg-white/95 backdrop-blur-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F4F6] px-4 py-1.5">
                <div className="flex shrink-0 items-center gap-1.5">
                  {!focusZen && (
                    <button
                      type="button"
                      onClick={() => setRailsCollapsed((v) => !v)}
                      title={railsCollapsed ? 'Show notebooks & note list' : 'Expand writing space'}
                      className={`hidden h-7 w-7 items-center justify-center rounded-lg border transition lg:inline-flex ${
                        railsCollapsed
                          ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]'
                          : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]'
                      }`}
                    >
                      <RiSideBarLine className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <select
                    aria-label="Note Scope"
                    value={activeNote.scope}
                    onChange={(e) =>
                      updateNote(activeNote.id, {
                        scope: e.target.value as NoteScope,
                      })
                    }
                    className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[11px] font-semibold text-[#111827]"
                  >
                    {(allowedScopes.includes('Office') ||
                      activeNote.scope === 'Office') && (
                      <option value="Office">Office</option>
                    )}
                    {(allowedScopes.includes('Personal') ||
                      activeNote.scope === 'Personal') && (
                      <option value="Personal">Personal</option>
                    )}
                    {(allowedScopes.includes('Startup') ||
                      activeNote.scope === 'Startup') && (
                      <option value="Startup">Side Projects</option>
                    )}
                    {(allowedScopes.includes('Finance & Wealth') ||
                      activeNote.scope === 'Finance & Wealth') && (
                      <option value="Finance & Wealth">Finance &amp; Wealth</option>
                    )}
                  </select>

                  <span className="text-[12px] text-[#D1D5DB]">/</span>

                  <input
                    type="text"
                    aria-label="Note Folder"
                    list="cadence-note-folders"
                    value={activeNote.folder}
                    onChange={(e) =>
                      updateNote(activeNote.id, { folder: e.target.value })
                    }
                    placeholder="Folder..."
                    className="w-20 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] text-[#4B5563] focus:border-[#4F46E5] focus:text-[#111827] focus:outline-none 2xl:w-28"
                  />
                  <datalist id="cadence-note-folders">
                    {folders.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>

                  <div className="ml-1 inline-flex rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] p-0.5">
                    {(
                      [
                        { id: 'preview', label: 'Formatted' },
                        { id: 'write', label: 'Markdown' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEditorMode(m.id)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          editorMode === m.id
                            ? 'bg-[#4F46E5] text-white'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <span
                    title={
                      cloudSyncStatus === 'synced'
                        ? 'Saved to Supabase and synced across devices'
                        : cloudSyncStatus === 'syncing'
                          ? 'Saving changes in real time...'
                          : cloudSyncStatus === 'error'
                            ? 'Cloud sync error — saved locally'
                            : 'Saved locally (sign in for Supabase realtime sync)'
                    }
                    className={`ml-1 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                      cloudSyncStatus === 'synced'
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : cloudSyncStatus === 'syncing'
                          ? 'bg-[#EEF2FF] text-[#4338CA]'
                          : cloudSyncStatus === 'error'
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        cloudSyncStatus === 'synced'
                          ? 'bg-[#10B981]'
                          : cloudSyncStatus === 'syncing'
                            ? 'animate-pulse bg-[#4F46E5]'
                            : cloudSyncStatus === 'error'
                              ? 'bg-[#EF4444]'
                              : 'bg-[#94A3B8]'
                      }`}
                    />
                    {cloudSyncStatus === 'synced'
                      ? 'Synced'
                      : cloudSyncStatus === 'syncing'
                        ? 'Saving…'
                        : cloudSyncStatus === 'error'
                          ? 'Sync Error'
                          : 'Local'}
                  </span>
                </div>

                <div className="relative flex shrink-0 items-center gap-1">
                  {feedback && (
                    <span className="mr-1 hidden rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-medium text-[#15803D] xl:inline">
                      {feedback}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleNotePin(activeNote.id)}
                    title={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    className={`rounded-lg border p-1.5 transition-colors ${
                      activeNote.pinned
                        ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {activeNote.pinned ? (
                      <PinFilledIcon className="h-3.5 w-3.5" />
                    ) : (
                      <PinIcon className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleNoteStar(activeNote.id)}
                    title="Favorite"
                    aria-label={activeNote.starred ? 'Unstar note' : 'Star note'}
                    className={`rounded-lg border p-1.5 transition-colors ${
                      activeNote.starred
                        ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#D97706]'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {activeNote.starred ? (
                      <StarFilledIcon className="h-3.5 w-3.5" />
                    ) : (
                      <StarIcon className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setFocusZen((z) => !z)}
                    title={focusZen ? 'Exit Focus Mode' : 'Focus Mode'}
                    aria-label={focusZen ? 'Exit Focus Mode' : 'Focus Mode'}
                    className={`rounded-lg border p-1.5 transition-colors ${
                      focusZen
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <ExpandIcon className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                  >
                    <CopyIcon className="h-3.5 w-3.5 text-[#6B7280]" />
                    <span>Copy MD</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteNote(activeNote.id)}
                    aria-label="Delete note"
                    className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-[#6B7280] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    aria-label="More note actions"
                    className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-[#6B7280] hover:text-[#111827]"
                  >
                    <MoreIcon className="h-3.5 w-3.5" />
                  </button>

                  {moreMenuOpen && (
                    <div className="absolute top-full right-0 z-20 mt-1.5 w-44 rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          toggleNoteArchive(activeNote.id);
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        <ArchiveIcon className="h-3.5 w-3.5 text-[#6B7280]" />
                        <span>{activeNote.archived ? 'Restore Note' : 'Archive Note'}</span>
                      </button>
                      {!isStrictWorkOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            updateNote(activeNote.id, {
                              sharedWithPartner: !activeNote.sharedWithPartner,
                            });
                            setMoreMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[#374151] hover:bg-[#F3F4F6]"
                        >
                          <span>Share in Partner View</span>
                          <span className="text-[10.5px] font-semibold text-[#4F46E5]">
                            {activeNote.sharedWithPartner ? 'On' : 'Off'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Always-Accessible Formatting & Voice Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#F3F4F6] bg-white px-4 py-1.5">
                <div className="flex flex-wrap items-center gap-0.5">
                  <button
                    type="button"
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo"
                    disabled={!canUndo}
                    onClick={handleUndoNote}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <UndoIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                    aria-label="Redo"
                    disabled={!canRedo}
                    onClick={handleRedoNote}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <RedoIcon className="h-3.5 w-3.5" />
                  </button>

                  <span className="mx-1 h-4 w-[1px] bg-[#E5E7EB]" />

                  <button
                    type="button"
                    title="Heading 1"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('# ')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    H1
                  </button>
                  <button
                    type="button"
                    title="Heading 2"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('## ')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    title="Bold (Ctrl+B)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyInlineWrap('**', '**', 'bold text')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    title="Italic (Ctrl+I)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyInlineWrap('*', '*', 'italic text')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold italic text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    I
                  </button>
                  <button
                    type="button"
                    title="Underline (Ctrl+U)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyInlineWrap('<u>', '</u>', 'underlined')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold underline text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    U
                  </button>

                  <span className="mx-1 h-4 w-[1px] bg-[#E5E7EB]" />

                  <button
                    type="button"
                    title="Bullet list"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('- ')}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <ListBulletIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Add checklist item"
                    onClick={() => {
                      addNoteChecklistItem(activeNote.id, 'New action item');
                      flash('Added checklist item');
                    }}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <ChecklistIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Numbered list"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('1. ')}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <ListNumberIcon className="h-3.5 w-3.5" />
                  </button>

                  <span className="mx-1 h-4 w-[1px] bg-[#E5E7EB]" />

                  <button
                    type="button"
                    title="Highlight Callout"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('> ')}
                    className="rounded px-1.5 py-1 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    ”
                  </button>
                  <button
                    type="button"
                    title="Divider"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertSnippet('\n---\n')}
                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    —
                  </button>
                  <button
                    type="button"
                    title="Add Link to Selected Text (Ctrl+K)"
                    aria-label="Add link"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={openLinkFormatter}
                    className={`rounded p-1 transition-colors ${
                      linkDraft?.open
                        ? 'bg-[#EEF2FF] text-[#4338CA]'
                        : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                    }`}
                  >
                    <LinkIcon className="h-3.5 w-3.5" />
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      title="Insert or edit table"
                      aria-label="Insert table"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setTableMenuOpen((v) => !v)}
                      className={`rounded p-1 transition-colors ${
                        tableMenuOpen
                          ? 'bg-[#EEF2FF] text-[#4338CA]'
                          : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                      }`}
                    >
                      <RiTable2 className="h-3.5 w-3.5" />
                    </button>
                    {tableMenuOpen && (
                      <div className="absolute left-0 top-full z-30 mt-1.5 w-44 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-lg">
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Insert Table
                        </div>
                        <div className="grid grid-cols-3 gap-1 px-1 pb-1.5">
                          {[
                            [2, 2],
                            [3, 3],
                            [4, 4],
                          ].map(([r, c]) => (
                            <button
                              key={`${r}x${c}`}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => insertTable(r, c)}
                              className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1 text-[11px] font-semibold text-[#111827] hover:border-[#4F46E5] hover:bg-[#EEF2FF] hover:text-[#4338CA]"
                            >
                              {r}×{c}
                            </button>
                          ))}
                        </div>
                        <div className="border-t border-[#F1F5F9] pt-1">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={addRowToLastTable}
                            className="block w-full rounded-lg px-2 py-1 text-left text-[11.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                          >
                            + Add Row
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={addColToLastTable}
                            className="block w-full rounded-lg px-2 py-1 text-left text-[11.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                          >
                            + Add Column
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={voice.isRecordingAudio}
                    onClick={() => voice.toggleDictation('en-IN')}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                      voice.isDictating && !voice.isRecordingAudio
                        ? 'border-[#FECDD3] bg-[#FEE2E2] text-[#B91C1C]'
                        : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    {voice.isDictating && !voice.isRecordingAudio ? (
                      <>
                        <StopIcon className="h-3 w-3" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <MicIcon className="h-3 w-3 text-[#4F46E5]" />
                        <span>Dictate (Voice)</span>
                      </>
                    )}
                  </button>

                  {!voice.isRecordingAudio ? (
                    <button
                      type="button"
                      onClick={() => void voice.startAudioRecording()}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                    >
                      <VolumeIcon className="h-3 w-3 text-[#059669]" />
                      <span>Record Voice Note</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECDD3] bg-[#FEE2E2] px-2 py-1 text-[11px] font-semibold text-[#B91C1C] tabular-nums">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#DC2626]" />
                      <span>{formatClipDuration(voice.elapsedSec)}</span>
                      <button
                        type="button"
                        onClick={() => void handleStopAndSaveVoiceNote()}
                        className="rounded bg-[#111827] px-1.5 py-0.5 text-[10px] font-medium text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => voice.cancelAudioRecording()}
                        className="rounded px-1 py-0.5 text-[10px] text-[#7F1D1D] hover:bg-white/60"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSendToFocusTask()}
                    className="whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                  >
                    + Add Task
                  </button>
                </div>
              </div>

              {/* Inline Link Bar (Preserves Selected Text & Wraps cleanly) */}
              {linkDraft?.open && (
                <form
                  onSubmit={handleApplyLink}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setLinkDraft(null);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2 border-b border-[#C7D2FE] bg-[#EEF2FF]/70 px-4 py-2 text-[12px]"
                >
                  <span className="text-[11px] font-semibold text-[#4338CA]">
                    Add Link:
                  </span>
                  <input
                    ref={linkLabelInputRef}
                    type="text"
                    value={linkDraft.label}
                    onChange={(e) =>
                      setLinkDraft((prev) =>
                        prev ? { ...prev, label: e.target.value } : prev
                      )
                    }
                    placeholder="Link text..."
                    aria-label="Link display text"
                    className="w-36 rounded-lg border border-[#C7D2FE] bg-white px-2.5 py-1 text-[12px] text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                  />
                  <input
                    ref={linkUrlInputRef}
                    type="text"
                    value={linkDraft.url}
                    onChange={(e) =>
                      setLinkDraft((prev) =>
                        prev ? { ...prev, url: e.target.value } : prev
                      )
                    }
                    placeholder="https://example.com"
                    aria-label="Link URL"
                    className="min-w-[180px] flex-1 rounded-lg border border-[#C7D2FE] bg-white px-2.5 py-1 text-[12px] text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#4F46E5] px-3 py-1 text-[11.5px] font-medium text-white hover:bg-[#4338CA]"
                  >
                    Apply Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkDraft(null)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#6B7280] hover:text-[#111827]"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {/* Live Voice Status / Error Strip */}
              {(voice.isDictating || voice.interimTranscript || voice.voiceError) && (
                <div className="border-b border-[#EAECE5] bg-[#ECEEFE]/60 px-5 py-2 text-[12px]">
                  {voice.voiceError ? (
                    <div className="flex items-center justify-between gap-2 text-[#B91C1C]">
                      <span>{voice.voiceError}</span>
                      <button
                        type="button"
                        onClick={() => voice.setVoiceError(null)}
                        className="text-[11px] font-semibold underline"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-[#4338CA]">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#4F46E5]" />
                      <span className="font-semibold">Listening…</span>
                      <span className="truncate italic text-[#374151]">
                        {voice.interimTranscript ||
                          'Speak clearly to dictate directly into your note'}
                      </span>
                    </div>
                  )}
                </div>
              )}
              </div>

              {/* Writing Surface */}
              <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-7 sm:py-5">
                <div className="mx-auto max-w-none space-y-4">
                  <input
                    type="text"
                    value={activeNote.title}
                    onChange={(e) =>
                      commitNoteChange({ title: e.target.value }, 'typing')
                    }
                    onKeyDown={(e) => {
                      const mod = e.ctrlKey || e.metaKey;
                      if (!mod) return;
                      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
                        e.preventDefault();
                        handleUndoNote();
                      } else if (
                        e.key.toLowerCase() === 'y' ||
                        (e.key.toLowerCase() === 'z' && e.shiftKey)
                      ) {
                        e.preventDefault();
                        handleRedoNote();
                      }
                    }}
                    placeholder="Untitled Note..."
                    aria-label="Note title"
                    className="w-full border-none bg-transparent text-2xl font-semibold tracking-[-0.02em] text-[#18191B] placeholder:text-[#C4C6BE] focus:outline-none"
                  />

                  {/* Inline Tags Strip */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeNote.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-md bg-[#F3F4F6] px-2.5 py-0.5 text-[11.5px] font-medium text-[#4B5563]"
                      >
                        #{tag}
                        <button
                          type="button"
                          onClick={() =>
                            updateNote(activeNote.id, {
                              tags: activeNote.tags.filter((t) => t !== tag),
                            })
                          }
                          aria-label={`Remove tag ${tag}`}
                          className="ml-0.5 text-[#9CA3AF] hover:text-red-600"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <form onSubmit={handleAddTag} className="inline-flex">
                      <input
                        type="text"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        placeholder="+ Add tag"
                        className="w-24 rounded-md border border-dashed border-[#D1D5DB] bg-transparent px-2.5 py-0.5 text-[11px] text-[#6B7280] placeholder:text-[#9CA3AF] focus:w-32 focus:border-[#4F46E5] focus:outline-none"
                      />
                    </form>
                  </div>

                  <div className="text-[11.5px] text-[#9CA3AF] tabular-nums">
                    {formatFullTimestamp(activeNote.createdAt)} · Updated by{' '}
                    {state.settings.userName}
                  </div>

                  {/* Markdown Source Editor OR Live Formatted Rich-Text Editor */}
                  {editorMode === 'write' ? (
                    <textarea
                      ref={textareaRef}
                      value={activeNote.content}
                      onChange={(e) =>
                        commitNoteChange({ content: e.target.value }, 'typing')
                      }
                      onKeyDown={(e) => {
                        const mod = e.ctrlKey || e.metaKey;
                        if (!mod) return;
                        const k = e.key.toLowerCase();
                        if (k === 'z' && !e.shiftKey) {
                          e.preventDefault();
                          handleUndoNote();
                        } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
                          e.preventDefault();
                          handleRedoNote();
                        } else if (k === 'b') {
                          e.preventDefault();
                          applyInlineWrap('**', '**', 'bold text');
                        } else if (k === 'i') {
                          e.preventDefault();
                          applyInlineWrap('*', '*', 'italic text');
                        } else if (k === 'u') {
                          e.preventDefault();
                          applyInlineWrap('<u>', '</u>', 'underlined');
                        } else if (k === 'k') {
                          e.preventDefault();
                          e.stopPropagation();
                          openLinkFormatter();
                        }
                      }}
                      placeholder="Start writing… Select text & use formatting buttons or Ctrl+B / Ctrl+I / Ctrl+K / Ctrl+Z."
                      rows={12}
                      aria-label="Note body"
                      className="w-full resize-y border-none bg-transparent text-[14.5px] leading-[1.75] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  ) : (
                    <div className="relative min-h-[220px]">
                      {!activeNote.content.trim() && (
                        <div className="pointer-events-none absolute top-0 left-0 text-[14px] text-[#9CA3AF]">
                          Click anywhere to write &amp; format directly… (Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+Z)
                        </div>
                      )}
                      <div
                        ref={richEditorRef}
                        contentEditable
                        suppressContentEditableWarning
                        role="textbox"
                        aria-multiline="true"
                        aria-label="Formatted note editor"
                        onInput={() => syncRichDomToNote('typing')}
                        onMouseUp={captureRichSelection}
                        onKeyUp={captureRichSelection}
                        onBlur={captureRichSelection}
                        onPaste={(e) => {
                          const rawHtml = e.clipboardData?.getData('text/html');
                          if (!rawHtml || !rawHtml.trim()) return;
                          const cleaned = sanitizePastedHtml(rawHtml);
                          if (!cleaned) return;
                          e.preventDefault();
                          captureRichSelection();
                          const inserted = document.execCommand('insertHTML', false, cleaned);
                          if (!inserted) {
                            const sel = window.getSelection();
                            if (sel && sel.rangeCount > 0) {
                              const range = sel.getRangeAt(0);
                              range.deleteContents();
                              const frag = range.createContextualFragment(cleaned);
                              range.insertNode(frag);
                              sel.collapseToEnd();
                            }
                          }
                          syncRichDomToNote('typing');
                        }}
                        onClick={(e) => {
                          const anchor = (e.target as HTMLElement).closest('a');
                          if (anchor && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            window.open(anchor.href, '_blank', 'noreferrer');
                          }
                        }}
                        onKeyDown={(e) => {
                          const mod = e.ctrlKey || e.metaKey;
                          if (!mod) return;
                          const k = e.key.toLowerCase();
                          if (k === 'z' && !e.shiftKey) {
                            e.preventDefault();
                            handleUndoNote();
                          } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
                            e.preventDefault();
                            handleRedoNote();
                          } else if (k === 'b') {
                            e.preventDefault();
                            applyInlineWrap('**', '**', 'bold text');
                          } else if (k === 'i') {
                            e.preventDefault();
                            applyInlineWrap('*', '*', 'italic text');
                          } else if (k === 'u') {
                            e.preventDefault();
                            applyInlineWrap('<u>', '</u>', 'underlined');
                          } else if (k === 'k') {
                            e.preventDefault();
                            e.stopPropagation();
                            openLinkFormatter();
                          }
                        }}
                        className="min-h-[380px] space-y-1.5 text-[14.5px] leading-[1.75] text-[#111827] focus:outline-none [&_a]:cursor-pointer [&_a]:text-[#4F46E5] [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:my-2 [&_blockquote]:rounded-xl [&_blockquote]:border [&_blockquote]:border-[#C7D2FE] [&_blockquote]:bg-[#EEF2FF]/75 [&_blockquote]:px-3.5 [&_blockquote]:py-2 [&_blockquote]:text-[13.5px] [&_blockquote]:font-medium [&_blockquote]:text-[#3730A3] [&_code]:rounded [&_code]:bg-[#F3F4F6] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12px] [&_code]:text-[#4338CA] [&_em]:italic [&_h2]:mt-3 [&_h2]:mb-1 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_h2]:text-[#18191B] [&_h3]:mt-2.5 [&_h3]:mb-1 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-[#18191B] [&_h4]:mt-2 [&_h4]:mb-0.5 [&_h4]:text-[13.5px] [&_h4]:font-semibold [&_h4]:text-[#4B5563] [&_hr]:my-4 [&_hr]:border-[#EAECE5] [&_ol]:list-decimal [&_ol]:space-y-0.5 [&_ol]:pl-5 [&_p]:min-h-[1.2em] [&_strong]:font-semibold [&_strong]:text-[#111827] [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-lg [&_table]:border [&_table]:border-[#E5E7EB] [&_td]:border [&_td]:border-[#E5E7EB] [&_td]:px-3 [&_td]:py-2 [&_td]:text-[13px] [&_th]:border [&_th]:border-[#E5E7EB] [&_th]:bg-[#F8FAFC] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-[12px] [&_th]:font-semibold [&_th]:text-[#111827] [&_tr:hover_td]:bg-[#FAFAFC] [&_u]:underline [&_u]:decoration-[#4F46E5]/60 [&_u]:underline-offset-2 [&_ul]:list-disc [&_ul]:space-y-0.5 [&_ul]:pl-5"
                      />
                    </div>
                  )}

                  {/* Inline Action Items Checklist */}
                  {(() => {
                    const list = activeNote.checklist ?? [];
                    const done = list.filter((c) => c.done).length;
                    const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0;
                    return (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFC] px-4 py-3">
                    <div className={`flex flex-wrap items-center justify-between gap-2 ${checklistOpen ? 'mb-3' : ''}`}>
                      <button
                        type="button"
                        onClick={() => setChecklistOpen((v) => !v)}
                        className="flex flex-wrap items-center gap-2.5 text-left"
                      >
                        <RiArrowDownSLine
                          className={`h-4 w-4 text-[#6B7280] transition-transform ${checklistOpen ? 'rotate-0' : '-rotate-90'}`}
                        />
                        <span className="text-[12.5px] font-semibold text-[#111827]">
                          Action Items Checklist ({done}/{list.length})
                        </span>
                        {list.length > 0 && (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E5E7EB]">
                              <div
                                className="h-full rounded-full bg-[#4F46E5] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                              {pct}%
                            </span>
                          </div>
                        )}
                      </button>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('dashboard')}
                          className="text-[11.5px] font-medium text-[#4F46E5] hover:underline"
                        >
                          View Home Queue
                        </button>
                      )}
                    </div>

                    {checklistOpen && (
                      <>
                    {(activeNote.checklist ?? []).length > 0 && (
                      <ul className="mb-3 divide-y divide-[#EAECE5] rounded-xl border border-[#E5E7E0] bg-white">
                        {(activeNote.checklist ?? []).map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                toggleNoteChecklistItem(activeNote.id, item.id)
                              }
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <span
                                aria-hidden="true"
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  item.done
                                    ? 'border-[#4F46E5] bg-[#4F46E5]'
                                    : 'border-[#D1D5DB] bg-white'
                                }`}
                              >
                                {item.done && (
                                  <span className="h-1.5 w-2 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                                )}
                              </span>
                              <span
                                className={`truncate text-[12.5px] ${
                                  item.done
                                    ? 'text-[#8C8E87] line-through'
                                    : 'text-[#18191B]'
                                }`}
                              >
                                {item.text}
                              </span>
                            </button>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {!item.done && (
                                <button
                                  type="button"
                                  onClick={() => handleSendToFocusTask(item.text)}
                                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-2 py-0.5 text-[10.5px] font-medium text-[#18191B] hover:bg-[#ECEEFE] hover:text-[#4338CA]"
                                >
                                  + Queue
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  deleteNoteChecklistItem(activeNote.id, item.id)
                                }
                                aria-label={`Delete checklist item ${item.text}`}
                                className="rounded p-1 text-[#9CA3AF] hover:text-red-600"
                              >
                                <TrashIcon className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form onSubmit={handleAddCheck} className="flex gap-2">
                      <input
                        type="text"
                        value={newCheckInput}
                        onChange={(e) => setNewCheckInput(e.target.value)}
                        placeholder="Add action item or follow-up..."
                        className="flex-1 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] text-[#18191B] placeholder:text-[#8C8E87]"
                      />
                      <button
                        type="submit"
                        className="rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[11.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                      >
                        + Add Item
                      </button>
                    </form>
                      </>
                    )}
                  </div>
                    );
                  })()}

                  {/* Voice Notes & Audio Memos Block */}
                  <div className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-3">
                    <div className={`flex flex-wrap items-center justify-between gap-2 ${mediaOpen ? 'mb-2.5' : ''}`}>
                      <button
                        type="button"
                        onClick={() => setMediaOpen((v) => !v)}
                        className="flex flex-wrap items-center gap-2 text-left"
                      >
                        <RiArrowDownSLine
                          className={`h-4 w-4 text-[#6B7280] transition-transform ${mediaOpen ? 'rotate-0' : '-rotate-90'}`}
                        />
                        <span className="text-[12px] font-semibold text-[#18191B]">
                          Voice Memos, Images &amp; Files (
                          {(activeNote.audioClips?.length ?? 0) +
                            (activeNote.attachments?.length ?? 0)}
                          )
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5">
                        {!voice.isRecordingAudio ? (
                          <button
                            type="button"
                            onClick={() => void voice.startAudioRecording()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                          >
                            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
                            <span>Record Audio</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStopAndSaveVoiceNote()}
                            className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-3 py-1 text-[11px] font-medium text-white"
                          >
                            <StopIcon className="h-3 w-3" />
                            <span>
                              Save ({formatClipDuration(voice.elapsedSec)})
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => imageUploadRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                        >
                          <UploadIcon className="h-3 w-3 text-[#4F46E5]" />
                          <span>Attach File / Image</span>
                        </button>
                        <input
                          ref={imageUploadRef}
                          type="file"
                          accept="*/*"
                          onChange={handleAttachNoteFile}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => audioUploadRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                        >
                          <UploadIcon className="h-3 w-3 text-[#6B7280]" />
                          <span>Attach Audio File</span>
                        </button>
                        <input
                          ref={audioUploadRef}
                          type="file"
                          accept="audio/*"
                          onChange={handleAttachAudioFile}
                          className="hidden"
                        />
                      </div>
                    </div>

                    {mediaOpen && (
                      <>
                    {(activeNote.audioClips?.length ?? 0) === 0 ? (
                      <p className="text-[11.5px] text-[#6C6E68]">
                        No voice memos yet. Record live audio with auto-transcription or attach an existing voice memo file.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {(activeNote.audioClips ?? []).map((clip) => (
                          <VoiceClipCard
                            key={clip.id}
                            clip={clip}
                            googleAccessToken={googleAccessToken}
                            cloudUserId={user?.id}
                            onConnectDrive={handleConnectDriveQuick}
                            loadClip={() =>
                              loadCachedOrDriveFile({
                                storageId: clip.id,
                                fileName: `${clip.label}.webm`,
                                fileType: clip.mimeType,
                                inlineDataUrl: clip.inlineDataUrl,
                                driveFileId: clip.driveFileId,
                              })
                            }
                            onDelete={() =>
                              deleteNoteAudioClip(activeNote.id, clip.id)
                            }
                          />
                        ))}
                      </div>
                    )}

                    {/* Images & File Attachments (Visual Previews + Cloud) */}
                    {(activeNote.attachments?.length ?? 0) > 0 && (
                      <div className="mt-4 border-t border-[#EAECE5] pt-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6C6E68]">
                            Images &amp; Files ({activeNote.attachments?.length ?? 0})
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {(activeNote.attachments ?? []).map((att) => (
                            <NoteAttachmentCard
                              key={att.id}
                              att={att}
                              googleAccessToken={googleAccessToken}
                              cloudUserId={user?.id}
                              onConnectDrive={handleConnectDriveQuick}
                              loadAttachment={() =>
                                loadCachedOrDriveFile({
                                  storageId: att.id,
                                  fileName: att.fileName,
                                  fileType: att.mimeType,
                                  inlineDataUrl: att.inlineDataUrl,
                                  driveFileId: att.driveFileId,
                                })
                              }
                              onPreview={() => void openNoteAttachmentPreview(att)}
                              onDelete={() =>
                                deleteNoteAttachment(activeNote.id, att.id)
                              }
                            />
                          ))}
                        </div>
                      </div>
                    )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {attachmentPreview && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
                  onClick={() => setAttachmentPreview(null)}
                >
                  <div
                    className="w-full max-w-2xl rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 pb-3">
                      <div className="truncate text-[14px] font-semibold text-[#111827]">
                        {attachmentPreview.att.fileName}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachmentPreview(null)}
                        className="rounded-lg px-2 py-1 text-xs text-[#6B7280] hover:bg-[#F3F4F6]"
                      >
                        ✕
                      </button>
                    </div>
                    {attachmentPreview.dataUrl ? (
                      attachmentPreview.att.mimeType.startsWith('image/') ? (
                        <img
                          src={attachmentPreview.dataUrl}
                          alt={attachmentPreview.att.fileName}
                          className="max-h-[70vh] w-full rounded-xl border border-[#E5E7EB] object-contain"
                        />
                      ) : (
                        <iframe
                          title={attachmentPreview.att.fileName}
                          src={attachmentPreview.dataUrl}
                          className="h-[65vh] w-full rounded-xl border border-[#E5E7EB]"
                        />
                      )
                    ) : attachmentPreview.needsDriveAuth ? (
                      <div className="space-y-2.5 rounded-xl border border-dashed border-[#C7D2FE] bg-[#EEF2FF]/60 p-6 text-center text-xs">
                        <p className="font-medium text-[#111827]">
                          Stored in Google Drive. Sign in on this device to load &amp; cache locally.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await connectGoogleCalendarOAuth();
                            if (res.ok) {
                              window.setTimeout(() => {
                                void openNoteAttachmentPreview(attachmentPreview.att);
                              }, 150);
                            }
                          }}
                          className="rounded-lg bg-[#4F46E5] px-4 py-1.5 font-medium text-white hover:bg-[#4338CA]"
                        >
                          Connect Google Drive &amp; Load
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center text-xs text-[#6B7280]">
                        {attachmentPreview.error ?? 'Loading attachment...'}
                      </div>
                    )}
                    <div className="mt-3 flex justify-end gap-2">
                      {attachmentPreview.att.driveWebViewLink && (
                        <a
                          href={attachmentPreview.att.driveWebViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-1.5 text-xs font-medium text-[#4338CA]"
                        >
                          Open in Drive ↗
                        </a>
                      )}
                      {attachmentPreview.dataUrl && (
                        <a
                          href={attachmentPreview.dataUrl}
                          download={attachmentPreview.att.fileName}
                          className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-xs font-medium text-white"
                        >
                          Download
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quiet Word Count & Timestamp Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAECE5] bg-[#FAFBF8] px-5 py-2 text-[11px] text-[#6C6E68] tabular-nums">
                <span>
                  {wordCount} words · {readMinutes} min read · Saved locally
                </span>
                <span>
                  Updated{' '}
                  {new Date(activeNote.updatedAt).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
