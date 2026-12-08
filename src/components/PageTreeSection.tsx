"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Plus,
  Trash2,
} from "lucide-react";
import type { PageItem } from "@/types/page";

interface PageTreeSectionProps {
  pages: PageItem[];
  activePageId: string | null;
  isBusy: boolean;
  onSelectPage: (pageId: string) => void;
  onCreatePage: (parentPageId: string | null) => Promise<void>;
  onDeletePage: (pageId: string) => Promise<void>;
}

interface PageTreeNode {
  page: PageItem;
  children: PageTreeNode[];
}

function buildPageTree(pages: PageItem[]): PageTreeNode[] {
  const nodeMap = new Map<string, PageTreeNode>();
  for (const page of pages) {
    nodeMap.set(page.id, { page, children: [] });
  }

  const roots: PageTreeNode[] = [];
  for (const page of pages) {
    const node = nodeMap.get(page.id);
    if (!node) continue;
    if (page.parentPageId && nodeMap.has(page.parentPageId)) {
      nodeMap.get(page.parentPageId)?.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function PageTreeSection({
  pages,
  activePageId,
  isBusy,
  onSelectPage,
  onCreatePage,
  onDeletePage,
}: PageTreeSectionProps) {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const tree = useMemo(() => buildPageTree(pages), [pages]);

  function toggleExpand(pageId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pageId)) {
        next.delete(pageId);
      } else {
        next.add(pageId);
      }
      return next;
    });
  }

  async function handleCreateChild(parentPageId: string) {
    setCollapsedIds((prev) => {
      if (!prev.has(parentPageId)) return prev;
      const next = new Set(prev);
      next.delete(parentPageId);
      return next;
    });
    await onCreatePage(parentPageId);
  }

  function renderNodes(nodes: PageTreeNode[], depth: number) {
    return (
      <ul className="space-y-1">
        {nodes.map((node) => {
          const { page, children } = node;
          const hasChildren = children.length > 0;
          const isExpanded = !collapsedIds.has(page.id);
          const isActive = page.id === activePageId;

          return (
            <li key={page.id}>
              <div
                style={{ paddingLeft: `${depth * 14 + 6}px` }}
                className={`group flex items-center justify-between gap-1 rounded-md border py-1.5 pr-1.5 transition-colors ${
                  isActive
                    ? "border-[#111111] bg-white"
                    : "border-transparent hover:border-[#e5e5e5] hover:bg-white"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(page.id)}
                      aria-label={
                        isExpanded
                          ? `${page.title} 하위 페이지 접기`
                          : `${page.title} 하위 페이지 펼치기`
                      }
                      aria-expanded={isExpanded}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[#525252] hover:bg-[#f5f5f5] hover:text-[#111111]"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                    </button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block h-4 w-4 shrink-0"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectPage(page.id)}
                    disabled={isBusy}
                    aria-current={isActive ? "page" : undefined}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <FileText
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? "text-[#111111]" : "text-[#737373]"
                      }`}
                    />
                    <span
                      className={`truncate text-xs ${
                        isActive
                          ? "font-semibold text-[#111111]"
                          : "font-medium text-[#525252] group-hover:text-[#111111]"
                      }`}
                    >
                      {page.title}
                    </span>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => void handleCreateChild(page.id)}
                    disabled={isBusy}
                    aria-label={`${page.title} 하위 페이지 추가`}
                    title="하위 페이지 추가"
                    className="rounded p-1 text-[#737373] transition-colors hover:bg-[#fafafa] hover:text-[#111111] disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeletePage(page.id)}
                    disabled={isBusy}
                    aria-label={`${page.title} 페이지 삭제`}
                    title="페이지 삭제"
                    className="rounded p-1 text-[#737373] transition-colors hover:bg-[#fafafa] hover:text-[#111111] disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {hasChildren && isExpanded && (
                <div className="mt-1">{renderNodes(children, depth + 1)}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section aria-label="문서 트리" className="space-y-2.5">
      <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-[#525252] uppercase">
        <span className="flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" />
          <span>문서 ({pages.length})</span>
        </span>
        <button
          type="button"
          onClick={() => void onCreatePage(null)}
          disabled={isBusy}
          aria-label="새 페이지 추가"
          title="새 페이지 추가"
          className="inline-flex items-center gap-1 rounded border border-[#e5e5e5] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#111111] normal-case transition-colors hover:border-[#111111] disabled:opacity-50"
        >
          <Plus className="h-3 w-3" />
          <span>새 페이지</span>
        </button>
      </div>

      {pages.length === 0 ? (
        <p className="rounded-md border border-dashed border-[#e5e5e5] bg-white px-3 py-2.5 text-xs text-[#737373]">
          아직 작성된 문서가 없습니다.
        </p>
      ) : (
        renderNodes(tree, 0)
      )}
    </section>
  );
}
