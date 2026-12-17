// F-051, F-052: grouping tasks for "My tasks" and the Summary tiles.
import { startOfTomorrow } from "./time";

export interface TaskLike {
  id: string;
  dueAt: Date | null;
  status: "open" | "done";
}

export type TaskGroup = "overdue" | "today" | "upcoming" | "done";

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Overdue = open and due before now. Today = open, due later today. Undated open tasks are "upcoming".
 * "Today" is in the user's time zone when given, otherwise the server's.
 */
export function taskGroup(task: TaskLike, now: Date, tz?: string): TaskGroup {
  if (task.status === "done") return "done";
  if (!task.dueAt) return "upcoming";
  if (task.dueAt < now) return "overdue";
  let tomorrow: Date;
  if (tz) tomorrow = startOfTomorrow(now, tz);
  else {
    tomorrow = new Date(startOfDay(now));
    tomorrow.setDate(tomorrow.getDate() + 1);
  }
  return task.dueAt < tomorrow ? "today" : "upcoming";
}

export function groupTasks<T extends TaskLike>(tasks: T[], now: Date, tz?: string): Record<TaskGroup, T[]> {
  const groups: Record<TaskGroup, T[]> = { overdue: [], today: [], upcoming: [], done: [] };
  for (const t of tasks) groups[taskGroup(t, now, tz)].push(t);
  const byDue = (a: T, b: T) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity);
  groups.overdue.sort(byDue);
  groups.today.sort(byDue);
  groups.upcoming.sort(byDue);
  return groups;
}
