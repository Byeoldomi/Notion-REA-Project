"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getTodayDateString } from "@/lib/schedule-ui";
import type { ScheduleItem } from "@/types/schedule";

interface CalendarViewProps {
  schedules: ScheduleItem[];
  selectedScheduleId: string | null;
  onSelectSchedule: (scheduleId: string) => void;
  onSelectDateForCreate: (dateStr: string) => void;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function getMonthDays(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();

  const cells: Array<{ dateKey: string; day: number; isCurrentMonth: boolean }> =
    [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const prevDay = daysInPrevMonth - i;
    const prevDate = new Date(year, monthIndex - 1, prevDay);
    cells.push({
      dateKey: formatDateKey(
        prevDate.getFullYear(),
        prevDate.getMonth(),
        prevDate.getDate()
      ),
      day: prevDay,
      isCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      dateKey: formatDateKey(year, monthIndex, day),
      day,
      isCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    const nextDate = new Date(year, monthIndex + 1, nextDay);
    cells.push({
      dateKey: formatDateKey(
        nextDate.getFullYear(),
        nextDate.getMonth(),
        nextDate.getDate()
      ),
      day: nextDay,
      isCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
}

function occursOnDate(item: ScheduleItem, dateKey: string): boolean {
  const end = item.endDate ?? item.startDate;
  return item.startDate <= dateKey && dateKey <= end;
}

export function CalendarView({
  schedules,
  selectedScheduleId,
  onSelectSchedule,
  onSelectDateForCreate,
}: CalendarViewProps) {
  const todayStr = getTodayDateString();
  const [initialYear, initialMonth] = todayStr.split("-").map(Number);

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonthIndex, setViewMonthIndex] = useState(initialMonth - 1);

  const cells = getMonthDays(viewYear, viewMonthIndex);

  function goToPrevMonth() {
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  }

  function goToNextMonth() {
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  }

  function goToToday() {
    const [y, m] = getTodayDateString().split("-").map(Number);
    setViewYear(y);
    setViewMonthIndex(m - 1);
  }

  return (
    <section aria-label="캘린더 뷰" className="mt-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-[#111111]">
          {viewYear}년 {viewMonthIndex + 1}월
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="이전 달"
            className="rounded-md border border-[#e5e5e5] bg-white p-1.5 text-[#525252] transition-colors hover:border-[#111111] hover:text-[#111111]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goToToday}
            className="rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] transition-colors hover:border-[#111111]"
          >
            오늘
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="다음 달"
            className="rounded-md border border-[#e5e5e5] bg-white p-1.5 text-[#525252] transition-colors hover:border-[#111111] hover:text-[#111111]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#e5e5e5] bg-white">
        <div className="grid grid-cols-7 border-b border-[#e5e5e5] bg-[#fafafa]">
          {WEEKDAYS.map((dayLabel) => (
            <div
              key={dayLabel}
              className="px-2 py-2 text-center text-xs font-semibold text-[#525252]"
            >
              {dayLabel}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((cell, idx) => {
            const daySchedules = schedules.filter((item) =>
              occursOnDate(item, cell.dateKey)
            );
            const isToday = cell.dateKey === todayStr;

            return (
              <div
                key={`${cell.dateKey}-${idx}`}
                className={`min-h-28 border-r border-b border-[#e5e5e5] p-2 last:border-r-0 ${
                  cell.isCurrentMonth ? "bg-white" : "bg-[#fafafa]/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                      isToday
                        ? "bg-[#111111] text-white"
                        : cell.isCurrentMonth
                          ? "text-[#111111]"
                          : "text-[#a3a3a3]"
                    }`}
                  >
                    {cell.day}
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectDateForCreate(cell.dateKey)}
                    aria-label={`${cell.dateKey} 일정 빠르게 추가`}
                    className="rounded p-0.5 text-[#a3a3a3] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1.5 space-y-1">
                  {daySchedules.map((item) => {
                    const isSelected = selectedScheduleId === item.id;
                    const isDone = item.status === "done";
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectSchedule(item.id)}
                        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors ${
                          isSelected
                            ? "border-[#111111] bg-[#111111] text-white"
                            : isDone
                              ? "border-[#e5e5e5] bg-[#fafafa] text-[#737373] line-through hover:border-[#111111]"
                              : "border-[#e5e5e5] bg-[#fafafa] text-[#111111] hover:border-[#111111]"
                        }`}
                      >
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
