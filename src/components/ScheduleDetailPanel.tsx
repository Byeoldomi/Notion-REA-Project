"use client";

import { useEffect, useState } from "react";
import { Save, Trash2, X } from "lucide-react";
import { STATUS_OPTIONS, toggleSelection } from "@/lib/schedule-ui";
import type {
  ScheduleItem,
  ScheduleStatus,
  Tag,
  UpdateScheduleInput,
} from "@/types/schedule";

interface ScheduleDetailPanelProps {
  schedule: ScheduleItem;
  tags: Tag[];
  isBusy: boolean;
  onSave: (id: string, input: UpdateScheduleInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export function ScheduleDetailPanel({
  schedule,
  tags,
  isBusy,
  onSave,
  onDelete,
  onClose,
}: ScheduleDetailPanelProps) {
  const [title, setTitle] = useState(schedule.title);
  const [startDate, setStartDate] = useState(schedule.startDate);
  const [endDate, setEndDate] = useState(schedule.endDate ?? "");
  const [status, setStatus] = useState<ScheduleStatus>(schedule.status);
  const [memo, setMemo] = useState(schedule.memo);
  const [tagIds, setTagIds] = useState<string[]>(
    schedule.tags.map((t) => t.id)
  );
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(schedule.title);
    setStartDate(schedule.startDate);
    setEndDate(schedule.endDate ?? "");
    setStatus(schedule.status);
    setMemo(schedule.memo);
    setTagIds(schedule.tags.map((t) => t.id));
    setLocalError(null);
  }, [schedule]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setLocalError("일정 제목은 비어 있을 수 없습니다.");
      return;
    }
    if (endDate && endDate < startDate) {
      setLocalError("종료일은 시작일보다 앞설 수 없습니다.");
      return;
    }

    setLocalError(null);
    await onSave(schedule.id, {
      title: trimmedTitle,
      startDate,
      endDate: endDate || null,
      status,
      memo,
      tagIds,
    });
  }

  return (
    <aside
      aria-label="일정 상세 메모"
      className="w-full shrink-0 rounded-lg border border-[#e5e5e5] bg-[#fafafa] p-5 lg:w-96"
    >
      <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-3">
        <div>
          <p className="text-[11px] font-medium tracking-wider text-[#525252] uppercase">
            Schedule Detail
          </p>
          <h3 className="mt-0.5 text-sm font-semibold text-[#111111]">
            상세 메모 및 속성
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="상세 패널 닫기"
          className="rounded-md p-1 text-[#525252] transition-colors hover:bg-white hover:text-[#111111]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {localError && (
        <div
          role="alert"
          className="mt-3 rounded border border-[#111111] bg-white px-3 py-2 text-xs text-[#111111]"
        >
          {localError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="detail-title"
            className="mb-1 block text-xs font-medium text-[#525252]"
          >
            일정 제목
          </label>
          <input
            id="detail-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="상세 패널 제목"
            className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-1.5 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="detail-start-date"
              className="mb-1 block text-xs font-medium text-[#525252]"
            >
              시작일
            </label>
            <input
              id="detail-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="상세 패널 시작일"
              className="w-full rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="detail-end-date"
              className="mb-1 block text-xs font-medium text-[#525252]"
            >
              종료일 (선택)
            </label>
            <input
              id="detail-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="상세 패널 종료일"
              className="w-full rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="detail-status"
            className="mb-1 block text-xs font-medium text-[#525252]"
          >
            진행 상태
          </label>
          <select
            id="detail-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ScheduleStatus)}
            aria-label="상세 패널 상태"
            className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[#525252]">
            태그
          </span>
          {tags.length === 0 ? (
            <p className="text-xs text-[#737373]">
              현재 공간에 등록된 태그가 없습니다.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const selected = tagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() =>
                      setTagIds((prev) => toggleSelection(prev, tag.id))
                    }
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                      selected
                        ? "border-[#111111] bg-[#111111] text-white"
                        : "border-[#e5e5e5] bg-white text-[#525252] hover:border-[#111111]"
                    }`}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="detail-memo"
            className="mb-1 block text-xs font-medium text-[#525252]"
          >
            상세 메모
          </label>
          <textarea
            id="detail-memo"
            rows={8}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            aria-label="상세 패널 메모"
            placeholder="노션 페이지처럼 세부 내용, 링크, 체크사항을 자유롭게 기록하세요."
            className="w-full rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-sm leading-relaxed text-[#111111] placeholder:text-[#737373] focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => onDelete(schedule.id)}
            disabled={isBusy}
            className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] bg-white px-3 py-1.5 text-xs font-medium text-[#525252] transition-colors hover:border-[#111111] hover:text-[#111111] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            삭제
          </button>

          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#111111] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            메모 저장
          </button>
        </div>
      </form>
    </aside>
  );
}
