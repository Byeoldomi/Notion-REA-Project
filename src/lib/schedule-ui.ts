import type { ScheduleStatus } from "@/types/schedule";

export const STATUS_OPTIONS: Array<{ value: ScheduleStatus; label: string }> = [
  { value: "todo", label: "할 일" },
  { value: "in_progress", label: "진행 중" },
  { value: "done", label: "완료" },
];

export const STATUS_LABEL_MAP: Record<ScheduleStatus, string> = {
  todo: "할 일",
  in_progress: "진행 중",
  done: "완료",
};

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toggleSelection(ids: string[], targetId: string): string[] {
  return ids.includes(targetId)
    ? ids.filter((id) => id !== targetId)
    : [...ids, targetId];
}
