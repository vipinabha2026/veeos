import React, { useState } from 'react';
import {
  RiCloseLine as X,
  RiAlertLine as AlertTriangle,
  RiFolderTransferLine as FolderInput,
  RiDeleteBin6Line as Trash2,
  RiInboxLine as Inbox,
} from 'react-icons/ri';
import type { Project, Zone } from '../types/cadence';
import { useCadence } from '../context/CadenceContext';

interface RenameProjectModalProps {
  project: Project;
  onClose: () => void;
}

export function RenameProjectModal({ project, onClose }: RenameProjectModalProps) {
  const { renameProject } = useCadence();
  const [name, setName] = useState(project.name);
  const [zone, setZone] = useState<Zone>(
    project.zone ??
      (project.pillar === 'Startup Sprints'
        ? 'Projects'
        : project.pillar === 'Core Job & Ops'
        ? 'Work'
        : 'Personal')
  );
  const [color, setColor] = useState(project.color ?? '#4F46E5');
  const [tag, setTag] = useState(project.tag ?? '');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    renameProject(project.id, {
      name: name.trim(),
      zone,
      color,
      tag: tag.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Edit Project
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Workspace Zone
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value as Zone)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Work">Work</option>
                <option value="Projects">Projects</option>
                <option value="Personal">Personal</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Color
              </label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-9 p-1 border border-slate-200 rounded-lg bg-white cursor-pointer"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Tag (Optional)
            </label>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="e.g. SaaS, Client, Infra"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              Save Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteProjectTransferModalProps {
  project: Project;
  onClose: () => void;
}

export function DeleteProjectTransferModal({
  project,
  onClose,
}: DeleteProjectTransferModalProps) {
  const { state, deleteProjectWithTransfer } = useCadence();
  const otherProjects = state.projects.filter((p) => p.id !== project.id);
  const taskCount = state.tasks.filter(
    (t) => t.projectId === project.id && t.status !== 'Deleted'
  ).length;

  const [mode, setMode] = useState<'transfer' | 'inbox' | 'delete'>(
    otherProjects.length > 0 ? 'transfer' : 'inbox'
  );
  const [targetId, setTargetId] = useState(otherProjects[0]?.id ?? '');
  const [confirmPermanent, setConfirmPermanent] = useState(false);

  const handleConfirm = () => {
    if (mode === 'delete' && taskCount > 0 && !confirmPermanent) return;
    deleteProjectWithTransfer(
      project.id,
      mode,
      mode === 'transfer' ? targetId : undefined
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Delete "{project.name}"
              </h3>
              <p className="text-xs text-slate-500">
                {taskCount} {taskCount === 1 ? 'task' : 'tasks'} linked to this
                project
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {otherProjects.length > 0 && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="radio"
                name="delMode"
                checked={mode === 'transfer'}
                onChange={() => setMode('transfer')}
                className="mt-0.5"
              />
              <div className="flex-1 space-y-1.5">
                <div className="text-xs font-medium text-slate-800 inline-flex items-center gap-1.5">
                  <FolderInput className="w-3.5 h-3.5 text-indigo-600" />
                  Transfer all items to another project
                </div>
                {mode === 'transfer' && (
                  <select
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {otherProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.zone ?? p.pillar})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </label>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="radio"
              name="delMode"
              checked={mode === 'inbox'}
              onChange={() => setMode('inbox')}
              className="mt-0.5"
            />
            <div className="text-xs font-medium text-slate-800 inline-flex items-center gap-1.5">
              <Inbox className="w-3.5 h-3.5 text-slate-600" />
              Move items to Inbox / Unassigned
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-rose-200 bg-rose-50/30 cursor-pointer hover:bg-rose-50/60">
            <input
              type="radio"
              name="delMode"
              checked={mode === 'delete'}
              onChange={() => setMode('delete')}
              className="mt-0.5"
            />
            <div className="flex-1 space-y-1.5">
              <div className="text-xs font-medium text-rose-700 inline-flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" />
                Permanently delete project & all tasks
              </div>
              {mode === 'delete' && taskCount > 0 && (
                <label className="flex items-center gap-1.5 text-[11px] text-rose-700">
                  <input
                    type="checkbox"
                    checked={confirmPermanent}
                    onChange={(e) => setConfirmPermanent(e.target.checked)}
                  />
                  I understand {taskCount} tasks will be permanently removed
                </label>
              )}
            </div>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={mode === 'delete' && taskCount > 0 && !confirmPermanent}
            className="px-4 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-40"
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  );
}
