import type { ValidationResult } from "@/lib/validation/schedule";
import type {
  BlockType,
  CreatePageInput,
  PageBlockInput,
  UpdatePageInput,
} from "@/types/page";

export const VALID_BLOCK_TYPES: readonly BlockType[] = [
  "heading1",
  "heading2",
  "paragraph",
  "bullet_list",
  "todo",
  "code",
  "divider",
];

export type ParsedCreatePageBody = Omit<CreatePageInput, "workspaceId"> & {
  workspaceId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidBlockType(value: unknown): value is BlockType {
  return (
    typeof value === "string" &&
    (VALID_BLOCK_TYPES as readonly string[]).includes(value)
  );
}

function validateNullableParentPageId(
  value: unknown
): ValidationResult<string | null> {
  if (value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    return {
      ok: false,
      error: "상위 페이지 식별자(parentPageId)는 비어 있지 않은 문자열 또는 null이어야 합니다.",
    };
  }
  return { ok: true, data: value.trim() };
}

function validateBlocks(value: unknown): ValidationResult<PageBlockInput[]> {
  if (!Array.isArray(value)) {
    return { ok: false, error: "blocks는 블록 객체 배열이어야 합니다." };
  }

  const normalized: PageBlockInput[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      return { ok: false, error: "각 블록 항목은 객체여야 합니다." };
    }
    if (!isValidBlockType(item.type)) {
      return {
        ok: false,
        error: "지원하지 않는 블록 유형(type)이 포함되어 있습니다.",
      };
    }
    if (item.content !== undefined && typeof item.content !== "string") {
      return { ok: false, error: "블록 본문(content)은 문자열이어야 합니다." };
    }
    if (item.checked !== undefined && typeof item.checked !== "boolean") {
      return {
        ok: false,
        error: "체크리스트 완료 여부(checked)는 불리언이어야 합니다.",
      };
    }
    if (item.id !== undefined && (typeof item.id !== "string" || item.id.trim().length === 0)) {
      return {
        ok: false,
        error: "블록 식별자(id)는 비어 있지 않은 문자열이어야 합니다.",
      };
    }

    normalized.push({
      id: typeof item.id === "string" ? item.id.trim() : undefined,
      type: item.type,
      content: typeof item.content === "string" ? item.content : "",
      checked: typeof item.checked === "boolean" ? item.checked : false,
    });
  }

  return { ok: true, data: normalized };
}

/**
 * 페이지 생성 요청 본문을 검증합니다.
 */
export function validateCreatePage(
  body: unknown
): ValidationResult<ParsedCreatePageBody> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  const result: ParsedCreatePageBody = {};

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

  if (body.title !== undefined) {
    if (typeof body.title !== "string") {
      return { ok: false, error: "페이지 제목(title)은 문자열이어야 합니다." };
    }
    if (body.title.trim().length > 120) {
      return {
        ok: false,
        error: "페이지 제목은 120자를 초과할 수 없습니다.",
      };
    }
    result.title = body.title.trim();
  }

  if (body.parentPageId !== undefined) {
    const parentCheck = validateNullableParentPageId(body.parentPageId);
    if (!parentCheck.ok) return parentCheck;
    result.parentPageId = parentCheck.data;
  }

  if (body.blocks !== undefined) {
    const blocksCheck = validateBlocks(body.blocks);
    if (!blocksCheck.ok) return blocksCheck;
    result.blocks = blocksCheck.data;
  }

  return { ok: true, data: result };
}

/**
 * 페이지 수정 요청 본문을 검증합니다.
 */
export function validateUpdatePage(
  body: unknown
): ValidationResult<UpdatePageInput> {
  if (!isRecord(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }

  const result: UpdatePageInput = {};
  let hasField = false;

  if (body.title !== undefined) {
    if (typeof body.title !== "string") {
      return { ok: false, error: "페이지 제목(title)은 문자열이어야 합니다." };
    }
    if (body.title.trim().length > 120) {
      return {
        ok: false,
        error: "페이지 제목은 120자를 초과할 수 없습니다.",
      };
    }
    result.title = body.title.trim();
    hasField = true;
  }

  if (body.parentPageId !== undefined) {
    const parentCheck = validateNullableParentPageId(body.parentPageId);
    if (!parentCheck.ok) return parentCheck;
    result.parentPageId = parentCheck.data;
    hasField = true;
  }

  if (body.blocks !== undefined) {
    const blocksCheck = validateBlocks(body.blocks);
    if (!blocksCheck.ok) return blocksCheck;
    result.blocks = blocksCheck.data;
    hasField = true;
  }

  if (!hasField) {
    return {
      ok: false,
      error: "수정할 필드(title, parentPageId, blocks)를 최소 1개 이상 전달해야 합니다.",
    };
  }

  return { ok: true, data: result };
}
