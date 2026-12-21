"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import type { Counter } from "@/types/counter";
import { useMultiCounterStore } from "@/hooks/useMultiCounterStore";
import { renderTemplate } from "@/lib/template/parser";
import { CounterCard } from "./CounterCard";
import { TemplateView } from "./TemplateView";
import { ModalSheet } from "./ModalSheet";
import { Toast, type ToastMessage } from "./Toast";

type ViewMode = "counters" | "template";

type ActiveDialog =
  | { type: "menu"; counter: Counter }
  | { type: "rename"; counter: Counter }
  | { type: "reset-one"; counter: Counter }
  | { type: "delete"; counter: Counter }
  | { type: "reset-all" }
  | null;

export function MultiCounterApp() {
  const store = useMultiCounterStore();
  const [view, setView] = useState<ViewMode>("counters");
  const [dialog, setDialog] = useState<ActiveDialog>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  // Drag & drop state
  const listRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    id: string;
    currentIndex: number;
    pointerId: number;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastCounterRef = useRef(0);

  const notify = useCallback(
    (text: string, tone: "success" | "error" | "neutral" = "success") => {
      toastCounterRef.current += 1;
      setToast({ id: toastCounterRef.current, text, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2200);
    },
    []
  );

  useEffect(() => {
    const syncOnlineStatus = () => {
      setIsOffline(typeof navigator !== "undefined" && !navigator.onLine);
    };
    syncOnlineStatus();
    window.addEventListener("online", syncOnlineStatus);
    window.addEventListener("offline", syncOnlineStatus);
    return () => {
      window.removeEventListener("online", syncOnlineStatus);
      window.removeEventListener("offline", syncOnlineStatus);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const totalCount = useMemo(
    () => store.counters.reduce((acc, c) => acc + c.value, 0),
    [store.counters]
  );

  const hasNonZeroCounter = useMemo(
    () => store.counters.some((c) => c.value !== 0),
    [store.counters]
  );

  const templateStatus = useMemo(
    () => renderTemplate(store.template.content, store.counters),
    [store.template.content, store.counters]
  );

  const openRenameDialog = useCallback((counter: Counter) => {
    setRenameDraft(counter.name);
    setDialog({ type: "rename", counter });
  }, []);

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialog?.type !== "rename") return;
    const trimmed = renameDraft.replace(/\r?\n/g, " ").trim();
    if (!trimmed) {
      notify("카운터 이름을 입력해 주세요.", "error");
      return;
    }
    store.renameCounter(dialog.counter.id, trimmed);
    setDialog(null);
    notify("이름이 변경되었습니다.");
  };

  // Pointer-event based vertical reordering (works seamlessly on iOS/Android touch & desktop mouse)
  const handleDragHandlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
      if (store.counters.length < 2) return;
      const targetCounter = store.counters[index];
      if (!targetCounter) return;

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      dragStateRef.current = {
        id: targetCounter.id,
        currentIndex: index,
        pointerId: e.pointerId,
      };
      setDraggingId(targetCounter.id);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const drag = dragStateRef.current;
        if (!drag || moveEvent.pointerId !== drag.pointerId) return;
        const container = listRef.current;
        if (!container) return;

        const cards = Array.from(
          container.querySelectorAll<HTMLElement>("[data-counter-index]")
        );
        if (cards.length === 0) return;

        const pointerY = moveEvent.clientY;
        let nextIndex = drag.currentIndex;

        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i].getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          if (i < drag.currentIndex && pointerY < midY) {
            nextIndex = i;
            break;
          }
          if (i > drag.currentIndex && pointerY > midY) {
            nextIndex = i;
          }
        }

        if (nextIndex !== drag.currentIndex) {
          store.reorderCounters(drag.currentIndex, nextIndex);
          drag.currentIndex = nextIndex;
        }
      };

      const finishDrag = (endEvent: PointerEvent) => {
        if (
          dragStateRef.current &&
          endEvent.pointerId !== dragStateRef.current.pointerId
        ) {
          return;
        }
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", finishDrag);
        window.removeEventListener("pointercancel", finishDrag);
        dragStateRef.current = null;
        setDraggingId(null);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", finishDrag);
      window.addEventListener("pointercancel", finishDrag);
    },
    [store]
  );

  // Loading skeleton matching the native surface hierarchy
  if (!store.isHydrated) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F2F2F7] px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mx-auto w-full max-w-2xl space-y-3">
          <div className="mb-6 flex items-center justify-between">
            <div className="h-8 w-40 animate-pulse rounded-xl bg-slate-200/80" />
            <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200/80" />
          </div>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[88px] w-full animate-pulse rounded-2xl bg-white/80"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      {view === "template" ? (
        <TemplateView
          counters={store.counters}
          templateContent={store.template.content}
          onChangeTemplate={store.updateTemplateContent}
          onBack={() => setView("counters")}
          onNotify={notify}
        />
      ) : (
        <div className="flex min-h-dvh flex-col bg-[#F2F2F7]">
          {/* Sticky top app bar */}
          <header className="sticky top-0 z-20 border-b border-slate-900/[0.06] bg-[#F2F2F7]/85 px-4 pb-3 pt-[calc(0.85rem+env(safe-area-inset-top))] backdrop-blur-xl">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-[13px] font-extrabold text-white shadow-sm">
                    MC
                  </div>
                  <h1 className="truncate text-[22px] font-bold tracking-tight text-slate-900">
                    Multi Counter
                  </h1>
                </div>
                <p className="mt-1 flex items-center gap-2 text-[13px] font-medium text-slate-500">
                  <span>{store.counters.length}개 카운터</span>
                  <span className="h-1 w-1 rounded-full bg-slate-300" />
                  <span className="tabular-nums">합계 {totalCount}</span>
                  {isOffline && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <WifiOff className="h-3 w-3" />
                      오프라인
                    </span>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!hasNonZeroCounter) return;
                  setDialog({ type: "reset-all" });
                }}
                disabled={!hasNonZeroCounter}
                aria-label="전체 초기화"
                className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-all active:scale-95 ${
                  hasNonZeroCounter
                    ? "bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/[0.06] hover:bg-slate-50"
                    : "cursor-not-allowed bg-slate-200/60 text-slate-400"
                }`}
              >
                <RotateCcw className="h-4 w-4" />
                <span>초기화</span>
              </button>
            </div>
          </header>

          {/* Main scrollable list */}
          <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 px-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-4">
            {store.storageError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-2xl bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700 ring-1 ring-rose-200"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{store.storageError}</span>
                </div>
                <button
                  type="button"
                  onClick={store.dismissStorageError}
                  aria-label="오류 닫기"
                  className="rounded-full p-0.5 text-rose-500 hover:bg-rose-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {store.counters.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-3xl bg-white px-6 py-16 text-center shadow-[0_1px_2px_rgba(15,23,42,0.05),0_0_0_1px_rgba(15,23,42,0.05)]">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Plus className="h-7 w-7" />
                </div>
                <h2 className="text-[17px] font-bold text-slate-900">
                  카운터를 추가해 보세요
                </h2>
                <p className="mt-1.5 max-w-[260px] text-[14px] leading-relaxed text-slate-500">
                  여러 항목의 숫자를 동시에 세고 템플릿으로 결과를 바로 복사할
                  수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    store.addCounter();
                    notify("새 카운터가 추가되었습니다.");
                  }}
                  className="mt-5 flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-slate-900 px-5 text-[15px] font-semibold text-white shadow-sm active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                  <span>카운터 추가</span>
                </button>
              </div>
            ) : (
              <div ref={listRef} className="flex flex-col gap-2.5">
                {store.counters.map((counter, idx) => (
                  <CounterCard
                    key={counter.id}
                    counter={counter}
                    index={idx}
                    totalCount={store.counters.length}
                    isDragging={draggingId === counter.id}
                    onIncrement={(id) => store.adjustCounterValue(id, 1)}
                    onDecrement={(id) => store.adjustCounterValue(id, -1)}
                    onOpenMenu={(c) => setDialog({ type: "menu", counter: c })}
                    onQuickRename={openRenameDialog}
                    onDragHandlePointerDown={handleDragHandlePointerDown}
                  />
                ))}
              </div>
            )}

            {/* Subtle footer hint for drag & variable mapping */}
            {store.counters.length > 0 && (
              <p className="px-1 pt-1 text-center text-[12px] text-slate-400">
                왼쪽 핸들을 드래그해 순서를 바꾸면 템플릿 번호가 자동
                반영됩니다
              </p>
            )}
          </main>

          {/* Bottom floating action dock */}
          <nav
            aria-label="주요 작업"
            className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-900/[0.06] bg-white/90 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl"
          >
            <div className="mx-auto grid max-w-2xl grid-cols-[1fr_1.3fr] gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const created = store.addCounter();
                  notify(`${created.name} 추가됨`);
                }}
                className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-slate-100 text-[15px] font-bold text-slate-800 transition-transform hover:bg-slate-200 active:scale-[0.98]"
              >
                <Plus className="h-5 w-5" strokeWidth={2.5} />
                <span>카운터 추가</span>
              </button>

              <button
                type="button"
                onClick={() => setView("template")}
                className="relative flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-slate-900 text-[15px] font-bold text-white shadow-lg shadow-slate-900/15 transition-transform hover:bg-slate-800 active:scale-[0.98]"
              >
                <FileText className="h-5 w-5" />
                <span>텍스트 출력</span>
                {!templateStatus.canCopy && (
                  <span
                    aria-label="템플릿 오류 있음"
                    className="h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-slate-900"
                  />
                )}
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Counter menu sheet */}
      <ModalSheet
        open={dialog?.type === "menu"}
        title={dialog?.type === "menu" ? dialog.counter.name : ""}
        description={
          dialog?.type === "menu"
            ? `현재 값: ${dialog.counter.value}`
            : undefined
        }
        onClose={() => setDialog(null)}
      >
        {dialog?.type === "menu" && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => openRenameDialog(dialog.counter)}
              className="flex min-h-[50px] w-full items-center gap-3 rounded-2xl bg-slate-50 px-4 text-left text-[15px] font-semibold text-slate-800 hover:bg-slate-100 active:scale-[0.99]"
            >
              <Pencil className="h-4.5 w-4.5 text-slate-500" />
              <span>이름 변경</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDialog({ type: "reset-one", counter: dialog.counter })
              }
              className="flex min-h-[50px] w-full items-center gap-3 rounded-2xl bg-slate-50 px-4 text-left text-[15px] font-semibold text-slate-800 hover:bg-slate-100 active:scale-[0.99]"
            >
              <RotateCcw className="h-4.5 w-4.5 text-slate-500" />
              <span>개별 초기화 (0으로)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDialog({ type: "delete", counter: dialog.counter })
              }
              className="flex min-h-[50px] w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 text-left text-[15px] font-semibold text-rose-600 hover:bg-rose-100 active:scale-[0.99]"
            >
              <Trash2 className="h-4.5 w-4.5" />
              <span>카운터 삭제</span>
            </button>
          </div>
        )}
      </ModalSheet>

      {/* Rename dialog */}
      <ModalSheet
        open={dialog?.type === "rename"}
        title="카운터 이름 변경"
        onClose={() => setDialog(null)}
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <input
            type="text"
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            maxLength={30}
            placeholder="예: 일반, VIP, 단체"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-[16px] font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="min-h-[48px] rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              취소
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-2xl bg-slate-900 text-[15px] font-semibold text-white hover:bg-slate-800"
            >
              저장
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Individual reset confirmation */}
      <ModalSheet
        open={dialog?.type === "reset-one"}
        title="개별 초기화"
        description={
          dialog?.type === "reset-one"
            ? `'${dialog.counter.name}' 카운터의 숫자를 0으로 초기화할까요?`
            : undefined
        }
        onClose={() => setDialog(null)}
      >
        {dialog?.type === "reset-one" && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="min-h-[48px] rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                store.resetCounter(dialog.counter.id);
                setDialog(null);
                notify(`${dialog.counter.name} 초기화됨`);
              }}
              className="min-h-[48px] rounded-2xl bg-slate-900 text-[15px] font-semibold text-white hover:bg-slate-800"
            >
              초기화
            </button>
          </div>
        )}
      </ModalSheet>

      {/* Delete confirmation */}
      <ModalSheet
        open={dialog?.type === "delete"}
        title="카운터 삭제"
        description={
          dialog?.type === "delete"
            ? `'${dialog.counter.name}' 카운터를 삭제할까요? 삭제하면 뒤쪽 카운터 번호가 한 칸씩 당겨집니다.`
            : undefined
        }
        onClose={() => setDialog(null)}
      >
        {dialog?.type === "delete" && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="min-h-[48px] rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                store.deleteCounter(dialog.counter.id);
                setDialog(null);
                notify("카운터가 삭제되었습니다.");
              }}
              className="min-h-[48px] rounded-2xl bg-rose-600 text-[15px] font-semibold text-white hover:bg-rose-700"
            >
              삭제
            </button>
          </div>
        )}
      </ModalSheet>

      {/* Reset all confirmation */}
      <ModalSheet
        open={dialog?.type === "reset-all"}
        title="전체 초기화"
        description="모든 카운터의 이름과 순서는 유지하고, 숫자만 0으로 초기화합니다."
        onClose={() => setDialog(null)}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setDialog(null)}
            className="min-h-[48px] rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 hover:bg-slate-200"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              store.resetAllCounters();
              setDialog(null);
              notify("모든 카운터가 0으로 초기화되었습니다.");
            }}
            className="min-h-[48px] rounded-2xl bg-rose-600 text-[15px] font-semibold text-white hover:bg-rose-700"
          >
            전체 초기화
          </button>
        </div>
      </ModalSheet>

      <Toast toast={toast} />
    </>
  );
}
