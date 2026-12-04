export type TaskDeadline = { due_at: string; due_date?: string | null; timezone: string };

// Date-only values are calendar dates, not UTC instants. Format in UTC only to
// preserve the recorded date; timed values use the enrolment's explicit zone.
export function formatTaskDueDate(task: TaskDeadline): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: task.due_date ? 'UTC' : task.timezone,
  }).format(new Date(task.due_date ? task.due_date + 'T00:00:00Z' : task.due_at));
}
