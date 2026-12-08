"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  FileText,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { CalendarView } from "@/components/CalendarView";
import { PageEditor } from "@/components/PageEditor";
import { ScheduleDetailPanel } from "@/components/ScheduleDetailPanel";
import { WorkspaceSidebar } from "@/components/WorkspaceSidebar";
import {
  getTodayDateString,
  STATUS_LABEL_MAP,
  STATUS_OPTIONS,
  toggleSelection,
} from "@/lib/schedule-ui";
import type { PageDetail, PageItem, UpdatePageInput } from "@/types/page";
import type {
  ScheduleItem,
  ScheduleStatus,
  Tag,
  UpdateScheduleInput,
  ViewMode,
  Workspace,
} from "@/types/schedule";

interface ScheduleCrudWorkspaceProps {
  initialWorkspaces: Workspace[];
  initialActiveWorkspaceId: string;
  initialSchedules: ScheduleItem[];
  initialTags: Tag[];
  initialPages: PageItem[];
  initialActivePage?: PageDetail | null;
  initialStartDate?: string;
}

export function ScheduleCrudWorkspace({
  initialWorkspaces,
  initialActiveWorkspaceId,
  initialSchedules,
  initialTags,
  initialPages,
  initialActivePage = null,
  initialStartDate,
}: ScheduleCrudWorkspaceProps) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    initialActiveWorkspaceId
  );
  const [schedules, setSchedules] = useState<ScheduleItem[]>(initialSchedules);
  const [tags, setTags] = useState<Tag[]>(initialTags);
  const [pages, setPages] = useState<PageItem[]>(initialPages);
  const [activePageId, setActivePageId] = useState<string | null>(
    initialActivePage?.id ?? null
  );
  const [activePage, setActivePage] = useState<PageDetail | null>(
    initialActivePage
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 뷰 및 필터 상태
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [statusFilter, setStatusFilter] = useState<ScheduleStatus | "all">(
    "all"
  );
  const [tagFilterId, setTagFilterId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(
    null
  );

  // 일정 생성 폼 상태
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(initialStartDate ?? "");
  const [status, setStatus] = useState<ScheduleStatus>("todo");
  const [memo, setMemo] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  useEffect(() => {
    if (!initialStartDate) {
      setStartDate(getTodayDateString());
    }
  }, [initialStartDate]);

  // 비동기 공간 전환 레이스 컨디션 방지용 최신 요청 추적 참조
  const latestWorkspaceRef = useRef(activeWorkspaceId);

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0],
    [workspaces, activeWorkspaceId]
  );

  const filteredSchedules = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return schedules.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (tagFilterId && !item.tags.some((t) => t.id === tagFilterId)) {
        return false;
      }
      if (keyword.length > 0) {
        const matchesTitle = item.title.toLowerCase().includes(keyword);
        const matchesMemo = item.memo.toLowerCase().includes(keyword);
        if (!matchesTitle && !matchesMemo) {
          return false;
        }
      }
      return true;
    });
  }, [schedules, statusFilter, tagFilterId, searchQuery]);

  const selectedSchedule = useMemo(
    () => schedules.find((item) => item.id === selectedScheduleId) ?? null,
    [schedules, selectedScheduleId]
  );

  const hasActiveFilters =
    statusFilter !== "all" ||
    tagFilterId !== null ||
    searchQuery.trim().length > 0;

  function syncPageUrl(pageId: string | null) {
    if (typeof window === "undefined") return;
    const url = pageId ? `/?pageId=${encodeURIComponent(pageId)}` : "/";
    window.history.replaceState(null, "", url);
  }

  function resetTransientWorkspaceState() {
    setStatusFilter("all");
    setTagFilterId(null);
    setSearchQuery("");
    setSelectedScheduleId(null);
    setActivePageId(null);
    setActivePage(null);
    syncPageUrl(null);
    setTitle("");
    setMemo("");
    setStatus("todo");
    setSelectedTagIds([]);
    setErrorMessage(null);
  }

  async function fetchWorkspaceData(targetWorkspaceId: string) {
    const query = `workspaceId=${encodeURIComponent(targetWorkspaceId)}`;
    const [schRes, tagRes, pageRes] = await Promise.all([
      fetch(`/api/schedules?${query}`, { cache: "no-store" }),
      fetch(`/api/tags?${query}`, { cache: "no-store" }),
      fetch(`/api/pages?${query}`, { cache: "no-store" }),
    ]);

    if (latestWorkspaceRef.current !== targetWorkspaceId) {
      return;
    }

    if (!schRes.ok || !tagRes.ok || !pageRes.ok) {
      setErrorMessage("선택한 워크스페이스 데이터를 불러오지 못했습니다.");
      return;
    }

    const schData = (await schRes.json()) as { items: ScheduleItem[] };
    const tagData = (await tagRes.json()) as { items: Tag[] };
    const pageData = (await pageRes.json()) as { items: PageItem[] };
    setSchedules(schData.items);
    setTags(tagData.items);
    setPages(pageData.items);
  }

  async function handleSwitchWorkspace(targetWorkspaceId: string) {
    if (targetWorkspaceId === activeWorkspaceId) {
      return;
    }

    // 공간 전환 즉시 필터·상세 메모 패널·문서 에디터·편집 상태를 초기화하여 잔류 데이터 노출 차단
    resetTransientWorkspaceState();
    latestWorkspaceRef.current = targetWorkspaceId;
    setActiveWorkspaceId(targetWorkspaceId);
    setSchedules([]);
    setTags([]);
    setPages([]);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/workspaces/active", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: targetWorkspaceId }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setErrorMessage(payload.error ?? "워크스페이스 전환에 실패했습니다.");
        return;
      }

      await fetchWorkspaceData(targetWorkspaceId);
    } catch {
      setErrorMessage("워크스페이스 전환 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateWorkspace(name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage("워크스페이스 이름을 입력해 주세요.");
      return false;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });

      const payload = (await response.json()) as {
        item?: Workspace;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "워크스페이스 생성에 실패했습니다.");
        return false;
      }

      const created = payload.item;
      setWorkspaces((prev) => [...prev, created]);

      // 새 워크스페이스를 생성한 뒤 즉시 해당 공간으로 전환하고 상태 초기화
      resetTransientWorkspaceState();
      latestWorkspaceRef.current = created.id;
      setActiveWorkspaceId(created.id);
      setSchedules([]);
      setTags([]);
      setPages([]);

      const switchRes = await fetch("/api/workspaces/active", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: created.id }),
      });
      if (!switchRes.ok) {
        setErrorMessage("새 워크스페이스 활성화에 실패했습니다.");
        return false;
      }

      await fetchWorkspaceData(created.id);
      return true;
    } catch {
      setErrorMessage("워크스페이스 생성 중 네트워크 오류가 발생했습니다.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRenameWorkspace(
    workspaceId: string,
    name: string
  ): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage("변경할 워크스페이스 이름을 입력해 주세요.");
      return false;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        }
      );

      const payload = (await response.json()) as {
        item?: Workspace;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(
          payload.error ?? "워크스페이스 이름 변경에 실패했습니다."
        );
        return false;
      }

      const updated = payload.item;
      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === updated.id ? updated : ws))
      );
      return true;
    } catch {
      setErrorMessage(
        "워크스페이스 이름 변경 중 네트워크 오류가 발생했습니다."
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteWorkspace(workspaceId: string) {
    if (workspaces.length <= 1) {
      setErrorMessage("마지막 남은 워크스페이스는 삭제할 수 없습니다.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}`,
        { method: "DELETE" }
      );

      const payload = (await response.json()) as {
        deleted?: boolean;
        id?: string;
        activeWorkspaceId?: string;
        error?: string;
      };

      if (!response.ok || !payload.activeWorkspaceId) {
        setErrorMessage(payload.error ?? "워크스페이스 삭제에 실패했습니다.");
        return;
      }

      const nextActiveId = payload.activeWorkspaceId;
      setWorkspaces((prev) => prev.filter((ws) => ws.id !== workspaceId));

      if (workspaceId === activeWorkspaceId || nextActiveId !== activeWorkspaceId) {
        resetTransientWorkspaceState();
        latestWorkspaceRef.current = nextActiveId;
        setActiveWorkspaceId(nextActiveId);
        setSchedules([]);
        setTags([]);
        setPages([]);
        await fetchWorkspaceData(nextActiveId);
      }
    } catch {
      setErrorMessage("워크스페이스 삭제 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateTag(name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage("태그 이름을 입력해 주세요.");
      return false;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: targetWorkspaceId,
          name: trimmed,
        }),
      });

      const payload = (await response.json()) as { item?: Tag; error?: string };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "태그 생성에 실패했습니다.");
        return false;
      }

      if (latestWorkspaceRef.current === targetWorkspaceId) {
        const createdTag = payload.item;
        setTags((prev) =>
          [...prev, createdTag].sort((a, b) => a.name.localeCompare(b.name))
        );
      }
      return true;
    } catch {
      setErrorMessage("태그 생성 중 네트워크 오류가 발생했습니다.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteTag(tagId: string) {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch(
        `/api/tags/${encodeURIComponent(tagId)}?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setErrorMessage(payload.error ?? "태그 삭제에 실패했습니다.");
        return;
      }

      setSelectedTagIds((prev) => prev.filter((id) => id !== tagId));
      if (tagFilterId === tagId) {
        setTagFilterId(null);
      }
      await fetchWorkspaceData(targetWorkspaceId);
    } catch {
      setErrorMessage("태그 삭제 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage("일정 제목을 입력해 주세요.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: targetWorkspaceId,
          title: trimmedTitle,
          startDate,
          status,
          memo,
          tagIds: selectedTagIds,
        }),
      });

      const payload = (await response.json()) as {
        item?: ScheduleItem;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "일정 추가에 실패했습니다.");
        return;
      }

      setTitle("");
      setMemo("");
      setStatus("todo");
      setSelectedTagIds([]);
      await fetchWorkspaceData(targetWorkspaceId);
    } catch {
      setErrorMessage("일정 추가 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleDone(item: ScheduleItem) {
    const nextStatus: ScheduleStatus =
      item.status === "done" ? "todo" : "done";

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/schedules/${encodeURIComponent(item.id)}?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );

      const payload = (await response.json()) as {
        item?: ScheduleItem;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "상태 변경에 실패했습니다.");
        return;
      }

      const updated = payload.item;
      setSchedules((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
    } catch {
      setErrorMessage("상태 변경 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSaveUpdate(
    id: string,
    input: UpdateScheduleInput
  ): Promise<boolean> {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch(
        `/api/schedules/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      );

      const payload = (await response.json()) as {
        item?: ScheduleItem;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "일정 수정에 실패했습니다.");
        return false;
      }

      await fetchWorkspaceData(targetWorkspaceId);
      return true;
    } catch {
      setErrorMessage("일정 수정 중 네트워크 오류가 발생했습니다.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteSchedule(id: string) {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/schedules/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setErrorMessage(payload.error ?? "일정 삭제에 실패했습니다.");
        return;
      }

      if (selectedScheduleId === id) {
        setSelectedScheduleId(null);
      }
      setSchedules((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorMessage("일정 삭제 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSelectSchedulesView() {
    setActivePageId(null);
    setActivePage(null);
    syncPageUrl(null);
  }

  async function handleSelectPage(pageId: string) {
    setErrorMessage(null);
    setActivePageId(pageId);
    syncPageUrl(pageId);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch(
        `/api/pages/${encodeURIComponent(pageId)}?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        { cache: "no-store" }
      );
      if (latestWorkspaceRef.current !== targetWorkspaceId) {
        return;
      }
      const payload = (await response.json()) as {
        item?: PageDetail;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "문서를 불러오지 못했습니다.");
        setActivePageId(null);
        setActivePage(null);
        syncPageUrl(null);
        return;
      }
      setActivePage(payload.item);
    } catch {
      setErrorMessage("문서 조회 중 네트워크 오류가 발생했습니다.");
    }
  }

  async function handleCreatePage(parentPageId: string | null) {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch("/api/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: targetWorkspaceId,
          parentPageId,
          title: "제목 없음",
        }),
      });

      const payload = (await response.json()) as {
        item?: PageDetail;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "문서 생성에 실패했습니다.");
        return;
      }

      if (latestWorkspaceRef.current !== targetWorkspaceId) {
        return;
      }

      const created = payload.item;
      setPages((prev) => [
        ...prev,
        {
          id: created.id,
          workspaceId: created.workspaceId,
          parentPageId: created.parentPageId,
          title: created.title,
          sortOrder: created.sortOrder,
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
        },
      ]);
      setActivePageId(created.id);
      setActivePage(created);
      syncPageUrl(created.id);
    } catch {
      setErrorMessage("문서 생성 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAutoSavePage(
    pageId: string,
    workspaceId: string,
    input: UpdatePageInput
  ): Promise<boolean> {
    if (latestWorkspaceRef.current !== workspaceId) {
      return false;
    }

    try {
      const response = await fetch(
        `/api/pages/${encodeURIComponent(pageId)}?workspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      );

      const payload = (await response.json()) as {
        item?: PageDetail;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "문서 자동 저장에 실패했습니다.");
        return false;
      }

      if (latestWorkspaceRef.current !== workspaceId) {
        return false;
      }

      const updated = payload.item;
      setPages((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? {
                ...item,
                title: updated.title,
                parentPageId: updated.parentPageId,
                updatedAt: updated.updatedAt,
              }
            : item
        )
      );
      setActivePage((prev) =>
        prev && prev.id === updated.id
          ? {
              ...prev,
              title: updated.title,
              parentPageId: updated.parentPageId,
              updatedAt: updated.updatedAt,
            }
          : prev
      );
      return true;
    } catch {
      setErrorMessage("문서 자동 저장 중 네트워크 오류가 발생했습니다.");
      return false;
    }
  }

  async function handleMovePage(pageId: string, parentPageId: string | null) {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch(
        `/api/pages/${encodeURIComponent(pageId)}?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentPageId }),
        }
      );

      const payload = (await response.json()) as {
        item?: PageDetail;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        setErrorMessage(payload.error ?? "상위 페이지 변경에 실패했습니다.");
        return;
      }

      if (latestWorkspaceRef.current !== targetWorkspaceId) {
        return;
      }

      const updated = payload.item;
      setPages((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? { ...item, parentPageId: updated.parentPageId, updatedAt: updated.updatedAt }
            : item
        )
      );
      setActivePage((prev) => (prev && prev.id === updated.id ? updated : prev));
    } catch {
      setErrorMessage("상위 페이지 변경 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeletePage(pageId: string) {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const targetWorkspaceId = activeWorkspaceId;
      const response = await fetch(
        `/api/pages/${encodeURIComponent(pageId)}?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setErrorMessage(payload.error ?? "문서 삭제에 실패했습니다.");
        return;
      }

      if (latestWorkspaceRef.current !== targetWorkspaceId) {
        return;
      }

      const listRes = await fetch(
        `/api/pages?workspaceId=${encodeURIComponent(targetWorkspaceId)}`,
        { cache: "no-store" }
      );
      if (listRes.ok && latestWorkspaceRef.current === targetWorkspaceId) {
        const listData = (await listRes.json()) as { items: PageItem[] };
        setPages(listData.items);
        if (
          activePageId &&
          !listData.items.some((item) => item.id === activePageId)
        ) {
          setActivePageId(null);
          setActivePage(null);
          syncPageUrl(null);
        }
      } else if (activePageId === pageId) {
        setActivePageId(null);
        setActivePage(null);
        syncPageUrl(null);
      }
    } catch {
      setErrorMessage("문서 삭제 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#111111] md:flex-row">
      <WorkspaceSidebar
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        tags={tags}
        pages={pages}
        activePageId={activePageId}
        isBusy={isSubmitting}
        onSwitchWorkspace={handleSwitchWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onRenameWorkspace={handleRenameWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        onCreateTag={handleCreateTag}
        onDeleteTag={handleDeleteTag}
        onSelectSchedulesView={handleSelectSchedulesView}
        onSelectPage={(id) => void handleSelectPage(id)}
        onCreatePage={handleCreatePage}
        onDeletePage={handleDeletePage}
      />

      {/* 메인 콘텐츠 영역 */}
      <main className="min-w-0 flex-1 px-6 py-8 md:px-10 md:py-10">
        <header className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#525252]">
              현재 워크스페이스 · {activeWorkspace?.name ?? "기본 공간"}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#111111]">
              {activePage ? "문서 및 블록 에디터" : "개인용 노션 스타일 일정 관리 앱"}
            </h2>
          </div>

          {!activePage && (
            <div
              role="tablist"
              aria-label="뷰 전환"
              className="inline-flex items-center rounded-md border border-[#e5e5e5] bg-[#fafafa] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "list"
                    ? "bg-[#111111] text-white"
                    : "text-[#525252] hover:text-[#111111]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                리스트 뷰
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "calendar"}
                onClick={() => setViewMode("calendar")}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "calendar"
                    ? "bg-[#111111] text-white"
                    : "text-[#525252] hover:text-[#111111]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                캘린더 뷰
              </button>
            </div>
          )}
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="mt-6 flex items-center justify-between rounded-md border border-[#111111] bg-[#fafafa] px-4 py-3 text-sm text-[#111111]"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="오류 메시지 닫기"
              className="text-[#525252] hover:text-[#111111]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activePage ? (
          <PageEditor
            page={activePage}
            allPages={pages}
            isBusy={isSubmitting}
            onAutoSave={handleAutoSavePage}
            onMoveParent={handleMovePage}
            onCreateSubpage={(parentId) => handleCreatePage(parentId)}
            onDeletePage={handleDeletePage}
            onSelectPage={(id) => void handleSelectPage(id)}
            onBackToSchedules={handleSelectSchedulesView}
          />
        ) : (
          <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            {/* 새 일정 추가 폼 */}
            <section
              aria-label="새 일정 추가"
              className="rounded-lg border border-[#e5e5e5] bg-[#fafafa] p-5"
            >
              <h3 className="text-sm font-semibold text-[#111111]">
                새 일정 추가
              </h3>
              <form onSubmit={handleCreateSchedule} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="schedule-title"
                      className="mb-1 block text-xs font-medium text-[#525252]"
                    >
                      일정 제목
                    </label>
                    <input
                      id="schedule-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="예: 주간 일정 정리"
                      className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-sm text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="schedule-start-date"
                      className="mb-1 block text-xs font-medium text-[#525252]"
                    >
                      시작일
                    </label>
                    <input
                      id="schedule-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="schedule-status"
                      className="mb-1 block text-xs font-medium text-[#525252]"
                    >
                      상태
                    </label>
                    <select
                      id="schedule-status"
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as ScheduleStatus)
                      }
                      className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="schedule-memo"
                    className="mb-1 block text-xs font-medium text-[#525252]"
                  >
                    상세 메모
                  </label>
                  <textarea
                    id="schedule-memo"
                    rows={2}
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="일정에 대한 메모를 입력하세요."
                    className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-sm text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs font-medium text-[#525252]">
                      태그 선택:
                    </span>
                    {tags.length === 0 ? (
                      <span className="text-xs text-[#737373]">
                        좌측에서 태그를 먼저 추가할 수 있습니다.
                      </span>
                    ) : (
                      tags.map((tag) => {
                        const selected = selectedTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() =>
                              setSelectedTagIds((prev) =>
                                toggleSelection(prev, tag.id)
                              )
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? "border-[#111111] bg-[#111111] text-white"
                                : "border-[#e5e5e5] bg-white text-[#525252] hover:border-[#111111] hover:text-[#111111]"
                            }`}
                          >
                            #{tag.name}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#111111] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    일정 추가
                  </button>
                </div>
              </form>
            </section>

            {/* 상태 · 태그 · 검색 필터 바 */}
            <section
              aria-label="일정 필터"
              className="mt-6 flex flex-col gap-3 rounded-lg border border-[#e5e5e5] bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      statusFilter === "all"
                        ? "border-[#111111] bg-[#111111] text-white"
                        : "border-[#e5e5e5] bg-white text-[#525252] hover:border-[#111111]"
                    }`}
                  >
                    전체
                  </button>
                  {STATUS_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setStatusFilter(option.value)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        statusFilter === option.value
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#e5e5e5] bg-white text-[#525252] hover:border-[#111111]"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="제목 또는 메모 검색"
                      aria-label="일정 검색"
                      className="w-48 rounded-md border border-[#e5e5e5] bg-[#fafafa] py-1 pr-2.5 pl-8 text-xs text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:bg-white focus:outline-none"
                    />
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("all");
                        setTagFilterId(null);
                        setSearchQuery("");
                      }}
                      className="rounded-md border border-[#e5e5e5] px-2.5 py-1 text-xs font-medium text-[#525252] hover:border-[#111111] hover:text-[#111111]"
                    >
                      필터 초기화
                    </button>
                  )}
                </div>
              </div>

              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e5e5] pt-3">
                  <span className="mr-1 text-[11px] font-medium text-[#525252]">
                    태그 필터:
                  </span>
                  {tags.map((tag) => {
                    const active = tagFilterId === tag.id;
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() =>
                          setTagFilterId((prev) =>
                            prev === tag.id ? null : tag.id
                          )
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          active
                            ? "border-[#111111] bg-[#111111] text-white"
                            : "border-[#e5e5e5] bg-[#fafafa] text-[#525252] hover:border-[#111111]"
                        }`}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 뷰 영역: 리스트 뷰 또는 월간 캘린더 뷰 */}
            {viewMode === "calendar" ? (
              <CalendarView
                schedules={filteredSchedules}
                selectedScheduleId={selectedScheduleId}
                onSelectSchedule={(id) => setSelectedScheduleId(id)}
                onSelectDateForCreate={(dateStr) => {
                  setStartDate(dateStr);
                  document.getElementById("schedule-title")?.focus();
                }}
              />
            ) : (
              <section aria-label="일정 목록" className="mt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111111]">
                    등록된 일정 ({filteredSchedules.length}
                    {hasActiveFilters ? ` / 전체 ${schedules.length}` : ""})
                  </h3>
                </div>

                {filteredSchedules.length === 0 ? (
                  <div className="mt-3 rounded-lg border border-dashed border-[#e5e5e5] p-8 text-center text-sm text-[#525252]">
                    {hasActiveFilters
                      ? "조건에 일치하는 일정이 없습니다."
                      : "아직 등록된 일정이 없습니다. 위 입력 양식에서 첫 일정을 추가해 보세요."}
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {filteredSchedules.map((item) => {
                      const isDone = item.status === "done";
                      const isSelected = selectedScheduleId === item.id;

                      return (
                        <li
                          key={item.id}
                          className={`rounded-lg border bg-white p-4 transition-colors ${
                            isSelected
                              ? "border-[#111111]"
                              : "border-[#e5e5e5] hover:border-[#d4d4d4]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <button
                                type="button"
                                onClick={() => handleToggleDone(item)}
                                disabled={isSubmitting}
                                aria-label={`${item.title} 완료 상태 전환`}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                                  isDone
                                    ? "border-[#111111] bg-[#111111] text-white"
                                    : "border-[#d4d4d4] bg-white text-transparent hover:border-[#111111]"
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>

                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedScheduleId(item.id)
                                    }
                                    className={`text-left text-sm font-medium hover:underline ${
                                      isDone
                                        ? "text-[#737373] line-through"
                                        : "text-[#111111]"
                                    }`}
                                  >
                                    {item.title}
                                  </button>
                                  <span className="rounded border border-[#e5e5e5] bg-[#fafafa] px-2 py-0.5 text-[11px] font-medium text-[#525252]">
                                    {STATUS_LABEL_MAP[item.status]}
                                  </span>
                                  <span className="text-xs text-[#525252]">
                                    {item.startDate}
                                    {item.endDate ? ` ~ ${item.endDate}` : ""}
                                  </span>
                                </div>

                                {item.memo && (
                                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#525252]">
                                    {item.memo}
                                  </p>
                                )}

                                {item.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {item.tags.map((tag) => (
                                      <span
                                        key={tag.id}
                                        className="rounded bg-[#f5f5f5] px-2 py-0.5 text-[11px] font-medium text-[#111111]"
                                      >
                                        #{tag.name}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedScheduleId(
                                    isSelected ? null : item.id
                                  )
                                }
                                disabled={isSubmitting}
                                aria-label={`${item.title} 상세 메모 열기`}
                                className={`rounded-md p-1.5 transition-colors ${
                                  isSelected
                                    ? "bg-[#111111] text-white"
                                    : "text-[#525252] hover:bg-[#fafafa] hover:text-[#111111]"
                                }`}
                              >
                                <FileText className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSchedule(item.id)}
                                disabled={isSubmitting}
                                aria-label={`${item.title} 삭제`}
                                className="rounded-md p-1.5 text-[#525252] transition-colors hover:bg-[#fafafa] hover:text-[#111111]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>

          {selectedSchedule && (
            <ScheduleDetailPanel
              schedule={selectedSchedule}
              tags={tags}
              isBusy={isSubmitting}
              onSave={handleSaveUpdate}
              onDelete={handleDeleteSchedule}
              onClose={() => setSelectedScheduleId(null)}
            />
          )}
        </div>
        )}
      </main>
    </div>
  );
}
