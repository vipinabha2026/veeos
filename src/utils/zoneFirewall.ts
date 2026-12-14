import type {
  AppMode,
  BrainDumpItem,
  CadenceNote,
  CalendarReminder,
  DailyAnchor,
  EnergyLevel,
  EnergyRequired,
  FocusSessionLog,
  NoteScope,
  Pillar,
  Project,
  Task,
  UpcomingEvent,
  Zone,
} from '../types/cadence';
import { formatTime12h } from './timeFormat';

export const ZONES: Zone[] = ['Work', 'Projects', 'Personal'];

export function zoneToAppMode(zone: Zone): AppMode {
  switch (zone) {
    case 'Work':
      return 'office';
    case 'Projects':
      return 'startup';
    case 'Personal':
      return 'personal';
  }
}

export function appModeToZone(mode?: AppMode): Zone {
  if (mode === 'office') return 'Work';
  if (mode === 'startup') return 'Projects';
  if (mode === 'personal' || mode === 'travel') return 'Personal';
  return 'Work';
}

export function pillarToZone(pillar: Pillar): Zone {
  if (pillar === 'Core Job & Ops') return 'Work';
  if (pillar === 'Startup Sprints') return 'Projects';
  return 'Personal';
}

export function zoneToDefaultPillar(zone: Zone): Pillar {
  if (zone === 'Work') return 'Core Job & Ops';
  if (zone === 'Projects') return 'Startup Sprints';
  return 'Personal & Family';
}

export function energyLevelToRequired(energy: EnergyLevel): EnergyRequired {
  if (energy === 'High Build') return 'Deep Focus';
  if (energy === 'Medium Ops') return 'Quick Admin';
  return 'Recovery';
}

export function normalizeEnergyRequired(
  raw?: string,
  fallbackEnergy: EnergyLevel = 'Low Admin'
): EnergyRequired {
  if (raw === 'Deep Focus' || raw === 'deep') return 'Deep Focus';
  if (raw === 'Quick Admin' || raw === 'admin') return 'Quick Admin';
  if (raw === 'Recovery' || raw === 'recovery') return 'Recovery';
  return energyLevelToRequired(fallbackEnergy);
}

export function energyRequiredToLevel(req: EnergyRequired): EnergyLevel {
  if (req === 'Deep Focus') return 'High Build';
  if (req === 'Quick Admin') return 'Medium Ops';
  return 'Low Admin';
}

export function formatEnergyRequiredLabel(req?: EnergyRequired): string {
  if (req === 'Deep Focus') return 'Deep Focus';
  if (req === 'Quick Admin') return 'Steady Focus';
  return 'Quick & Easy';
}

export function noteScopeToZone(scope: NoteScope): Zone {
  if (scope === 'Office') return 'Work';
  if (scope === 'Startup') return 'Projects';
  return 'Personal';
}

export function zoneToDefaultNoteScope(zone: Zone): NoteScope {
  if (zone === 'Work') return 'Office';
  if (zone === 'Projects') return 'Startup';
  return 'Personal';
}

export function reminderCategoryToZone(
  category: CalendarReminder['category']
): Zone {
  if (category === 'Job') return 'Work';
  if (category === 'Startup') return 'Projects';
  return 'Personal';
}

export function zoneToDefaultReminderCategory(
  zone: Zone
): CalendarReminder['category'] {
  if (zone === 'Work') return 'Job';
  if (zone === 'Projects') return 'Startup';
  return 'Couple & Personal';
}

export function resolveProjectZone(project: Project): Zone {
  return project.zone ?? pillarToZone(project.pillar);
}

export function resolveTaskZone(
  task: Task,
  projectMap?: Map<string, Project>
): Zone {
  if (task.zone) return task.zone;
  if (projectMap) {
    const parent = projectMap.get(task.projectId);
    if (parent) return resolveProjectZone(parent);
  }
  return 'Work';
}

export function resolveTaskEnergyRequired(task: Task): EnergyRequired {
  return normalizeEnergyRequired(task.energyRequired, task.energy);
}

export function resolveTaskDurationMins(task: Task): number {
  return task.durationMins ?? task.durationMinutes ?? 30;
}

export function collectProjectTagsForProjects(projects: Project[]): string[] {
  const tags = new Set<string>();
  projects.forEach((p) => {
    if (resolveProjectZone(p) === 'Projects') {
      tags.add(p.projectTag || p.name);
    }
  });
  return Array.from(tags);
}

export function resolveNoteZone(note: CadenceNote): Zone {
  return note.zone ?? noteScopeToZone(note.scope);
}

export function resolveReminderZone(reminder: CalendarReminder): Zone {
  return reminder.zone ?? reminderCategoryToZone(reminder.category);
}

export function resolveUpcomingEventZone(ev: UpcomingEvent): Zone {
  return ev.zone ?? 'Personal';
}

export function resolveAnchorZone(anchor: DailyAnchor): Zone {
  if (anchor.zone) return anchor.zone;
  if (anchor.mode === 'office') return 'Work';
  if (anchor.mode === 'startup') return 'Projects';
  return 'Personal';
}

export function resolveBrainDumpZone(item: BrainDumpItem): Zone {
  if (item.zone) return item.zone;
  const lower = item.text.toLowerCase();
  if (/(readymadefiles|expertcivil|livfloor|seo|mvp|freelanc)/.test(lower)) {
    return 'Projects';
  }
  if (/(sla|office|stakeholder|report|salary|shift|manager|hr)/.test(lower)) {
    return 'Work';
  }
  return 'Personal';
}

export function inferProjectTagFromText(
  text: string,
  projects: Project[]
): string | undefined {
  const lower = text.toLowerCase();
  for (const proj of projects) {
    if (lower.includes(proj.name.toLowerCase())) {
      return proj.name;
    }
  }
  if (lower.includes('readymade')) return 'Readymadefiles';
  if (lower.includes('expertcivil')) return 'ExpertCivil';
  if (lower.includes('livfloor')) return 'LivFloor';
  return undefined;
}

// ============================================================
// STRICT UI FIREWALL SELECTORS
// Only returns records strictly matching `record.zone === activeZone`
// ============================================================

export function selectProjectsForZone(
  projects: Project[],
  activeZone: Zone,
  partnerMode = false
): Project[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return projects.filter((p) => resolveProjectZone(p) === targetZone);
}

export function selectTasksForZone(
  tasks: Task[],
  projects: Project[],
  activeZone: Zone,
  partnerMode = false
): Task[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  return tasks.filter((t) => resolveTaskZone(t, projectMap) === targetZone);
}

export function selectNotesForZone(
  notes: CadenceNote[],
  activeZone: Zone,
  partnerMode = false
): CadenceNote[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return notes.filter((n) => {
    const z = resolveNoteZone(n);
    if (partnerMode) {
      return z === 'Personal';
    }
    return z === targetZone;
  });
}

export function selectRemindersForZone(
  reminders: CalendarReminder[],
  activeZone: Zone,
  partnerMode = false
): CalendarReminder[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return reminders.filter((r) => resolveReminderZone(r) === targetZone);
}

export function selectUpcomingForZone(
  events: UpcomingEvent[],
  activeZone: Zone,
  partnerMode = false
): UpcomingEvent[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return events.filter((e) => resolveUpcomingEventZone(e) === targetZone);
}

export function selectAnchorsForZone(
  anchors: DailyAnchor[],
  activeZone: Zone,
  partnerMode = false
): DailyAnchor[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return anchors.filter((a) => resolveAnchorZone(a) === targetZone);
}

export function selectBrainDumpForZone(
  items: BrainDumpItem[],
  activeZone: Zone,
  partnerMode = false
): BrainDumpItem[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  return items.filter((b) => resolveBrainDumpZone(b) === targetZone);
}

export function selectFocusLogsForZone(
  logs: FocusSessionLog[],
  projects: Project[],
  activeZone: Zone,
  partnerMode = false
): FocusSessionLog[] {
  const targetZone: Zone = partnerMode ? 'Personal' : activeZone;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  return logs.filter((log) => {
    if (log.zone) return log.zone === targetZone;
    const proj = projectMap.get(log.projectId);
    return proj ? resolveProjectZone(proj) === targetZone : targetZone === 'Work';
  });
}

// ============================================================
// NOTIFICATION PRIVACY HELPER
// ============================================================

export function getZoneAwareNotificationContent(
  reminder: CalendarReminder,
  activeZone: Zone,
  partnerMode = false
): { title: string; body: string; anonymized: boolean } {
  const effectiveZone: Zone = partnerMode ? 'Personal' : activeZone;
  const reminderZone = resolveReminderZone(reminder);
  if (reminderZone !== effectiveZone) {
    return {
      title: 'Blocked time starting soon',
      body: `${reminder.date} at ${formatTime12h(reminder.time)} · Protected block`,
      anonymized: true,
    };
  }
  return {
    title: reminder.title,
    body: `${reminder.date} at ${formatTime12h(reminder.time)}${
      reminder.location ? ` · ${reminder.location}` : ''
    }`,
    anonymized: false,
  };
}
