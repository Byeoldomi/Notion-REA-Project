import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import {
  deletePage,
  getPageById,
  updatePage,
} from "@/lib/repositories/page-repository";
import { validateUpdatePage } from "@/lib/validation/page";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function getWorkspaceIdParam(request: Request): string | undefined {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("workspaceId")?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const workspaceId = getWorkspaceIdParam(request);

  try {
    const db = getDatabase();
    const item = getPageById(db, id, workspaceId);

    if (!item) {
      return NextResponse.json(
        { error: "문서를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error, "문서를 조회하지 못했습니다.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const workspaceId = getWorkspaceIdParam(request);

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateUpdatePage(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const item = updatePage(db, id, validated.data, workspaceId);

    if (!item) {
      return NextResponse.json(
        { error: "문서를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error, "문서를 수정하지 못했습니다.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const workspaceId = getWorkspaceIdParam(request);

  try {
    const db = getDatabase();
    const deleted = deletePage(db, id, workspaceId);

    if (!deleted) {
      return NextResponse.json(
        { error: "문서를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, "문서를 삭제하지 못했습니다.");
  }
}
