export type CalendarEventType = "task" | "followup" | "meeting" | "deal";
export type CalendarModule = "Projects" | "CRM" | "Meetings";

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  startDate: string | null;
  dueDate: string | null;
  isMilestone: boolean;
  isSpan: boolean;
  type: CalendarEventType;
  module: CalendarModule;
  sourceName: string;
  detail: string;
  href: string;
  projectId: string | null;
  projectName: string | null;
  listId: string | null;
  listName: string | null;
  taskId: string | null;
  taskCode: string | null;
  taskStatus: string | null;
  taskPriority: string | null;
  dealId: string | null;
  dealTitle: string | null;
  leadCode: string | null;
  eventId: string | null;
  kind: string | null;
  notes: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  nextAction: {
    title: string;
    description: string;
    assignedTo: string;
    status: string;
  } | null;
};

export type CalendarProject = {
  _id: string;
  name: string;
  lists: Array<{ _id: string; name: string }>;
};

export type CalendarLead = {
  _id: string;
  leadId: string;
  title: string;
  companyName?: string;
  stage: string;
  assignedTo?: { _id: string; name: string } | null;
};

export type CalendarMember = {
  _id: string;
  name: string;
  role?: string;
};

export const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

export function isoToDateKey(value: string) {
  return dateKey(new Date(value));
}

export function parseDateKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToKey(key: string, deltaDays: number) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + deltaDays);
  return dateKey(d);
}

export function diffDaysKeys(fromKey: string, toKey: string) {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startWeek(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}

export function shiftIsoPreservingTime(iso: string, targetDateKey: string) {
  const orig = new Date(iso);
  const [y, m, d] = targetDateKey.split("-").map(Number);
  const next = new Date(orig);
  next.setFullYear(y, (m || 1) - 1, d || 1);
  return next.toISOString();
}
