import { ScheduleCrudWorkspace } from "@/components/ScheduleCrudWorkspace";
import { getDatabase } from "@/lib/db/client";
import { getPageById, listPages } from "@/lib/repositories/page-repository";
import { listSchedules } from "@/lib/repositories/schedule-repository";
import { listTags } from "@/lib/repositories/tag-repository";
import {
  getActiveWorkspaceId,
  listWorkspaces,
} from "@/lib/repositories/workspace-repository";
import { getTodayDateString } from "@/lib/schedule-ui";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ pageId?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = await searchParams;
  const rawPageId = Array.isArray(resolvedParams.pageId)
    ? resolvedParams.pageId[0]
    : resolvedParams.pageId;
  const requestedPageId = rawPageId?.trim();

  const db = getDatabase();
  const initialWorkspaces = listWorkspaces(db);
  const initialActiveWorkspaceId = getActiveWorkspaceId(db);
  const initialSchedules = listSchedules(db, {
    workspaceId: initialActiveWorkspaceId,
  });
  const initialTags = listTags(db, initialActiveWorkspaceId);
  const initialPages = listPages(db, initialActiveWorkspaceId);
  const initialActivePage =
    requestedPageId && requestedPageId.length > 0
      ? getPageById(db, requestedPageId, initialActiveWorkspaceId)
      : null;

  return (
    <ScheduleCrudWorkspace
      initialWorkspaces={initialWorkspaces}
      initialActiveWorkspaceId={initialActiveWorkspaceId}
      initialSchedules={initialSchedules}
      initialTags={initialTags}
      initialPages={initialPages}
      initialActivePage={initialActivePage}
      initialStartDate={getTodayDateString()}
    />
  );
}
