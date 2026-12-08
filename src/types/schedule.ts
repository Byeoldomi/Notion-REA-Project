export type ScheduleStatus = "todo" | "in_progress" | "done";

export type ViewMode = "calendar" | "list";

export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceInput {
  name: string;
}

export interface UpdateWorkspaceInput {
  name: string;
}

export interface Tag {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ScheduleItem {
  id: string;
  workspaceId: string;
  title: string;
  memo: string;
  status: ScheduleStatus;
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  tags: Tag[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleInput {
  workspaceId: string;
  title: string;
  memo?: string;
  status?: ScheduleStatus;
  startDate: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  tagIds?: string[];
}

export interface UpdateScheduleInput {
  title?: string;
  memo?: string;
  status?: ScheduleStatus;
  startDate?: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  tagIds?: string[];
}

export interface ScheduleFilter {
  workspaceId: string;
  status?: ScheduleStatus;
  tagId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}
