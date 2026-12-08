import type { DatabaseSync } from "node:sqlite";
import { NextResponse } from "next/server";
import {
  CircularPageReferenceError,
  InvalidParentPageError,
} from "@/lib/repositories/page-repository";
import { DuplicateTagError } from "@/lib/repositories/tag-repository";
import {
  getActiveWorkspaceId,
  getWorkspaceById,
  LastWorkspaceDeleteError,
  WorkspaceNotFoundError,
} from "@/lib/repositories/workspace-repository";

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "유효한 JSON 요청 본문이 아닙니다." },
        { status: 400 }
      ),
    };
  }
}

export function resolveTargetWorkspaceId(
  db: DatabaseSync,
  candidateWorkspaceId?: string | null
): string {
  const trimmed = candidateWorkspaceId?.trim();
  if (trimmed && trimmed.length > 0) {
    const existing = getWorkspaceById(db, trimmed);
    if (!existing) {
      throw new WorkspaceNotFoundError(trimmed);
    }
    return existing.id;
  }
  return getActiveWorkspaceId(db);
}

export function handleApiError(
  error: unknown,
  fallbackMessage: string
): NextResponse {
  if (error instanceof WorkspaceNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof LastWorkspaceDeleteError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (
    error instanceof CircularPageReferenceError ||
    error instanceof InvalidParentPageError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof DuplicateTagError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
