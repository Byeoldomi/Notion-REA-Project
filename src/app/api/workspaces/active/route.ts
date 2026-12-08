import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api/helpers";
import { getDatabase } from "@/lib/db/client";
import { setActiveWorkspaceId } from "@/lib/repositories/workspace-repository";
import { validateSwitchWorkspace } from "@/lib/validation/schedule";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validated = validateSwitchWorkspace(parsed.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const activeWorkspaceId = setActiveWorkspaceId(
      db,
      validated.data.workspaceId
    );
    return NextResponse.json({ activeWorkspaceId });
  } catch (error) {
    return handleApiError(error, "활성 워크스페이스를 전환하지 못했습니다.");
  }
}
