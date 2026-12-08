import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import { deleteTag } from "@/lib/repositories/tag-repository";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const rawWorkspaceId = searchParams.get("workspaceId")?.trim();
  const workspaceId =
    rawWorkspaceId && rawWorkspaceId.length > 0 ? rawWorkspaceId : undefined;

  try {
    const db = getDatabase();
    const deleted = deleteTag(db, id, workspaceId);

    if (!deleted) {
      return NextResponse.json(
        { error: "태그를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, "태그를 삭제하지 못했습니다.");
  }
}
