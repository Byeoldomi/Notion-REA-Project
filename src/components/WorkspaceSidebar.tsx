"use client";

import { useState } from "react";
import {
  CalendarDays,
  Check,
  FolderKanban,
  Pencil,
  Plus,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import { PageTreeSection } from "@/components/PageTreeSection";
import type { PageItem } from "@/types/page";
import type { Tag, Workspace } from "@/types/schedule";

interface WorkspaceSidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  tags: Tag[];
  pages: PageItem[];
  activePageId: string | null;
  isBusy: boolean;
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => Promise<boolean>;
  onRenameWorkspace: (workspaceId: string, name: string) => Promise<boolean>;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onCreateTag: (name: string) => Promise<boolean>;
  onDeleteTag: (tagId: string) => Promise<void>;
  onSelectSchedulesView: () => void;
  onSelectPage: (pageId: string) => void;
  onCreatePage: (parentPageId: string | null) => Promise<void>;
  onDeletePage: (pageId: string) => Promise<void>;
}

function getWorkspaceInitial(name: string): string {
  const chars = Array.from(name.trim());
  return chars[0] ?? "W";
}

export function WorkspaceSidebar({
  workspaces,
  activeWorkspaceId,
  tags,
  pages,
  activePageId,
  isBusy,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  onCreateTag,
  onDeleteTag,
  onSelectSchedulesView,
  onSelectPage,
  onCreatePage,
  onDeletePage,
}: WorkspaceSidebarProps) {
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [newTagName, setNewTagName] = useState("");

  const activeWorkspace =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0];
  const isSingleWorkspace = workspaces.length <= 1;

  async function handleWorkspaceSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await onCreateWorkspace(newWorkspaceName);
    if (ok) {
      setNewWorkspaceName("");
    }
  }

  async function handleRenameSubmit(workspaceId: string) {
    const ok = await onRenameWorkspace(workspaceId, renameValue);
    if (ok) {
      setRenamingId(null);
      setRenameValue("");
    }
  }

  async function handleTagSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await onCreateTag(newTagName);
    if (ok) {
      setNewTagName("");
    }
  }

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[#e5e5e5] bg-[#fafafa] px-5 py-6 md:w-72 md:border-r md:border-b-0">
      <div className="space-y-7">
        {/* 노션 스타일 현재 워크스페이스 헤더 */}
        <div className="rounded-lg border border-[#e5e5e5] bg-white p-3">
          <p className="text-[11px] font-medium tracking-wider text-[#525252] uppercase">
            Personal Workspace
          </p>
          <div className="mt-2 flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#111111] text-xs font-semibold text-white"
            >
              {activeWorkspace ? getWorkspaceInitial(activeWorkspace.name) : "W"}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-sm font-semibold text-[#111111]">
                {activeWorkspace?.name ?? "기본 공간"}
              </h1>
              <p className="text-[11px] text-[#525252]">
                공간 {workspaces.length}개 · 로컬 격리
              </p>
            </div>
          </div>
        </div>

        {/* 워크스페이스 스위처 */}
        <section aria-label="워크스페이스 스위처" className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-[#525252] uppercase">
            <span className="flex items-center gap-1.5">
              <FolderKanban className="h-3.5 w-3.5" />
              <span>워크스페이스 ({workspaces.length})</span>
            </span>
          </div>

          <ul aria-label="워크스페이스 목록" className="space-y-1.5">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspaceId;
              const isRenaming = renamingId === ws.id;

              return (
                <li
                  key={ws.id}
                  className={`rounded-md border px-2.5 py-2 transition-colors ${
                    isActive
                      ? "border-[#111111] bg-white"
                      : "border-[#e5e5e5] bg-white/60 hover:border-[#d4d4d4] hover:bg-white"
                  }`}
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        aria-label="워크스페이스 새 이름"
                        maxLength={40}
                        className="min-w-0 flex-1 rounded border border-[#e5e5e5] bg-white px-2 py-1 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameSubmit(ws.id)}
                        disabled={isBusy}
                        aria-label="워크스페이스 이름 저장"
                        className="rounded bg-[#111111] p-1 text-white hover:bg-[#262626] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(null);
                          setRenameValue("");
                        }}
                        disabled={isBusy}
                        aria-label="워크스페이스 이름 변경 취소"
                        className="rounded border border-[#e5e5e5] p-1 text-[#525252] hover:text-[#111111]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSwitchWorkspace(ws.id)}
                        disabled={isBusy}
                        aria-current={isActive ? "true" : undefined}
                        aria-label={`${ws.name} 워크스페이스로 전환`}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold ${
                            isActive
                              ? "bg-[#111111] text-white"
                              : "bg-[#e5e5e5] text-[#111111]"
                          }`}
                        >
                          {getWorkspaceInitial(ws.name)}
                        </span>
                        <span
                          className={`truncate text-xs ${
                            isActive
                              ? "font-semibold text-[#111111]"
                              : "font-medium text-[#525252] hover:text-[#111111]"
                          }`}
                        >
                          {ws.name}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(ws.id);
                            setRenameValue(ws.name);
                          }}
                          disabled={isBusy}
                          aria-label={`${ws.name} 이름 변경`}
                          className="rounded p-1 text-[#737373] transition-colors hover:bg-[#fafafa] hover:text-[#111111] disabled:opacity-40"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          disabled={isBusy || isSingleWorkspace}
                          title={
                            isSingleWorkspace
                              ? "마지막 남은 워크스페이스는 삭제할 수 없습니다."
                              : `${ws.name} 삭제`
                          }
                          aria-label={`${ws.name} 워크스페이스 삭제`}
                          className="rounded p-1 text-[#737373] transition-colors hover:bg-[#fafafa] hover:text-[#111111] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <form onSubmit={handleWorkspaceSubmit} className="flex gap-1.5">
            <input
              type="text"
              value={newWorkspaceName}
              onChange={(e) => setNewWorkspaceName(e.target.value)}
              placeholder="새 워크스페이스 이름"
              aria-label="새 워크스페이스 이름"
              maxLength={40}
              className="min-w-0 flex-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy}
              aria-label="워크스페이스 추가"
              className="inline-flex items-center justify-center rounded-md bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>

        {/* 일정 관리 홈 네비게이션 */}
        <section aria-label="공간 메뉴">
          <button
            type="button"
            onClick={onSelectSchedulesView}
            aria-current={activePageId === null ? "page" : undefined}
            className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors ${
              activePageId === null
                ? "border-[#111111] bg-[#111111] text-white"
                : "border-[#e5e5e5] bg-white text-[#111111] hover:border-[#111111]"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>일정 관리</span>
          </button>
        </section>

        {/* 현재 워크스페이스 전용 계층형 문서 트리 */}
        <PageTreeSection
          pages={pages}
          activePageId={activePageId}
          isBusy={isBusy}
          onSelectPage={onSelectPage}
          onCreatePage={onCreatePage}
          onDeletePage={onDeletePage}
        />

        {/* 현재 워크스페이스 전용 태그 관리 */}
        <section aria-label="태그 관리" className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#525252] uppercase">
            <TagIcon className="h-3.5 w-3.5" />
            <span>현재 공간 태그 ({tags.length})</span>
          </div>

          <form onSubmit={handleTagSubmit} className="flex gap-1.5">
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="새 태그 이름"
              aria-label="새 태그 이름"
              maxLength={30}
              className="min-w-0 flex-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy}
              aria-label="태그 추가"
              className="inline-flex items-center justify-center rounded-md bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>

          {tags.length === 0 ? (
            <p className="text-xs text-[#737373]">
              이 공간에 등록된 태그가 없습니다.
            </p>
          ) : (
            <ul className="space-y-1">
              {tags.map((tag) => (
                <li
                  key={tag.id}
                  className="flex items-center justify-between rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-[#111111]">
                    #{tag.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteTag(tag.id)}
                    disabled={isBusy}
                    aria-label={`${tag.name} 태그 삭제`}
                    className="ml-2 text-[#737373] transition-colors hover:text-[#111111] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-8 rounded-md border border-[#e5e5e5] bg-white p-3.5 text-xs text-[#525252]">
        <p className="font-medium text-[#111111]">로컬 SQLite 저장소 격리됨</p>
        <p className="mt-1 leading-relaxed">
          워크스페이스별 일정, 문서(페이지)와 태그는 로컬 파일(data/schedule.db)에 독립적으로 저장됩니다.
        </p>
      </div>
    </aside>
  );
}
