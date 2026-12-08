import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import {
  deleteSchedule,
  getScheduleById,
  updateSchedule,
} from "@/lib/repositories/schedule-repository";
import { validateUpdateSchedule } from "@/lib/validation/schedule";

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
    const item = getScheduleById(db, id, workspaceId);

    if (!item) {
      return NextResponse.json(
        { error: "일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error, "일정을 조회하지 못했습니다.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const workspaceId = getWorkspaceIdParam(request);

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateUpdateSchedule(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const existing = getScheduleById(db, id, workspaceId);
    if (!existing) {
      return NextResponse.json(
        { error: "일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const effectiveStartDate = validated.data.startDate ?? existing.startDate;
    const effectiveEndDate =
      validated.data.endDate !== undefined
        ? validated.data.endDate
        : existing.endDate;

    if (effectiveEndDate !== null && effectiveEndDate < effectiveStartDate) {
      return NextResponse.json(
        { error: "종료일(endDate)은 시작일(startDate)보다 앞설 수 없습니다." },
        { status: 400 }
      );
    }

    const item = updateSchedule(db, id, validated.data, workspaceId);
    if (!item) {
      return NextResponse.json(
        { error: "일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ item });
  } catch (error) {
    return handleApiError(error, "일정을 수정하지 못했습니다.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const workspaceId = getWorkspaceIdParam(request);

  try {
    const db = getDatabase();
    const deleted = deleteSchedule(db, id, workspaceId);

    if (!deleted) {
      return NextResponse.json(
        { error: "일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, "일정을 삭제하지 못했습니다.");
  }
}
