import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import {
  createWorkspace,
  getActiveWorkspaceId,
  listWorkspaces,
} from "@/lib/repositories/workspace-repository";
import { validateCreateWorkspace } from "@/lib/validation/schedule";

export const runtime = "nodejs";

export async function GET() {
  try {
    const db = getDatabase();
    const items = listWorkspaces(db);
    const activeWorkspaceId = getActiveWorkspaceId(db);
    return NextResponse.json({ items, activeWorkspaceId });
  } catch (error) {
    return handleApiError(error, "워크스페이스 목록을 불러오지 못했습니다.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateCreateWorkspace(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const item = createWorkspace(db, validated.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "워크스페이스를 생성하지 못했습니다.");
  }
}
