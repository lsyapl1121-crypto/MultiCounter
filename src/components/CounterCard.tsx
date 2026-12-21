"use client";

import React from "react";
import {
  GripVertical,
  Minus,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import type { Counter } from "@/types/counter";

interface CounterCardProps {
  counter: Counter;
  index: number;
  totalCount: number;
  isDragging: boolean;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onOpenMenu: (counter: Counter) => void;
  onQuickRename: (counter: Counter) => void;
  onDragHandlePointerDown: (
    e: React.PointerEvent<HTMLButtonElement>,
    index: number
  ) => void;
}

export function CounterCard({
  counter,
  index,
  totalCount,
  isDragging,
  onIncrement,
  onDecrement,
  onOpenMenu,
  onQuickRename,
  onDragHandlePointerDown,
}: CounterCardProps) {
  const isFirstTwo = index === 0 || index === 1;
  const isLastOne = totalCount >= 3 && index === totalCount - 1;
  const isLastTwo = totalCount >= 4 && index === totalCount - 2;
  const isExtended = !isFirstTwo && !isLastOne && !isLastTwo;
  const isNegative = counter.value < 0;
  const isZero = counter.value === 0;

  const badgeText = isFirstTwo
    ? `{${index + 1}}`
    : isLastOne
    ? "{-1}"
    : isLastTwo
    ? "{-2}"
    : `3·#${index + 1}`;

  const badgeTitle = isFirstTwo
    ? `${index + 1}번째 카운터 (템플릿 변수 {${index + 1}})`
    : isLastOne
    ? "마지막 카운터 (템플릿 변수 {-1})"
    : isLastTwo
    ? "뒤에서 2번째 카운터 (템플릿 변수 {-2})"
    : `${index + 1}번째 카운터 ({3}~{-3} 확장 영역에 포함)`;

  return (
    <div
      data-counter-index={index}
      className={`group relative flex items-center gap-2 rounded-2xl bg-white p-2.5 pr-3 transition-shadow duration-150 ${
        isDragging
          ? "z-30 scale-[1.02] shadow-xl ring-2 ring-blue-500/40"
          : "shadow-[0_1px_2px_rgba(15,23,42,0.05),0_0_0_1px_rgba(15,23,42,0.05)]"
      }`}
    >
      {/* Dedicated drag handle (prevents scroll & button conflicts on mobile) */}
      <button
        type="button"
        aria-label={`${counter.name} 순서 이동`}
        onPointerDown={(e) => onDragHandlePointerDown(e, index)}
        style={{ touchAction: "none" }}
        className="flex h-12 w-9 shrink-0 cursor-grab items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-slate-50 hover:text-slate-500 active:cursor-grabbing active:bg-slate-100 active:text-slate-700"
      >
        <GripVertical className="h-5 w-5" />
      </button>

      {/* Main info block */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-0.5">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-tight ${
              isExtended
                ? "bg-indigo-50 text-indigo-600"
                : "bg-slate-100 text-slate-600"
            }`}
            title={badgeTitle}
          >
            {badgeText}
          </span>

          <button
            type="button"
            onClick={() => onQuickRename(counter)}
            className="min-w-0 truncate text-left text-[15px] font-semibold text-slate-800 hover:text-blue-600"
            title="탭하여 이름 변경"
          >
            {counter.name}
          </button>

          <button
            type="button"
            onClick={() => onOpenMenu(counter)}
            aria-label={`${counter.name} 메뉴`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:scale-95"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-baseline gap-2">
          <span
            className={`font-sans text-[30px] font-bold leading-none tracking-tight tabular-nums ${
              isNegative
                ? "text-rose-600"
                : isZero
                ? "text-slate-400"
                : "text-slate-900"
            }`}
          >
            {counter.value}
          </span>
          {isExtended && isZero && (
            <span className="text-[11px] font-medium text-slate-400">
              {"{3} 제외"}
            </span>
          )}
        </div>
      </div>

      {/* Tactile - / + buttons (48x48px touch targets) */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => onDecrement(counter.id)}
          aria-label={`${counter.name} 1 감소`}
          style={{ touchAction: "manipulation" }}
          className="flex h-12 w-12 select-none items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition-transform duration-75 hover:bg-slate-200 active:scale-92 active:bg-slate-300"
        >
          <Minus className="h-5 w-5" strokeWidth={2.5} />
        </button>

        <button
          type="button"
          onClick={() => onIncrement(counter.id)}
          aria-label={`${counter.name} 1 증가`}
          style={{ touchAction: "manipulation" }}
          className="flex h-12 w-12 select-none items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm shadow-slate-900/20 transition-transform duration-75 hover:bg-slate-800 active:scale-92 active:bg-slate-950"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
