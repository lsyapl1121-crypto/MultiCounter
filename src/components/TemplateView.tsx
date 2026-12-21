"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Info,
} from "lucide-react";
import type { Counter } from "@/types/counter";
import { renderTemplate, resolveCounterIndex } from "@/lib/template/parser";
import { copyTextToClipboard } from "@/lib/clipboard";

interface TemplateViewProps {
  counters: Counter[];
  templateContent: string;
  onChangeTemplate: (value: string) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: "success" | "error" | "neutral") => void;
}

export function TemplateView({
  counters,
  templateContent,
  onChangeTemplate,
  onBack,
  onNotify,
}: TemplateViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const renderResult = useMemo(
    () => renderTemplate(templateContent, counters),
    [templateContent, counters]
  );

  // Track mobile soft keyboard height so the sticky copy bar & editor stay accessible
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;

    const vv = window.visualViewport;
    const handleViewportChange = () => {
      const offset = Math.max(
        0,
        window.innerHeight - vv.height - vv.offsetTop
      );
      setKeyboardOffset(offset > 80 ? offset : 0);
    };

    vv.addEventListener("resize", handleViewportChange);
    vv.addEventListener("scroll", handleViewportChange);
    return () => {
      vv.removeEventListener("resize", handleViewportChange);
      vv.removeEventListener("scroll", handleViewportChange);
    };
  }, []);

  const insertVariable = (variableNumber: number) => {
    const el = textareaRef.current;
    const token = `{${variableNumber}}`;

    if (!el) {
      const next =
        variableNumber === 3
          ? templateContent.length === 0 || templateContent.endsWith("\n")
            ? `${templateContent}${token}`
            : `${templateContent}\n${token}`
          : `${templateContent}${token}`;
      onChangeTemplate(next);
      return;
    }

    const start = el.selectionStart ?? templateContent.length;
    const end = el.selectionEnd ?? templateContent.length;
    const before = templateContent.slice(0, start);
    const after = templateContent.slice(end);

    let insertion = token;
    if (variableNumber === 3) {
      const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
      const needsTrailingNewline = after.length > 0 && !after.startsWith("\n");
      insertion = `${needsLeadingNewline ? "\n" : ""}{3}${
        needsTrailingNewline ? "\n" : ""
      }`;
    }

    const next = before + insertion + after;
    const cursorPos = before.length + insertion.length;
    onChangeTemplate(next);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursorPos, cursorPos);
      }
    });
  };

  const handleCopy = async () => {
    if (!renderResult.canCopy) {
      onNotify("템플릿 오류를 수정한 뒤 복사할 수 있습니다.", "error");
      return;
    }

    const ok = await copyTextToClipboard(renderResult.output);
    if (ok) {
      setCopiedJustNow(true);
      onNotify("최종 결과가 복사되었습니다.", "success");
      window.setTimeout(() => setCopiedJustNow(false), 1800);
    } else {
      onNotify("복사에 실패했습니다. 브라우저 권한을 확인해 주세요.", "error");
    }
  };

  const isKeyboardOpen = keyboardOffset > 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F2F7]">
      {/* Sticky header */}
      <header className="sticky top-0 z-20 border-b border-slate-900/[0.06] bg-[#F2F2F7]/85 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full pl-1 pr-3 text-[15px] font-semibold text-slate-800 transition-colors hover:bg-slate-200/60 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>카운터</span>
          </button>

          <h1 className="text-[17px] font-bold tracking-tight text-slate-900">
            텍스트 출력
          </h1>

          <div className="flex min-w-[82px] justify-end">
            {renderResult.canCopy ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                준비됨
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[12px] font-semibold text-rose-600">
                <AlertCircle className="h-3.5 w-3.5" />
                오류 {renderResult.errors.length}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable main content */}
      <main
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-4"
        style={{
          paddingBottom: isKeyboardOpen
            ? `${keyboardOffset + 24}px`
            : "calc(6.5rem + env(safe-area-inset-bottom))",
        }}
      >
        {/* Editor card */}
        <section className="rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_0_0_1px_rgba(15,23,42,0.05)]">
          <div className="mb-3 flex items-center justify-between">
            <label
              htmlFor="template-editor"
              className="text-[14px] font-bold text-slate-900"
            >
              템플릿 편집
            </label>
            <span className="text-[12px] font-medium text-slate-400">
              자동 저장됨
            </span>
          </div>

          {/* Quick insert chips */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {[1, 2].map((num) => {
              const targetIdx = resolveCounterIndex(num, counters.length);
              const target = targetIdx !== null ? counters[targetIdx] : null;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => insertVariable(num)}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-[13px] font-semibold transition-transform active:scale-95 ${
                    !target
                      ? "bg-slate-100 text-slate-400"
                      : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                  }`}
                >
                  <span className="font-mono text-[12px]">{`{${num}}`}</span>
                  {target ? (
                    <span className="max-w-[68px] truncate text-[12px] font-normal text-slate-500">
                      {target.name}
                    </span>
                  ) : (
                    <span className="text-[11px] font-normal text-rose-500">
                      없음
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => insertVariable(3)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-indigo-50 px-2.5 py-1 text-[13px] font-semibold text-indigo-700 transition-transform hover:bg-indigo-100 active:scale-95"
            >
              <span className="font-mono text-[12px]">{"{3}"}</span>
              <span className="text-[12px] font-normal text-indigo-600">
                {"{3}~{-3} 확장"}
              </span>
            </button>

            {[-2, -1].map((num) => {
              const targetIdx = resolveCounterIndex(num, counters.length);
              const target = targetIdx !== null ? counters[targetIdx] : null;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => insertVariable(num)}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-[13px] font-semibold transition-transform active:scale-95 ${
                    !target
                      ? "bg-slate-100 text-slate-400"
                      : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                  }`}
                >
                  <span className="font-mono text-[12px]">{`{${num}}`}</span>
                  {target ? (
                    <span className="max-w-[68px] truncate text-[12px] font-normal text-slate-500">
                      {target.name}
                    </span>
                  ) : (
                    <span className="text-[11px] font-normal text-rose-500">
                      없음
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            id="template-editor"
            value={templateContent}
            onChange={(e) => onChangeTemplate(e.target.value)}
            rows={5}
            spellCheck={false}
            placeholder={"예:\n일반 {1}명 / VIP {2}명 / 단체 {-2}명 / 예약 {-1}명\n{3}"}
            className="min-h-[132px] w-full resize-y rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />

          <div className="mt-2.5 flex items-start gap-1.5 text-[12px] leading-relaxed text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
                {"{1}, {2}, {-2}, {-1}"}
              </code>
              는 해당 순서의 숫자만 출력하며,{" "}
              <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[11px] text-indigo-700">
                {"{3}"}
              </code>
              는 단독 줄에 한 번만 작성해 3번째~뒤에서 3번째 항목 중 0이 아닌
              값을 <code className="font-mono text-[11px]">(이름 숫자, ...)</code>
              로 출력합니다.
            </span>
          </div>
        </section>

        {/* Live Preview card */}
        <section
          className={`rounded-3xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ${
            renderResult.canCopy
              ? "bg-white ring-slate-900/[0.06]"
              : "bg-rose-50/60 ring-rose-200"
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-slate-900">
              실시간 미리보기
            </h2>
            <span className="text-[12px] font-medium text-slate-500">
              {renderResult.output.length}자
            </span>
          </div>

          {renderResult.errors.length > 0 && (
            <div
              role="alert"
              className="mb-3 space-y-1.5 rounded-2xl bg-rose-100/80 p-3 text-[13px] text-rose-800"
            >
              {renderResult.errors.map((err, idx) => (
                <div key={`${err.code}-${err.line}-${idx}`} className="flex gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{err.message}</span>
                </div>
              ))}
            </div>
          )}

          <div
            data-testid="template-preview"
            className={`min-h-[96px] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-3 text-[16px] leading-relaxed ${
              renderResult.canCopy
                ? "bg-slate-50 text-slate-900"
                : "bg-white/80 text-slate-700"
            }`}
          >
            {renderResult.output.length > 0 ? (
              renderResult.output
            ) : (
              <span className="text-slate-400">
                템플릿을 입력하면 결과가 이곳에 표시됩니다.
              </span>
            )}
          </div>
        </section>

        {/* Current counter order reference pill list */}
        <section className="rounded-3xl bg-white/75 p-4 ring-1 ring-slate-900/[0.05]">
          <h3 className="mb-2.5 text-[13px] font-semibold text-slate-600">
            현재 카운터 순서 ({counters.length}개)
          </h3>
          {counters.length === 0 ? (
            <p className="text-[13px] text-slate-400">
              등록된 카운터가 없습니다.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {counters.map((counter, idx) => {
                const isFirstTwo = idx === 0 || idx === 1;
                const isLastOne = counters.length >= 3 && idx === counters.length - 1;
                const isLastTwo = counters.length >= 4 && idx === counters.length - 2;
                const isExtended = !isFirstTwo && !isLastOne && !isLastTwo;
                const posLabel = isFirstTwo
                  ? `${idx + 1}`
                  : isLastOne
                  ? "-1"
                  : isLastTwo
                  ? "-2"
                  : `${idx + 1}`;
                return (
                  <span
                    key={counter.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[13px] ${
                      isExtended
                        ? counter.value === 0
                          ? "bg-slate-100 text-slate-400"
                          : "bg-indigo-50 text-indigo-800"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold opacity-70">
                      {posLabel}
                    </span>
                    <span className="font-medium">{counter.name}</span>
                    <span className="font-bold tabular-nums">
                      {counter.value}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Bottom Copy Bar (hidden cleanly behind soft keyboard on tiny screens if typing) */}
      <footer
        className={`fixed inset-x-0 z-20 border-t border-slate-900/[0.06] bg-white/90 px-4 pt-3 backdrop-blur-xl transition-all ${
          isKeyboardOpen
            ? "pb-3"
            : "pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        }`}
        style={{
          bottom: isKeyboardOpen ? `${keyboardOffset}px` : "0px",
        }}
      >
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!renderResult.canCopy}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold transition-all active:scale-[0.98] ${
              !renderResult.canCopy
                ? "cursor-not-allowed bg-slate-200 text-slate-400"
                : copiedJustNow
                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20"
                : "bg-slate-900 text-white shadow-lg shadow-slate-900/15 hover:bg-slate-800"
            }`}
          >
            {!renderResult.canCopy ? (
              <>
                <AlertCircle className="h-5 w-5" />
                <span>오류 수정 후 복사 가능</span>
              </>
            ) : copiedJustNow ? (
              <>
                <Check className="h-5 w-5" />
                <span>복사 완료</span>
              </>
            ) : (
              <>
                <Copy className="h-5 w-5" />
                <span>전체 복사</span>
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
