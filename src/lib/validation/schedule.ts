import type {
  CreateScheduleInput,
  CreateWorkspaceInput,
  ScheduleStatus,
  UpdateScheduleInput,
  UpdateWorkspaceInput,
} from "@/types/schedule";

export const VALID_STATUSES: readonly ScheduleStatus[] = [
  "todo",
  "in_progress",
  "done",
];

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type ParsedCreateScheduleBody = Omit<
  CreateScheduleInput,
  "workspaceId"
> & {
  workspaceId?: string;
};

export interface ParsedCreateTagBody {
  workspaceId?: string;
  name: string;
  color?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidDateString(value: string): boolean {
  if (!DATE_REGEX.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidTimeString(value: string): boolean {
  return TIME_REGEX.test(value);
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_REGEX.test(value);
}

export function isValidScheduleStatus(value: unknown): value is ScheduleStatus {
  return (
    typeof value === "string" &&
    (VALID_STATUSES as readonly string[]).includes(value)
  );
}

function validateWorkspaceName(
  body: unknown
): ValidationResult<{ name: string }> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  if (typeof body.name !== "string" || body.name.trim().length === 0) {
    return { ok: false, error: "워크스페이스 이름(name)은 필수입니다." };
  }

  const trimmedName = body.name.trim();
  if (trimmedName.length > 40) {
    return {
      ok: false,
      error: "워크스페이스 이름은 40자를 초과할 수 없습니다.",
    };
  }

  return { ok: true, data: { name: trimmedName } };
}

/**
 * 워크스페이스 생성 요청 본문을 검증합니다.
 */
export function validateCreateWorkspace(
  body: unknown
): ValidationResult<CreateWorkspaceInput> {
  return validateWorkspaceName(body);
}

/**
 * 워크스페이스 이름 수정 요청 본문을 검증합니다.
 */
export function validateUpdateWorkspace(
  body: unknown
): ValidationResult<UpdateWorkspaceInput> {
  return validateWorkspaceName(body);
}

/**
 * 활성 워크스페이스 전환 요청 본문을 검증합니다.
 */
export function validateSwitchWorkspace(
  body: unknown
): ValidationResult<{ workspaceId: string }> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  if (
    typeof body.workspaceId !== "string" ||
    body.workspaceId.trim().length === 0
  ) {
    return {
      ok: false,
      error: "워크스페이스 식별자(workspaceId)는 필수입니다.",
    };
  }

  return { ok: true, data: { workspaceId: body.workspaceId.trim() } };
}

function validateNullableDate(
  value: unknown,
  fieldLabel: string
): ValidationResult<string | null> {
  if (value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== "string" || !isValidDateString(value)) {
    return {
      ok: false,
      error: `${fieldLabel}은(는) YYYY-MM-DD 형식의 유효한 날짜여야 합니다.`,
    };
  }
  return { ok: true, data: value };
}

function validateNullableTime(
  value: unknown,
  fieldLabel: string
): ValidationResult<string | null> {
  if (value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== "string" || !isValidTimeString(value)) {
    return {
      ok: false,
      error: `${fieldLabel}은(는) HH:MM 형식의 유효한 시간이어야 합니다.`,
    };
  }
  return { ok: true, data: value };
}

function validateTagIds(value: unknown): ValidationResult<string[]> {
  if (!Array.isArray(value)) {
    return { ok: false, error: "tagIds는 문자열 배열이어야 합니다." };
  }
  const uniqueIds = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || item.trim().length === 0) {
      return {
        ok: false,
        error: "tagIds의 각 항목은 비어 있지 않은 문자열이어야 합니다.",
      };
    }
    uniqueIds.add(item.trim());
  }
  return { ok: true, data: Array.from(uniqueIds) };
}

/**
 * 일정 생성 요청 본문을 검증하고 정규화된 입력 객체를 반환합니다.
 */
export function validateCreateSchedule(
  body: unknown
): ValidationResult<ParsedCreateScheduleBody> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  if (typeof body.title !== "string" || body.title.trim().length === 0) {
    return { ok: false, error: "일정 제목(title)은 필수입니다." };
  }

  if (typeof body.startDate !== "string" || !isValidDateString(body.startDate)) {
    return {
      ok: false,
      error: "시작일(startDate)은 YYYY-MM-DD 형식의 유효한 날짜여야 합니다.",
    };
  }

  const result: ParsedCreateScheduleBody = {
    title: body.title.trim(),
    startDate: body.startDate,
  };

  if (body.workspaceId !== undefined) {
    if (
      typeof body.workspaceId !== "string" ||
      body.workspaceId.trim().length === 0
    ) {
      return {
        ok: false,
        error: "워크스페이스 식별자(workspaceId)가 올바르지 않습니다.",
      };
    }
    result.workspaceId = body.workspaceId.trim();
  }

  if (body.memo !== undefined) {
    if (typeof body.memo !== "string") {
      return { ok: false, error: "메모(memo)는 문자열이어야 합니다." };
    }
    result.memo = body.memo;
  }

  if (body.status !== undefined) {
    if (!isValidScheduleStatus(body.status)) {
      return {
        ok: false,
        error: "상태(status)는 todo, in_progress, done 중 하나여야 합니다.",
      };
    }
    result.status = body.status;
  }

  if (body.endDate !== undefined) {
    const endDateCheck = validateNullableDate(body.endDate, "종료일(endDate)");
    if (!endDateCheck.ok) return endDateCheck;
    if (endDateCheck.data && endDateCheck.data < result.startDate) {
      return {
        ok: false,
        error: "종료일(endDate)은 시작일(startDate)보다 앞설 수 없습니다.",
      };
    }
    result.endDate = endDateCheck.data;
  }

  if (body.startTime !== undefined) {
    const startTimeCheck = validateNullableTime(
      body.startTime,
      "시작 시간(startTime)"
    );
    if (!startTimeCheck.ok) return startTimeCheck;
    result.startTime = startTimeCheck.data;
  }

  if (body.endTime !== undefined) {
    const endTimeCheck = validateNullableTime(body.endTime, "종료 시간(endTime)");
    if (!endTimeCheck.ok) return endTimeCheck;
    result.endTime = endTimeCheck.data;
  }

  if (body.isAllDay !== undefined) {
    if (typeof body.isAllDay !== "boolean") {
      return { ok: false, error: "종일 여부(isAllDay)는 불리언이어야 합니다." };
    }
    result.isAllDay = body.isAllDay;
  }

  if (body.tagIds !== undefined) {
    const tagIdsCheck = validateTagIds(body.tagIds);
    if (!tagIdsCheck.ok) return tagIdsCheck;
    result.tagIds = tagIdsCheck.data;
  }

  return { ok: true, data: result };
}

/**
 * 일정 부분 수정 요청 본문을 검증하고 정규화된 수정 객체를 반환합니다.
 */
export function validateUpdateSchedule(
  body: unknown
): ValidationResult<UpdateScheduleInput> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  const result: UpdateScheduleInput = {};
  let hasField = false;

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length === 0) {
      return { ok: false, error: "일정 제목(title)은 비어 있을 수 없습니다." };
    }
    result.title = body.title.trim();
    hasField = true;
  }

  if (body.memo !== undefined) {
    if (typeof body.memo !== "string") {
      return { ok: false, error: "메모(memo)는 문자열이어야 합니다." };
    }
    result.memo = body.memo;
    hasField = true;
  }

  if (body.status !== undefined) {
    if (!isValidScheduleStatus(body.status)) {
      return {
        ok: false,
        error: "상태(status)는 todo, in_progress, done 중 하나여야 합니다.",
      };
    }
    result.status = body.status;
    hasField = true;
  }

  if (body.startDate !== undefined) {
    if (typeof body.startDate !== "string" || !isValidDateString(body.startDate)) {
      return {
        ok: false,
        error: "시작일(startDate)은 YYYY-MM-DD 형식의 유효한 날짜여야 합니다.",
      };
    }
    result.startDate = body.startDate;
    hasField = true;
  }

  if (body.endDate !== undefined) {
    const endDateCheck = validateNullableDate(body.endDate, "종료일(endDate)");
    if (!endDateCheck.ok) return endDateCheck;
    result.endDate = endDateCheck.data;
    hasField = true;
  }

  if (
    result.startDate !== undefined &&
    result.endDate !== undefined &&
    result.endDate !== null &&
    result.endDate < result.startDate
  ) {
    return {
      ok: false,
      error: "종료일(endDate)은 시작일(startDate)보다 앞설 수 없습니다.",
    };
  }

  if (body.startTime !== undefined) {
    const startTimeCheck = validateNullableTime(
      body.startTime,
      "시작 시간(startTime)"
    );
    if (!startTimeCheck.ok) return startTimeCheck;
    result.startTime = startTimeCheck.data;
    hasField = true;
  }

  if (body.endTime !== undefined) {
    const endTimeCheck = validateNullableTime(body.endTime, "종료 시간(endTime)");
    if (!endTimeCheck.ok) return endTimeCheck;
    result.endTime = endTimeCheck.data;
    hasField = true;
  }

  if (body.isAllDay !== undefined) {
    if (typeof body.isAllDay !== "boolean") {
      return { ok: false, error: "종일 여부(isAllDay)는 불리언이어야 합니다." };
    }
    result.isAllDay = body.isAllDay;
    hasField = true;
  }

  if (body.tagIds !== undefined) {
    const tagIdsCheck = validateTagIds(body.tagIds);
    if (!tagIdsCheck.ok) return tagIdsCheck;
    result.tagIds = tagIdsCheck.data;
    hasField = true;
  }

  if (!hasField) {
    return { ok: false, error: "수정할 필드를 최소 1개 이상 전달해야 합니다." };
  }

  return { ok: true, data: result };
}

/**
 * 태그 생성 요청 본문을 검증합니다.
 */
export function validateCreateTag(
  body: unknown
): ValidationResult<ParsedCreateTagBody> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  if (typeof body.name !== "string" || body.name.trim().length === 0) {
    return { ok: false, error: "태그 이름(name)은 필수입니다." };
  }

  const trimmedName = body.name.trim();
  if (trimmedName.length > 30) {
    return { ok: false, error: "태그 이름은 30자를 초과할 수 없습니다." };
  }

  const result: ParsedCreateTagBody = { name: trimmedName };

  if (body.workspaceId !== undefined) {
    if (
      typeof body.workspaceId !== "string" ||
      body.workspaceId.trim().length === 0
    ) {
      return {
        ok: false,
        error: "워크스페이스 식별자(workspaceId)가 올바르지 않습니다.",
      };
    }
    result.workspaceId = body.workspaceId.trim();
  }

  if (body.color !== undefined) {
    if (typeof body.color !== "string" || !isValidHexColor(body.color)) {
      return {
        ok: false,
        error: "태그 색상(color)은 #RRGGBB 형식의 HEX 색상이어야 합니다.",
      };
    }
    result.color = body.color;
  }

  return { ok: true, data: result };
}
