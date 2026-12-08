import { NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  resolveTargetWorkspaceId,
} from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import { createTag, listTags } from "@/lib/repositories/tag-repository";
import { validateCreateTag } from "@/lib/validation/schedule";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      searchParams.get("workspaceId")
    );
    const items = listTags(db, workspaceId);
    return NextResponse.json({ items, workspaceId });
  } catch (error) {
    return handleApiError(error, "태그 목록을 불러오지 못했습니다.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateCreateTag(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      validated.data.workspaceId
    );
    const item = createTag(db, {
      ...validated.data,
      workspaceId,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "태그를 생성하지 못했습니다.");
  }
}
