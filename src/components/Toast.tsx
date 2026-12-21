"use client";

import React from "react";
import { Check, AlertCircle } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "success" | "error" | "neutral";
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const toneStyles =
    toast.tone === "error"
      ? "bg-red-600 text-white"
      : toast.tone === "success"
      ? "bg-slate-900 text-white"
      : "bg-slate-800 text-white";

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
    >
      <div
        key={toast.id}
        className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-medium shadow-lg shadow-slate-900/15 ${toneStyles}`}
      >
        {toast.tone === "error" ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <Check className="h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
