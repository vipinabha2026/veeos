import React, { useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { Modal } from './Modal';

interface NewSpaceModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (spaceId: string) => void;
}

const SPACE_COLORS = [
  { label: 'Amber', hex: '#D97706' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Teal', hex: '#0D9488' },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Violet', hex: '#6D28D9' },
  { label: 'Rose', hex: '#E11D48' },
];

export function NewSpaceModal({
  open,
  onClose,
  onCreated,
}: NewSpaceModalProps) {
  const { addSpace, setActiveSpaceId } = useCadence();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#D97706');
  const [fields, setFields] = useState({
    status: true,
    cost: true,
    contact: true,
    dueDate: true,
    notes: true,
  });

  const toggleField = (key: keyof typeof fields) => {
    setFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = addSpace({
      name: name.trim(),
      description:
        description.trim() || 'Custom personal & household tracking space',
      accentColor,
      enabled: true,
      fields,
      statusOptions: ['Pending', 'In Progress', 'Scheduled', 'Done'],
    });
    setActiveSpaceId(id);
    setName('');
    setDescription('');
    onCreated?.(id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Custom Space"
      subtitle="Build a custom personal tracker with only the details you need"
      accentColor={accentColor}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[12px] font-medium text-[#334155]">
            Space Name
          </label>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Car Maintenance, Parents Health, Book Club"
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[12px] font-medium text-[#334155]">
            Short Description
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What will you track inside this Space?"
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
          />
        </div>

        <div>
          <label className="block text-[12px] font-medium text-[#334155]">
            Accent Color
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {SPACE_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setAccentColor(c.hex)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium ${
                  accentColor === c.hex
                    ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: c.hex }}
                />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-[#334155]">
            Details to Track
          </label>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                {
                  key: 'status',
                  label: 'Status Dropdown',
                  hint: 'Pending, In Progress, Done',
                },
                {
                  key: 'cost',
                  label: 'Currency / Cost',
                  hint: 'Quotes, rent, budgets',
                },
                {
                  key: 'contact',
                  label: 'Contact / Vendor & Phone',
                  hint: 'Contractor, tenant, host',
                },
                {
                  key: 'dueDate',
                  label: 'Recurrence / Due Date',
                  hint: 'Dates or monthly schedule',
                },
                {
                  key: 'notes',
                  label: 'Notes & Checklist',
                  hint: 'Details & action items',
                },
              ] as const
            ).map((f) => {
              const active = fields[f.key];
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => toggleField(f.key)}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#059669] bg-[#ECFDF5]/60'
                      : 'border-[#E2E8F0] bg-[#FAFAF9]'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      active
                        ? 'border-[#059669] bg-[#059669]'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {active && (
                      <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                    )}
                  </span>
                  <span>
                    <span className="block text-[12px] font-semibold text-[#0F172A]">
                      {f.label}
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      {f.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#0F172A] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#1E293B]"
          >
            Create Space
          </button>
        </div>
      </form>
    </Modal>
  );
}
