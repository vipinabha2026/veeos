import React, { useEffect, useState } from 'react';
import {
  RiCloseLine as X,
  RiAttachment2 as Paperclip,
  RiMessage2Line as MessageSquare,
  RiMoneyRupeeCircleLine as IndianRupee,
  RiFolderTransferLine as FolderInput,
  RiAddLine as Plus,
  RiDeleteBin6Line as Trash2,
  RiExternalLinkLine as ExternalLink,
  RiCheckLine as Check,
  RiFileTextLine as FileText,
  RiLink as Link2,
} from 'react-icons/ri';
import type {
  EnergyLevel,
  PriorityLevel,
  Task,
  TaskAttachment,
  TaskLinkedExpense,
} from '../types/cadence';
import { useCadence } from '../context/CadenceContext';

interface TaskDetailDrawerProps {
  task: Task | null;
  onClose: () => void;
}

export function TaskDetailDrawer({ task, onClose }: TaskDetailDrawerProps) {
  const {
    state,
    updateTask,
    moveTaskToProject,
    addTaskAttachment,
    deleteTaskAttachment,
    addTaskComment,
    upsertTaskLinkedExpense,
  } = useCadence();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [energy, setEnergy] = useState<EnergyLevel>('Steady Focus' as EnergyLevel);
  const [status, setStatus] = useState<Task['status']>('Todo');
  const [projectId, setProjectId] = useState('');

  // Linked expense state
  const [expAmount, setExpAmount] = useState('');
  const [expWallet, setExpWallet] = useState('');
  const [expCategory, setExpCategory] = useState('General');
  const [expStatus, setExpStatus] = useState<'Planned' | 'Paid'>('Planned');

  // Attachment state
  const [attType, setAttType] = useState<TaskAttachment['type']>('url');
  const [attTitle, setAttTitle] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attContent, setAttContent] = useState('');
  const [showAddAtt, setShowAddAtt] = useState(false);

  // Comment state
  const [commentText, setCommentText] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes ?? '');
    setDueDate(task.dueDate ?? '');
    setDurationMinutes(task.durationMinutes ?? 30);
    setPriority((task.priority as PriorityLevel) ?? 'Medium');
    setEnergy(task.energy ?? 'Medium');
    setStatus(task.status);
    setProjectId(task.projectId);
    setExpAmount(task.linkedExpense ? String(task.linkedExpense.amount) : '');
    setExpWallet(task.linkedExpense?.walletName ?? '');
    setExpCategory(task.linkedExpense?.category ?? 'General');
    setExpStatus(task.linkedExpense?.status ?? 'Planned');
  }, [task]);

  if (!task) return null;

  const liveTask = state.tasks.find((t) => t.id === task.id) ?? task;
  const wallets = state.wallets ?? [
    { id: 'w1', name: 'Operations', percentage: 50, color: '#2563EB' },
    { id: 'w2', name: 'Investments', percentage: 30, color: '#059669' },
    { id: 'w3', name: 'Personal', percentage: 20, color: '#D97706' },
  ];

  const handleSaveCore = () => {
    if (!title.trim()) return;
    // Strict ID-based UPDATE — never inserts a duplicate
    updateTask(liveTask.id, {
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueDate: dueDate || undefined,
      durationMinutes: Math.max(5, Number(durationMinutes) || 30),
      priority,
      energy,
      status,
    });
    if (projectId && projectId !== liveTask.projectId) {
      moveTaskToProject(liveTask.id, projectId);
    }
    const amt = parseFloat(expAmount);
    if (!Number.isNaN(amt) && amt > 0) {
      const payload: TaskLinkedExpense = {
        amount: amt,
        walletName: expWallet || undefined,
        category: expCategory || 'General',
        status: expStatus,
        transactionId: liveTask.linkedExpense?.transactionId,
      };
      upsertTaskLinkedExpense(liveTask.id, payload);
    } else if (liveTask.linkedExpense && (!expAmount || amt <= 0)) {
      upsertTaskLinkedExpense(liveTask.id, null);
    }
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleAddAttachment = () => {
    if (!attTitle.trim()) return;
    addTaskAttachment(liveTask.id, {
      type: attType,
      title: attTitle.trim(),
      url: attUrl.trim() || undefined,
      content: attContent.trim() || undefined,
    });
    setAttTitle('');
    setAttUrl('');
    setAttContent('');
    setShowAddAtt(false);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addTaskComment(liveTask.id, commentText.trim());
    setCommentText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              {liveTask.zone ?? 'Personal'}
            </span>
            <span className="text-xs text-slate-500 truncate max-w-[200px]">
              {liveTask.projectTag ?? 'Task'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {savedToast && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
            <button
              onClick={handleSaveCore}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              Save Changes
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Title & Notes */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Task Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm font-medium text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add context, links, or checklist details..."
              className="w-full px-3 py-2 text-xs text-slate-700 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                <span className="inline-flex items-center gap-1">
                  <FolderInput className="w-3 h-3" /> Project
                </span>
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="inbox-unassigned">Inbox / Unassigned</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.zone ?? p.pillar})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Task['status'])}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="Todo">Active / Todo</option>
                <option value="Parked">Parked</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Duration (mins)
              </label>
              <input
                type="number"
                min={5}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Focus / Energy
              </label>
              <select
                value={energy}
                onChange={(e) => setEnergy(e.target.value as EnergyLevel)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="Deep">Deep Focus</option>
                <option value="Medium">Steady Focus</option>
                <option value="Light">Quick & Easy</option>
              </select>
            </div>
          </div>

          {/* Linked Expense (Hidden in Work zone) */}
          {liveTask.zone !== 'Work' && (
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-violet-600" />
                Linked Expense (Syncs to Finance Sheet)
              </span>
              {expStatus === 'Paid' && Number(expAmount) > 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                  Synced to Finance
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Amount (₹)"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
              <select
                value={expWallet}
                onChange={(e) => setExpWallet(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Wallet...</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.name}>
                    {w.name}
                  </option>
                ))}
              </select>
              <select
                value={expStatus}
                onChange={(e) =>
                  setExpStatus(e.target.value as 'Planned' | 'Paid')
                }
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Planned">Planned</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>
          )}

          {/* Attachments (Articles, URLs, Markdown Notes) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                Attachments ({(liveTask.attachments ?? []).length})
              </span>
              <button
                onClick={() => setShowAddAtt((v) => !v)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Attachment
              </button>
            </div>

            {showAddAtt && (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex gap-2">
                  <select
                    value={attType}
                    onChange={(e) =>
                      setAttType(e.target.value as TaskAttachment['type'])
                    }
                    className="px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="url">URL / Link</option>
                    <option value="article">Article</option>
                    <option value="note">Markdown Note</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Title..."
                    value={attTitle}
                    onChange={(e) => setAttTitle(e.target.value)}
                    className="flex-1 px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                {(attType === 'url' || attType === 'article') && (
                  <input
                    type="url"
                    placeholder="https://..."
                    value={attUrl}
                    onChange={(e) => setAttUrl(e.target.value)}
                    className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                )}
                {(attType === 'note' || attType === 'article') && (
                  <textarea
                    rows={3}
                    placeholder="Paste article text or markdown notes..."
                    value={attContent}
                    onChange={(e) => setAttContent(e.target.value)}
                    className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                )}
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowAddAtt(false)}
                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddAttachment}
                    className="px-3 py-1 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                  >
                    Attach
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {(liveTask.attachments ?? []).map((att) => (
                <div
                  key={att.id}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {att.type === 'url' ? (
                        <Link2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {att.title}
                      </span>
                    </div>
                    {att.url && (
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-indigo-600 hover:underline inline-flex items-center gap-1 mt-0.5 truncate max-w-full"
                      >
                        {att.url} <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                    {att.content && (
                      <p className="text-[11px] text-slate-600 mt-1 whitespace-pre-wrap line-clamp-3">
                        {att.content}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => deleteTaskAttachment(liveTask.id, att.id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Comments */}
          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
              Comments ({(liveTask.comments ?? []).length})
            </span>
            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a timestamped comment..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                Post
              </button>
            </form>
            <div className="space-y-1.5">
              {(liveTask.comments ?? []).map((c) => (
                <div
                  key={c.id}
                  className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-medium text-slate-600">{c.author}</span>
                    <span>{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-700">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
