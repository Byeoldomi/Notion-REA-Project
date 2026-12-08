import { NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  resolveTargetWorkspaceId,
} from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import {
  createSchedule,
  listSchedules,
} from "@/lib/repositories/schedule-repository";
import {
  isValidDateString,
  isValidScheduleStatus,
  validateCreateSchedule,
} from "@/lib/validation/schedule";
import type { ScheduleFilter } from "@/types/schedule";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      searchParams.get("workspaceId")
    );
    const filter: ScheduleFilter = { workspaceId };

    const status = searchParams.get("status");
    if (status) {
      if (!isValidScheduleStatus(status)) {
        return NextResponse.json(
          { error: "유효하지 않은 status 필터 값입니다." },
          { status: 400 }
        );
      }
      filter.status = status;
    }

    const tagId = searchParams.get("tagId");
    if (tagId && tagId.trim().length > 0) {
      filter.tagId = tagId.trim();
    }

    const fromDate = searchParams.get("fromDate");
    if (fromDate) {
      if (!isValidDateString(fromDate)) {
        return NextResponse.json(
          { error: "fromDate는 YYYY-MM-DD 형식이어야 합니다." },
          { status: 400 }
        );
      }
      filter.fromDate = fromDate;
    }

    const toDate = searchParams.get("toDate");
    if (toDate) {
      if (!isValidDateString(toDate)) {
        return NextResponse.json(
          { error: "toDate는 YYYY-MM-DD 형식이어야 합니다." },
          { status: 400 }
        );
      }
      filter.toDate = toDate;
    }

    const search = searchParams.get("search");
    if (search && search.trim().length > 0) {
      filter.search = search.trim();
    }

    const items = listSchedules(db, filter);
    return NextResponse.json({ items, workspaceId });
  } catch (error) {
    return handleApiError(error, "일정 목록을 불러오지 못했습니다.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateCreateSchedule(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const workspaceId = resolveTargetWorkspaceId(
      db,
      validated.data.workspaceId
    );
    const item = createSchedule(db, {
      ...validated.data,
      workspaceId,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "일정을 추가하지 못했습니다.");
  }
}
