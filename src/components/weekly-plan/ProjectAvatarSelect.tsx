import { useEffect, useRef, useState } from 'react';
import { RiArrowDownSLine, RiCheckLine } from 'react-icons/ri';
import type { Project } from '../../types/cadence';
import { getProjectAvatarPalette, getProjectInitials } from '../../utils/weeklyPlan';

interface ProjectAvatarSelectProps {
  value: string;
  projects: Project[];
  onChange: (projectId: string) => void;
  ariaLabel?: string;
  compact?: boolean;
  alignRight?: boolean;
  className?: string;
}

export function ProjectAvatarBadge({
  project,
  size = 'sm',
}: {
  project: Project;
  size?: 'xs' | 'sm';
}) {
  const palette = getProjectAvatarPalette(project.id || project.name);
  const initials = getProjectInitials(project.name);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md border font-semibold tracking-tight ${
        size === 'xs' ? 'h-4.5 min-w-4.5 px-1 text-[9px]' : 'h-5 min-w-5 px-1 text-[9.5px]'
      }`}
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        borderColor: palette.border,
      }}
    >
      {initials}
    </span>
  );
}

export function ProjectAvatarSelect({
  value,
  projects,
  onChange,
  ariaLabel = 'Assigned Active Project',
  compact = false,
  alignRight = false,
  className = '',
}: ProjectAvatarSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedProject = projects.find((p) => p.id === value);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white text-left transition-colors hover:border-[#CBD5E1] focus:border-[#16A34A] focus:outline-none ${
          compact ? 'px-2 py-1 text-[11.5px]' : 'px-2.5 py-1.5 text-[12px]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedProject ? (
            <>
              <ProjectAvatarBadge project={selectedProject} size={compact ? 'xs' : 'sm'} />
              <span className="truncate font-medium text-[#18181B]">
                {selectedProject.name}
              </span>
            </>
          ) : (
            <span className="truncate font-medium text-[#6B7280]">Unassigned</span>
          )}
        </span>
        <RiArrowDownSLine
          className={`h-3.5 w-3.5 shrink-0 text-[#6B7280] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full z-40 mt-1.5 max-h-56 min-w-[200px] overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-[0_8px_24px_rgba(15,23,42,0.08)] ${
            alignRight ? 'right-0' : 'left-0 w-full'
          }`}
        >
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
              !value
                ? 'bg-[#F3F4F6] font-medium text-[#18181B]'
                : 'text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#18181B]'
            }`}
          >
            <span>Unassigned</span>
            {!value && <RiCheckLine className="h-3.5 w-3.5 text-[#16A34A]" />}
          </button>

          {projects.map((p) => {
            const isSelected = p.id === value;
            return (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(p.id);
                  setOpen(false);
                }}
                className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                  isSelected
                    ? 'bg-[#F0FDF4] font-semibold text-[#166534]'
                    : 'text-[#18181B] hover:bg-[#F8F9FB]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ProjectAvatarBadge project={p} size="sm" />
                  <span className="truncate">{p.name}</span>
                </span>
                {isSelected && <RiCheckLine className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
