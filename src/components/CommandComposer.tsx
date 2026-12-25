import { AnimatePresence, motion } from 'framer-motion';
import React, { useMemo, useRef, useState } from 'react';
import { RiAttachment2, RiFileTextLine } from 'react-icons/ri';
import type { ViewId } from '../types/cadence';
import {
  COPILOT_ZONE_STYLES,
  type CopilotEntityMention,
  type CopilotFileAttachment,
  type CopilotModelId,
} from '../types/copilot';
import { CloseIcon, MicIcon, StopIcon } from './Icons';

interface SlashCommandItem {
  command: string;
  description: string;
  template: string;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    command: '/task',
    description: 'Create & route a task to a zone',
    template: '/task ',
  },
  {
    command: '/schedule',
    description: 'Block or shift calendar time',
    template: '/schedule ',
  },
  {
    command: '/expense',
    description: 'Log a financial transaction or reserve allocation',
    template: '/expense ',
  },
  {
    command: '/rebalance',
    description: 'Reschedule tasks based on delays or energy mode',
    template: '/rebalance ',
  },
  {
    command: '/briefing',
    description: 'Generate cross-zone priority briefing',
    template: '/briefing ',
  },
];

export function getContextChipsForView(view: ViewId): string[] {
  switch (view) {
    case 'assets':
      return [
        'Model ROI if rent +10%',
        'Check land reserve gap',
        'Log asset payment',
      ];
    case 'calendar':
      return [
        'Check 48h conflicts',
        'Work ran late (+45m)',
        'Schedule 45m focus block today at 9pm',
      ];
    case 'finance':
      return [
        'Log ₹1,200 expense',
        'Check Emergency Fund gap',
        'Review money, Groww & projects',
      ];
    case 'reports':
      return [
        'Check 48h conflicts & load',
        'What should I consider first?',
        'Work ran late (+45m)',
      ];
    case 'startups':
    case 'career':
      return [
        'What should I consider first?',
        '/task Add follow-up sprint task',
        'Work ran late (+45m)',
      ];
    case 'notes':
      return [
        '/task Turn recent note into task',
        'What should I consider first?',
        'Check 48h conflicts',
      ];
    default:
      return [
        'What should I consider first?',
        'Check 48h conflicts',
        'Work ran late (+45m)',
      ];
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface CommandComposerProps {
  currentView: ViewId;
  input: string;
  onChangeInput: (val: string) => void;
  loading: boolean;
  modelId: CopilotModelId;
  onChangeModelId: (m: CopilotModelId) => void;
  entities: CopilotEntityMention[];
  attachedMentions: CopilotEntityMention[];
  onAttachMention: (entity: CopilotEntityMention) => void;
  onRemoveMention: (entityId: string) => void;
  attachedFiles?: CopilotFileAttachment[];
  onAttachFiles?: (files: CopilotFileAttachment[]) => void;
  onRemoveFile?: (fileId: string) => void;
  suggestedPrompts?: string[];
  onSend: (prompt: string) => void;
}

async function readFilesForCopilot(fileList: FileList | File[]): Promise<CopilotFileAttachment[]> {
  const arr = Array.from(fileList);
  const results: CopilotFileAttachment[] = [];
  for (const file of arr.slice(0, 5)) {
    const id = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const isImg = file.type.startsWith('image/');
    if (isImg) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      results.push({
        id,
        name: file.name,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        kind: 'image',
        dataUrl,
        base64Data,
      });
    } else {
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|xml|html|log|ts|tsx|js|py)$/i.test(file.name);
      let textPreview = '';
      if (isTextLike && file.size <= 512 * 1024) {
        textPreview = (await file.text()).slice(0, 12000);
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.readAsDataURL(file);
        });
        const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
        results.push({
          id,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          kind: 'document',
          base64Data: file.size <= 4 * 1024 * 1024 ? base64Data : undefined,
          textPreview: `[Binary document: ${file.name}, ${(file.size / 1024).toFixed(1)} KB]`,
        });
        continue;
      }
      results.push({
        id,
        name: file.name,
        mimeType: file.type || 'text/plain',
        sizeBytes: file.size,
        kind: 'document',
        textPreview,
      });
    }
  }
  return results;
}

export function CommandComposer({
  currentView,
  input,
  onChangeInput,
  loading,
  modelId,
  onChangeModelId,
  entities,
  attachedMentions,
  onAttachMention,
  onRemoveMention,
  attachedFiles = [],
  onAttachFiles,
  onRemoveFile,
  suggestedPrompts,
  onSend,
}: CommandComposerProps) {
  const [menuMode, setMenuMode] = useState<'none' | 'slash' | 'mention'>('none');
  const [menuFilter, setMenuFilter] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [recording, setRecording] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const contextChips = useMemo(
    () =>
      suggestedPrompts && suggestedPrompts.length > 0
        ? suggestedPrompts
        : getContextChipsForView(currentView),
    [suggestedPrompts, currentView]
  );

  const filteredSlash = useMemo(() => {
    const q = menuFilter.toLowerCase();
    return SLASH_COMMANDS.filter(
      (c) =>
        c.command.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [menuFilter]);

  const filteredMentions = useMemo(() => {
    const q = menuFilter.toLowerCase();
    return entities
      .filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.kind.toLowerCase().includes(q) ||
          e.zone.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [entities, menuFilter]);

  const handleTextChange = (val: string) => {
    onChangeInput(val);
    const slashMatch = val.match(/(?:^|\s)\/([a-zA-Z]*)$/);
    const mentionMatch = val.match(/(?:^|\s)@([^\s@]*)$/);

    if (slashMatch) {
      setMenuMode('slash');
      setMenuFilter(slashMatch[1] ?? '');
      setSelectedIdx(0);
    } else if (mentionMatch) {
      setMenuMode('mention');
      setMenuFilter(mentionMatch[1] ?? '');
      setSelectedIdx(0);
    } else {
      setMenuMode('none');
      setMenuFilter('');
    }
  };

  const applySlashCommand = (item: SlashCommandItem) => {
    const nextVal = input.match(/(?:^|\s)\/([a-zA-Z]*)$/)
      ? input.replace(/(?:^|\s)\/([a-zA-Z]*)$/, (m) =>
          m.startsWith(' ') ? ` ${item.template}` : item.template
        )
      : `${input}${input && !input.endsWith(' ') ? ' ' : ''}${item.template}`;
    onChangeInput(nextVal);
    setMenuMode('none');
    setMenuFilter('');
    textareaRef.current?.focus();
  };

  const applyEntityMention = (entity: CopilotEntityMention) => {
    const token = `@${entity.name} `;
    const nextVal = input.match(/(?:^|\s)@([^\s@]*)$/)
      ? input.replace(/(?:^|\s)@([^\s@]*)$/, (m) =>
          m.startsWith(' ') ? ` ${token}` : token
        )
      : `${input}${input && !input.endsWith(' ') ? ' ' : ''}${token}`;
    onChangeInput(nextVal);
    onAttachMention(entity);
    setMenuMode('none');
    setMenuFilter('');
    textareaRef.current?.focus();
  };

  const handleToggleVoice = () => {
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      setVoiceNote('Speech dictation is unavailable in this browser.');
      window.setTimeout(() => setVoiceNote(null), 3200);
      return;
    }

    try {
      const rec = new RecCtor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-IN';
      const baseText = input.trim() ? `${input.trim()} ` : '';
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        onChangeInput(`${baseText}${transcript}`);
      };
      rec.onerror = () => {
        setRecording(false);
        setVoiceNote('Microphone access blocked or interrupted.');
        window.setTimeout(() => setVoiceNote(null), 3000);
      };
      rec.onend = () => {
        setRecording(false);
      };
      recognitionRef.current = rec;
      setRecording(true);
      rec.start();
    } catch {
      setRecording(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuMode === 'slash' && filteredSlash.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % filteredSlash.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySlashCommand(filteredSlash[selectedIdx] ?? filteredSlash[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuMode('none');
        return;
      }
    }

    if (menuMode === 'mention' && filteredMentions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % filteredMentions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx(
          (i) => (i - 1 + filteredMentions.length) % filteredMentions.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyEntityMention(filteredMentions[selectedIdx] ?? filteredMentions[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuMode('none');
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (input.trim() && !loading) {
        setMenuMode('none');
        setMenuFilter('');
        onSend(input);
      }
    }
  };

  return (
    <div className="relative border-t border-[#E2E8F0] bg-white px-4 pt-2.5 pb-3">
      {/* Floating Popover: Slash Commands or @ Entity Mentions */}
      <AnimatePresence>
        {menuMode !== 'none' && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            className="absolute right-4 bottom-full left-4 z-20 mb-2 max-h-60 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl"
          >
            {menuMode === 'slash' ? (
              <div>
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  Execution Commands
                </div>
                {filteredSlash.length === 0 ? (
                  <div className="px-2.5 py-2 text-[12px] text-[#94A3B8]">
                    No matching command
                  </div>
                ) : (
                  filteredSlash.map((cmd, idx) => (
                    <button
                      key={cmd.command}
                      type="button"
                      onClick={() => applySlashCommand(cmd)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        idx === selectedIdx
                          ? 'bg-[#EEF2FF] text-[#4338CA]'
                          : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="font-mono text-[12px] font-semibold">
                        {cmd.command}
                      </span>
                      <span className="truncate text-[11.5px] text-[#64748B]">
                        {cmd.description}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div>
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  Attach State Entity (@)
                </div>
                {filteredMentions.length === 0 ? (
                  <div className="px-2.5 py-2 text-[12px] text-[#94A3B8]">
                    No matching entity found
                  </div>
                ) : (
                  filteredMentions.map((ent, idx) => {
                    const badge = COPILOT_ZONE_STYLES[ent.zone];
                    return (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => applyEntityMention(ent)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                          idx === selectedIdx
                            ? 'bg-[#EEF2FF] text-[#4338CA]'
                            : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-semibold">
                            @{ent.name}
                          </div>
                          <div className="truncate text-[10.5px] text-[#64748B]">
                            {ent.kind} · {ent.meta}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {badge.label}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dynamic Page-Aware Context Chips */}
      <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {contextChips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onSend(chip)}
            className="shrink-0 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#C7D2FE] hover:bg-[#EEF2FF] hover:text-[#4F46E5]"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Attached Mentions Strip */}
      {attachedMentions.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {attachedMentions.map((ent) => {
            const badge = COPILOT_ZONE_STYLES[ent.zone];
            return (
              <span
                key={ent.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
              >
                <span>@{ent.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveMention(ent.id)}
                  aria-label={`Remove ${ent.name}`}
                  className="rounded-full p-0.5 hover:bg-black/10"
                >
                  <CloseIcon className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Attached Files & Images Strip */}
      {attachedFiles.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {attachedFiles.map((f) => (
            <div
              key={f.id}
              className="group relative inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 shadow-2xs"
            >
              {f.kind === 'image' && f.dataUrl ? (
                <img
                  src={f.dataUrl}
                  alt={f.name}
                  className="h-8 w-8 rounded-lg object-cover"
                />
              ) : (
                <RiFileTextLine className="h-4 w-4 shrink-0 text-[#4F46E5]" />
              )}
              <div className="max-w-[140px]">
                <div className="truncate text-[11px] font-semibold text-[#0F172A]">
                  {f.name}
                </div>
                <div className="text-[10px] text-[#64748B] tabular-nums">
                  {(f.sizeBytes / 1024).toFixed(0)} KB
                </div>
              </div>
              {onRemoveFile && (
                <button
                  type="button"
                  onClick={() => onRemoveFile(f.id)}
                  aria-label={`Remove ${f.name}`}
                  className="rounded-full p-0.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {voiceNote && (
        <div className="mb-1.5 text-[11px] font-medium text-[#D97706]">
          {voiceNote}
        </div>
      )}

      {/* Rich Command Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setMenuMode('none');
          setMenuFilter('');
          onSend(input);
        }}
        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 transition-all focus-within:border-[#4F46E5] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#4F46E5]/15"
      >
        <textarea
          ref={textareaRef}
          rows={2}
          value={input}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={(e) => {
            const files = e.clipboardData?.files;
            if (files && files.length > 0 && onAttachFiles) {
              e.preventDefault();
              void readFilesForCopilot(files).then((parsed) => {
                if (parsed.length > 0) onAttachFiles(parsed);
              });
            }
          }}
          placeholder="Ask VeeOS to do anything... (/ commands, @ entities, or attach image/doc)"
          className="w-full resize-none bg-transparent px-1.5 py-0.5 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#E2E8F0]/80 pt-1.5">
          <div className="flex items-center gap-1">
            {onAttachFiles && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.txt,.csv,.md,.json"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void readFilesForCopilot(e.target.files).then((parsed) => {
                        if (parsed.length > 0) onAttachFiles(parsed);
                      });
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image or document"
                  aria-label="Attach image or document"
                  className="inline-flex h-6 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                >
                  <RiAttachment2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuMode((prev) => (prev === 'slash' ? 'none' : 'slash'));
                setMenuFilter('');
                setSelectedIdx(0);
              }}
              title="Insert / slash command"
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                menuMode === 'slash'
                  ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              /
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuMode((prev) =>
                  prev === 'mention' ? 'none' : 'mention'
                );
                setMenuFilter('');
                setSelectedIdx(0);
              }}
              title="Mention project, asset, or event (@)"
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                menuMode === 'mention'
                  ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              @
            </button>
            {recording && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#FFF1F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#E11D48]">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#E11D48]" />
                <span>Listening...</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleVoice}
              title={
                recording ? 'Stop voice capture' : 'Speak brain-dump to input'
              }
              aria-label={recording ? 'Stop voice capture' : 'Start voice capture'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                recording
                  ? 'animate-pulse border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {recording ? (
                <StopIcon className="h-4 w-4" />
              ) : (
                <MicIcon className="h-4 w-4" />
              )}
            </button>
            <button
              type="submit"
              disabled={(!input.trim() && attachedFiles.length === 0) || loading}
              className="rounded-lg bg-[#18181B] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-40"
            >
              Send
            </button>
          </div>
        </div>
      </form>

      {/* Footer Pace Switcher & Hints (Zero external model branding) */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span>Enter to send · / commands · @ attach</span>
        <button
          type="button"
          role="switch"
          aria-checked={modelId === 'gemini-3.5-pro'}
          onClick={() =>
            onChangeModelId(
              modelId === 'gemini-3.5-pro'
                ? 'gemini-3.5-flash-lite'
                : 'gemini-3.5-pro'
            )
          }
          title={
            modelId === 'gemini-3.5-pro'
              ? 'Deep Planning active — switch to Fast Actions'
              : 'Fast Actions active — switch to Deep Planning'
          }
          className="inline-flex items-center gap-2 text-[11px] font-medium text-[#475569] hover:text-[#0F172A]"
        >
          <span>
            {modelId === 'gemini-3.5-pro' ? 'Deep Planning' : 'Fast Actions'}
          </span>
          <span
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              modelId === 'gemini-3.5-pro' ? 'bg-[#4F46E5]' : 'bg-[#CBD5E1]'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                modelId === 'gemini-3.5-pro' ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
