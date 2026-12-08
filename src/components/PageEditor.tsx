"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Code2,
  FilePlus2,
  Heading1,
  Heading2,
  List,
  Minus,
  RotateCcw,
  Trash2,
  Type,
  CheckSquare,
} from "lucide-react";
import type {
  BlockType,
  PageBlockInput,
  PageDetail,
  PageItem,
  UpdatePageInput,
} from "@/types/page";

interface PageEditorProps {
  page: PageDetail;
  allPages: PageItem[];
  isBusy: boolean;
  onAutoSave: (
    pageId: string,
    workspaceId: string,
    input: UpdatePageInput
  ) => Promise<boolean>;
  onMoveParent: (pageId: string, parentPageId: string | null) => Promise<void>;
  onCreateSubpage: (parentPageId: string) => Promise<void>;
  onDeletePage: (pageId: string) => Promise<void>;
  onSelectPage: (pageId: string) => void;
  onBackToSchedules: () => void;
}

interface EditableBlock {
  id: string;
  type: BlockType;
  content: string;
  checked: boolean;
}

type SaveStatus = "saved" | "dirty" | "saving" | "error";

const BLOCK_TYPE_OPTIONS: Array<{ value: BlockType; label: string }> = [
  { value: "heading1", label: "제목 1" },
  { value: "heading2", label: "제목 2" },
  { value: "paragraph", label: "본문" },
  { value: "bullet_list", label: "글머리 기호" },
  { value: "todo", label: "체크리스트" },
  { value: "code", label: "코드" },
  { value: "divider", label: "구분선" },
];

const SAVE_STATUS_LABEL: Record<SaveStatus, string> = {
  saved: "저장됨",
  dirty: "변경됨",
  saving: "저장 중...",
  error: "저장 실패",
};

function createLocalBlockId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `blk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function collectDescendantIds(pages: PageItem[], rootId: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const item of pages) {
    if (!item.parentPageId) continue;
    const list = childrenByParent.get(item.parentPageId) ?? [];
    list.push(item.id);
    childrenByParent.set(item.parentPageId, list);
  }

  const descendants = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || descendants.has(current)) continue;
    descendants.add(current);
    const next = childrenByParent.get(current);
    if (next) {
      stack.push(...next);
    }
  }
  return descendants;
}

function buildBreadcrumbs(pages: PageItem[], current: PageItem): PageItem[] {
  const pageMap = new Map(pages.map((item) => [item.id, item]));
  const chain: PageItem[] = [];
  const visited = new Set<string>();

  let cursorId = current.parentPageId;
  while (cursorId && !visited.has(cursorId)) {
    visited.add(cursorId);
    const parent = pageMap.get(cursorId);
    if (!parent) break;
    chain.unshift(parent);
    cursorId = parent.parentPageId;
  }

  return chain;
}

function toEditableBlocks(page: PageDetail): EditableBlock[] {
  if (page.blocks.length === 0) {
    return [
      {
        id: createLocalBlockId(),
        type: "paragraph",
        content: "",
        checked: false,
      },
    ];
  }
  return page.blocks.map((block) => ({
    id: block.id,
    type: block.type,
    content: block.content,
    checked: block.checked,
  }));
}

export function PageEditor({
  page,
  allPages,
  isBusy,
  onAutoSave,
  onMoveParent,
  onCreateSubpage,
  onDeletePage,
  onSelectPage,
  onBackToSchedules,
}: PageEditorProps) {
  const [title, setTitle] = useState(page.title);
  const [blocks, setBlocks] = useState<EditableBlock[]>(() =>
    toEditableBlocks(page)
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<{
    pageId: string;
    workspaceId: string;
    title: string;
    blocks: EditableBlock[];
  } | null>(null);
  const activeIdentityRef = useRef({
    pageId: page.id,
    workspaceId: page.workspaceId,
  });

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingPayloadRef.current = null;
    activeIdentityRef.current = {
      pageId: page.id,
      workspaceId: page.workspaceId,
    };
    setTitle(page.title);
    setBlocks(toEditableBlocks(page));
    setSaveStatus("saved");
  }, [page.id, page.workspaceId]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const breadcrumbs = useMemo(
    () => buildBreadcrumbs(allPages, page),
    [allPages, page]
  );

  const parentCandidates = useMemo(() => {
    const blockedIds = collectDescendantIds(allPages, page.id);
    blockedIds.add(page.id);
    return allPages.filter((candidate) => !blockedIds.has(candidate.id));
  }, [allPages, page.id]);

  async function flushSave(
    targetPageId: string,
    targetWorkspaceId: string,
    nextTitle: string,
    nextBlocks: EditableBlock[]
  ) {
    if (
      activeIdentityRef.current.pageId !== targetPageId ||
      activeIdentityRef.current.workspaceId !== targetWorkspaceId
    ) {
      return;
    }

    setSaveStatus("saving");
    const payloadBlocks: PageBlockInput[] = nextBlocks.map((block) => ({
      id: block.id,
      type: block.type,
      content: block.type === "divider" ? "" : block.content,
      checked: block.type === "todo" ? block.checked : false,
    }));

    const ok = await onAutoSave(targetPageId, targetWorkspaceId, {
      title: nextTitle,
      blocks: payloadBlocks,
    });

    if (
      activeIdentityRef.current.pageId !== targetPageId ||
      activeIdentityRef.current.workspaceId !== targetWorkspaceId
    ) {
      return;
    }

    if (ok) {
      pendingPayloadRef.current = null;
      setSaveStatus("saved");
    } else {
      setSaveStatus("error");
    }
  }

  function scheduleAutoSave(nextTitle: string, nextBlocks: EditableBlock[]) {
    const targetPageId = page.id;
    const targetWorkspaceId = page.workspaceId;

    pendingPayloadRef.current = {
      pageId: targetPageId,
      workspaceId: targetWorkspaceId,
      title: nextTitle,
      blocks: nextBlocks,
    };
    setSaveStatus("dirty");

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void flushSave(targetPageId, targetWorkspaceId, nextTitle, nextBlocks);
    }, 400);
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    scheduleAutoSave(nextTitle, blocks);
  }

  function updateBlocksAndSave(
    updater: (prev: EditableBlock[]) => EditableBlock[]
  ) {
    setBlocks((prev) => {
      const next = updater(prev);
      scheduleAutoSave(title, next);
      return next;
    });
  }

  function handleAddBlock(type: BlockType) {
    updateBlocksAndSave((prev) => [
      ...prev,
      {
        id: createLocalBlockId(),
        type,
        content: "",
        checked: false,
      },
    ]);
  }

  function handleRemoveBlock(blockId: string) {
    updateBlocksAndSave((prev) => {
      const filtered = prev.filter((b) => b.id !== blockId);
      return filtered.length > 0
        ? filtered
        : [
            {
              id: createLocalBlockId(),
              type: "paragraph",
              content: "",
              checked: false,
            },
          ];
    });
  }

  function handleMoveBlock(index: number, direction: -1 | 1) {
    updateBlocksAndSave((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function handleRetrySave() {
    const pending = pendingPayloadRef.current;
    if (pending) {
      void flushSave(
        pending.pageId,
        pending.workspaceId,
        pending.title,
        pending.blocks
      );
      return;
    }
    void flushSave(page.id, page.workspaceId, title, blocks);
  }

  return (
    <section
      aria-label="문서 에디터"
      className="mt-6 rounded-lg border border-[#e5e5e5] bg-white p-6 md:p-8"
    >
      {/* 상단 탐색·계층·저장 상태 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5e5] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToSchedules}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#e5e5e5] bg-[#fafafa] px-2.5 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:border-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>일정으로 돌아가기</span>
          </button>

          {breadcrumbs.length > 0 && (
            <nav
              aria-label="문서 경로"
              className="flex flex-wrap items-center gap-1 text-xs text-[#525252]"
            >
              {breadcrumbs.map((ancestor) => (
                <span key={ancestor.id} className="flex items-center gap-1">
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => onSelectPage(ancestor.id)}
                    className="rounded px-1 py-0.5 hover:bg-[#fafafa] hover:text-[#111111]"
                  >
                    {ancestor.title}
                  </button>
                </span>
              ))}
              <span>/</span>
              <span className="font-medium text-[#111111]">
                {title.trim() || "제목 없음"}
              </span>
            </nav>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            aria-live="polite"
            data-testid="page-save-status"
            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
              saveStatus === "error"
                ? "border-[#111111] bg-[#111111] text-white"
                : "border-[#e5e5e5] bg-[#fafafa] text-[#525252]"
            }`}
          >
            {SAVE_STATUS_LABEL[saveStatus]}
          </span>

          {saveStatus === "error" && (
            <button
              type="button"
              onClick={handleRetrySave}
              className="inline-flex items-center gap-1 rounded-md border border-[#111111] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:bg-[#fafafa]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>재시도</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onCreateSubpage(page.id)}
            disabled={isBusy}
            className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:border-[#111111] disabled:opacity-50"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>하위 페이지 추가</span>
          </button>

          <button
            type="button"
            onClick={() => void onDeletePage(page.id)}
            disabled={isBusy}
            aria-label="현재 페이지 삭제"
            className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#525252] transition-colors hover:border-[#111111] hover:text-[#111111] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>페이지 삭제</span>
          </button>
        </div>
      </div>

      {/* 상위 페이지 이동(계층 위치) 선택 */}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <label
          htmlFor="page-parent-select"
          className="font-medium text-[#525252]"
        >
          상위 페이지:
        </label>
        <select
          id="page-parent-select"
          aria-label="상위 페이지 선택"
          value={page.parentPageId ?? ""}
          disabled={isBusy}
          onChange={(e) => {
            const nextParentId = e.target.value === "" ? null : e.target.value;
            void onMoveParent(page.id, nextParentId);
          }}
          className="rounded-md border border-[#e5e5e5] bg-[#fafafa] px-2.5 py-1 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
        >
          <option value="">최상위 페이지 (루트)</option>
          {parentCandidates.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.title}
            </option>
          ))}
        </select>
      </div>

      {/* 페이지 제목 */}
      <div className="mt-6">
        <input
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="제목 없음"
          aria-label="페이지 제목"
          maxLength={120}
          className="w-full border-none bg-transparent text-3xl font-bold tracking-tight text-[#111111] placeholder:text-[#d4d4d4] focus:outline-none"
        />
      </div>

      {/* 블록 목록 */}
      <div className="mt-6 space-y-3" aria-label="문서 블록 목록">
        {blocks.map((block, index) => (
          <div
            key={block.id}
            data-testid={`block-row-${index}`}
            className="group flex items-start gap-2 rounded-md border border-[#e5e5e5] bg-[#fafafa]/60 p-2.5 transition-colors focus-within:border-[#111111] focus-within:bg-white"
          >
            <select
              aria-label={`블록 ${index + 1} 유형`}
              value={block.type}
              onChange={(e) => {
                const nextType = e.target.value as BlockType;
                updateBlocksAndSave((prev) =>
                  prev.map((item) =>
                    item.id === block.id
                      ? {
                          ...item,
                          type: nextType,
                          content: nextType === "divider" ? "" : item.content,
                        }
                      : item
                  )
                );
              }}
              className="mt-0.5 shrink-0 rounded border border-[#e5e5e5] bg-white px-2 py-1 text-[11px] font-medium text-[#525252] focus:border-[#111111] focus:outline-none"
            >
              {BLOCK_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <div className="min-w-0 flex-1">
              {block.type === "divider" ? (
                <div className="py-3">
                  <hr className="border-t border-[#d4d4d4]" />
                </div>
              ) : block.type === "todo" ? (
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateBlocksAndSave((prev) =>
                        prev.map((item) =>
                          item.id === block.id
                            ? { ...item, checked: !item.checked }
                            : item
                        )
                      )
                    }
                    aria-label={`체크리스트 ${index + 1} 완료 토글`}
                    aria-pressed={block.checked}
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      block.checked
                        ? "border-[#111111] bg-[#111111] text-white"
                        : "border-[#a3a3a3] bg-white text-transparent hover:border-[#111111]"
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <input
                    type="text"
                    value={block.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateBlocksAndSave((prev) =>
                        prev.map((item) =>
                          item.id === block.id ? { ...item, content: val } : item
                        )
                      );
                    }}
                    placeholder="할 일을 입력하세요..."
                    aria-label={`블록 ${index + 1} 내용`}
                    className={`w-full bg-transparent py-0.5 text-sm focus:outline-none ${
                      block.checked
                        ? "text-[#737373] line-through"
                        : "text-[#111111]"
                    }`}
                  />
                </div>
              ) : block.type === "bullet_list" ? (
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 text-sm font-bold text-[#111111]"
                  >
                    •
                  </span>
                  <input
                    type="text"
                    value={block.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateBlocksAndSave((prev) =>
                        prev.map((item) =>
                          item.id === block.id ? { ...item, content: val } : item
                        )
                      );
                    }}
                    placeholder="목록 항목을 입력하세요..."
                    aria-label={`블록 ${index + 1} 내용`}
                    className="w-full bg-transparent py-0.5 text-sm text-[#111111] placeholder:text-[#a3a3a3] focus:outline-none"
                  />
                </div>
              ) : block.type === "code" ? (
                <textarea
                  rows={3}
                  value={block.content}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateBlocksAndSave((prev) =>
                      prev.map((item) =>
                        item.id === block.id ? { ...item, content: val } : item
                      )
                    );
                  }}
                  placeholder="코드를 입력하세요..."
                  aria-label={`블록 ${index + 1} 코드 내용`}
                  className="w-full rounded border border-[#e5e5e5] bg-[#111111] px-3 py-2 font-mono text-xs leading-relaxed text-white placeholder:text-[#737373] focus:outline-none"
                />
              ) : block.type === "heading1" ? (
                <input
                  type="text"
                  value={block.content}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateBlocksAndSave((prev) =>
                      prev.map((item) =>
                        item.id === block.id ? { ...item, content: val } : item
                      )
                    );
                  }}
                  placeholder="큰 제목을 입력하세요..."
                  aria-label={`블록 ${index + 1} 내용`}
                  className="w-full bg-transparent py-0.5 text-xl font-bold text-[#111111] placeholder:text-[#a3a3a3] focus:outline-none"
                />
              ) : block.type === "heading2" ? (
                <input
                  type="text"
                  value={block.content}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateBlocksAndSave((prev) =>
                      prev.map((item) =>
                        item.id === block.id ? { ...item, content: val } : item
                      )
                    );
                  }}
                  placeholder="중간 제목을 입력하세요..."
                  aria-label={`블록 ${index + 1} 내용`}
                  className="w-full bg-transparent py-0.5 text-lg font-semibold text-[#111111] placeholder:text-[#a3a3a3] focus:outline-none"
                />
              ) : (
                <textarea
                  rows={2}
                  value={block.content}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateBlocksAndSave((prev) =>
                      prev.map((item) =>
                        item.id === block.id ? { ...item, content: val } : item
                      )
                    );
                  }}
                  placeholder="본문 내용을 입력하세요..."
                  aria-label={`블록 ${index + 1} 내용`}
                  className="w-full resize-y bg-transparent py-0.5 text-sm leading-relaxed text-[#111111] placeholder:text-[#a3a3a3] focus:outline-none"
                />
              )}
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleMoveBlock(index, -1)}
                disabled={index === 0}
                aria-label={`블록 ${index + 1} 위로 이동`}
                className="rounded p-1 text-[#737373] hover:bg-white hover:text-[#111111] disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleMoveBlock(index, 1)}
                disabled={index === blocks.length - 1}
                aria-label={`블록 ${index + 1} 아래로 이동`}
                className="rounded p-1 text-[#737373] hover:bg-white hover:text-[#111111] disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleRemoveBlock(block.id)}
                aria-label={`블록 ${index + 1} 삭제`}
                className="rounded p-1 text-[#737373] hover:bg-white hover:text-[#111111]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 하단 블록 추가 툴바 */}
      <div
        aria-label="블록 추가 툴바"
        className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-[#e5e5e5] pt-4"
      >
        <span className="mr-1 text-xs font-medium text-[#525252]">
          블록 추가:
        </span>
        <button
          type="button"
          onClick={() => handleAddBlock("heading1")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <Heading1 className="h-3.5 w-3.5" />
          <span>제목 1</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("heading2")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <Heading2 className="h-3.5 w-3.5" />
          <span>제목 2</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("paragraph")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <Type className="h-3.5 w-3.5" />
          <span>본문</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("bullet_list")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <List className="h-3.5 w-3.5" />
          <span>목록</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("todo")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <CheckSquare className="h-3.5 w-3.5" />
          <span>체크리스트</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("code")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>코드</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddBlock("divider")}
          className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111]"
        >
          <Minus className="h-3.5 w-3.5" />
          <span>구분선</span>
        </button>
      </div>
    </section>
  );
}
