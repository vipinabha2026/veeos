import type { Task } from '../types/cadence';

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
}

const TASKS_BASE = 'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks';

export async function fetchGoogleTasks(
  accessToken: string
): Promise<GoogleTaskItem[]> {
  const res = await fetch(`${TASKS_BASE}?showCompleted=true&maxResults=100`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Tasks fetch failed (${res.status})`);
  }
  const data = (await res.json()) as { items?: GoogleTaskItem[] };
  return data.items ?? [];
}

export async function pushTaskToGoogleTasks(
  accessToken: string,
  task: Task
): Promise<string | null> {
  const body = {
    title: task.title,
    notes: task.notes ?? undefined,
    status: task.status === 'Completed' ? 'completed' : 'needsAction',
    due: task.dueDate ? `${task.dueDate}T00:00:00.000Z` : undefined,
  };
  const isUpdate = Boolean(task.googleTaskId);
  const url = isUpdate ? `${TASKS_BASE}/${task.googleTaskId}` : TASKS_BASE;
  const res = await fetch(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  const saved = (await res.json()) as { id?: string };
  return saved.id ?? task.googleTaskId ?? null;
}
