import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import {
  deleteWorkspace,
  updateWorkspace,
} from "@/lib/repositories/workspace-repository";
import { validateUpdateWorkspace } from "@/lib/validation/schedule";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateUpdateWorkspace(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const item = updateWorkspace(db, id, validated.data);
    if (!item) {
      return NextResponse.json(
        { error: "워크스페이스를 찾을 수 없습니다." },
        { status: 404 }
      );
    }
    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error, "워크스페이스 이름을 수정하지 못했습니다.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const db = getDatabase();
    const result = deleteWorkspace(db, id);
    if (!result) {
      return NextResponse.json(
        { error: "워크스페이스를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      deleted: true,
      id: result.deletedId,
      activeWorkspaceId: result.activeWorkspaceId,
    });
  } catch (error) {
    return handleApiError(error, "워크스페이스를 삭제하지 못했습니다.");
  }
}
