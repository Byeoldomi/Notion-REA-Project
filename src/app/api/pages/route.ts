import { NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  resolveTargetWorkspaceId,
} from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import { createPage, listPages } from "@/lib/repositories/page-repository";
import { validateCreatePage } from "@/lib/validation/page";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      searchParams.get("workspaceId")
    );
    const items = listPages(db, workspaceId);
    return NextResponse.json({ workspaceId, items });
  } catch (error) {
    return handleApiError(error, "문서 목록을 불러오지 못했습니다.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateCreatePage(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      validated.data.workspaceId
    );
    const item = createPage(db, {
      ...validated.data,
      workspaceId,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "문서를 생성하지 못했습니다.");
  }
}
