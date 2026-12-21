"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppSettings, Counter, TemplateRecord } from "@/types/counter";
import { DEFAULT_TEMPLATE_CONTENT, DEFAULT_TEMPLATE_ID } from "@/types/counter";
import {
  generateId,
  loadInitialState,
  normalizeCounterOrders,
  replaceAllCounters,
  saveCounter,
  saveTemplate,
  StorageError,
} from "@/lib/storage/indexeddb";
import {
  getNextDefaultCounterName,
  sanitizeCounterName,
  triggerHaptic,
} from "@/lib/counter-helpers";

export interface MultiCounterStore {
  isHydrated: boolean;
  counters: Counter[];
  template: TemplateRecord;
  settings: AppSettings;
  storageError: string | null;
  lastSavedAt: string | null;
  dismissStorageError: () => void;
  addCounter: () => Counter;
  adjustCounterValue: (id: string, delta: number) => void;
  renameCounter: (id: string, rawName: string) => void;
  resetCounter: (id: string) => void;
  resetAllCounters: () => void;
  deleteCounter: (id: string) => void;
  reorderCounters: (fromIndex: number, toIndex: number) => void;
  updateTemplateContent: (content: string) => void;
}

const EMPTY_TEMPLATE: TemplateRecord = {
  id: DEFAULT_TEMPLATE_ID,
  name: "기본 템플릿",
  content: DEFAULT_TEMPLATE_CONTENT,
  createdAt: "",
  updatedAt: "",
  version: 1,
  syncStatus: "local",
};

const EMPTY_SETTINGS: AppSettings = {
  activeTemplateId: DEFAULT_TEMPLATE_ID,
  hapticsEnabled: true,
  updatedAt: "",
};

export function useMultiCounterStore(): MultiCounterStore {
  const [isHydrated, setIsHydrated] = useState(false);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [template, setTemplate] = useState<TemplateRecord>(EMPTY_TEMPLATE);
  const [settings, setSettings] = useState<AppSettings>(EMPTY_SETTINGS);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const countersRef = useRef<Counter[]>(counters);
  const templateRef = useRef<TemplateRecord>(template);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const templateSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    countersRef.current = counters;
  }, [counters]);

  useEffect(() => {
    templateRef.current = template;
  }, [template]);

  const enqueueWrite = useCallback((task: () => Promise<void>) => {
    writeQueueRef.current = writeQueueRef.current
      .then(task)
      .then(() => {
        setLastSavedAt(new Date().toISOString());
      })
      .catch((err) => {
        const message =
          err instanceof StorageError
            ? err.message
            : "변경 사항을 저장하지 못했습니다. 저장 공간을 확인해 주세요.";
        setStorageError(message);
      });
  }, []);

  useEffect(() => {
    let active = true;

    loadInitialState()
      .then((hydrated) => {
        if (!active) return;
        countersRef.current = hydrated.counters;
        templateRef.current = hydrated.template;
        setCounters(hydrated.counters);
        setTemplate(hydrated.template);
        setSettings(hydrated.settings);
        setIsHydrated(true);
      })
      .catch((err) => {
        if (!active) return;
        const message =
          err instanceof StorageError
            ? err.message
            : "로컬 데이터를 불러오는 데 실패했습니다.";
        setStorageError(message);
        setIsHydrated(true);
      });

    return () => {
      active = false;
      if (templateSaveTimerRef.current !== null) {
        window.clearTimeout(templateSaveTimerRef.current);
      }
    };
  }, []);

  const dismissStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const addCounter = useCallback((): Counter => {
    const now = new Date().toISOString();
    const current = countersRef.current;
    const insertIndex = current.length >= 2 ? current.length - 2 : current.length;
    const newCounter: Counter = {
      id: generateId(),
      name: getNextDefaultCounterName(current),
      value: 0,
      order: insertIndex,
      createdAt: now,
      updatedAt: now,
      version: 1,
      syncStatus: "local",
    };

    const next = [...current];
    next.splice(insertIndex, 0, newCounter);
    const normalized = next.map((counter, idx) => ({
      ...counter,
      order: idx,
    }));

    countersRef.current = normalized;
    setCounters(normalized);
    enqueueWrite(() => replaceAllCounters(normalized));
    if (settings.hapticsEnabled) triggerHaptic(10);
    return normalized[insertIndex];
  }, [enqueueWrite, settings.hapticsEnabled]);

  const adjustCounterValue = useCallback(
    (id: string, delta: number) => {
      const now = new Date().toISOString();
      let updatedTarget: Counter | null = null;

      const next = countersRef.current.map((counter) => {
        if (counter.id !== id) return counter;
        updatedTarget = {
          ...counter,
          value: counter.value + delta,
          updatedAt: now,
          version: (counter.version ?? 1) + 1,
          syncStatus: "local",
        };
        return updatedTarget;
      });

      if (!updatedTarget) return;
      countersRef.current = next;
      setCounters(next);

      const snapshot = updatedTarget;
      enqueueWrite(() => saveCounter(snapshot));
      if (settings.hapticsEnabled) triggerHaptic(6);
    },
    [enqueueWrite, settings.hapticsEnabled]
  );

  const renameCounter = useCallback(
    (id: string, rawName: string) => {
      const cleaned = sanitizeCounterName(rawName);
      if (!cleaned) return;
      const now = new Date().toISOString();
      let updatedTarget: Counter | null = null;

      const next = countersRef.current.map((counter) => {
        if (counter.id !== id) return counter;
        updatedTarget = {
          ...counter,
          name: cleaned,
          updatedAt: now,
          version: (counter.version ?? 1) + 1,
          syncStatus: "local",
        };
        return updatedTarget;
      });

      if (!updatedTarget) return;
      countersRef.current = next;
      setCounters(next);

      const snapshot = updatedTarget;
      enqueueWrite(() => saveCounter(snapshot));
    },
    [enqueueWrite]
  );

  const resetCounter = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      let updatedTarget: Counter | null = null;

      const next = countersRef.current.map((counter) => {
        if (counter.id !== id) return counter;
        updatedTarget = {
          ...counter,
          value: 0,
          updatedAt: now,
          version: (counter.version ?? 1) + 1,
          syncStatus: "local",
        };
        return updatedTarget;
      });

      if (!updatedTarget) return;
      countersRef.current = next;
      setCounters(next);

      const snapshot = updatedTarget;
      enqueueWrite(() => saveCounter(snapshot));
      if (settings.hapticsEnabled) triggerHaptic([8, 40, 8]);
    },
    [enqueueWrite, settings.hapticsEnabled]
  );

  const resetAllCounters = useCallback(() => {
    const now = new Date().toISOString();
    const next = countersRef.current.map((counter) => ({
      ...counter,
      value: 0,
      updatedAt: now,
      version: (counter.version ?? 1) + 1,
      syncStatus: "local" as const,
    }));

    countersRef.current = next;
    setCounters(next);
    enqueueWrite(() => replaceAllCounters(next));
    if (settings.hapticsEnabled) triggerHaptic([10, 50, 10]);
  }, [enqueueWrite, settings.hapticsEnabled]);

  const deleteCounter = useCallback(
    (id: string) => {
      const filtered = countersRef.current.filter((c) => c.id !== id);
      const next = normalizeCounterOrders(filtered);
      countersRef.current = next;
      setCounters(next);
      enqueueWrite(() => replaceAllCounters(next));
      if (settings.hapticsEnabled) triggerHaptic(12);
    },
    [enqueueWrite, settings.hapticsEnabled]
  );

  const reorderCounters = useCallback(
    (fromIndex: number, toIndex: number) => {
      const current = [...countersRef.current];
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= current.length ||
        toIndex >= current.length
      ) {
        return;
      }

      const [moved] = current.splice(fromIndex, 1);
      current.splice(toIndex, 0, moved);
      const now = new Date().toISOString();
      const next = current.map((counter, idx) => ({
        ...counter,
        order: idx,
        updatedAt: now,
        version: (counter.version ?? 1) + 1,
        syncStatus: "local" as const,
      }));

      countersRef.current = next;
      setCounters(next);
      enqueueWrite(() => replaceAllCounters(next));
    },
    [enqueueWrite]
  );

  const updateTemplateContent = useCallback(
    (content: string) => {
      const now = new Date().toISOString();
      const nextTemplate: TemplateRecord = {
        ...templateRef.current,
        content,
        updatedAt: now,
        version: (templateRef.current.version ?? 1) + 1,
        syncStatus: "local",
      };
      templateRef.current = nextTemplate;
      setTemplate(nextTemplate);

      if (templateSaveTimerRef.current !== null) {
        window.clearTimeout(templateSaveTimerRef.current);
      }

      templateSaveTimerRef.current = window.setTimeout(() => {
        const snapshot = templateRef.current;
        enqueueWrite(() => saveTemplate(snapshot));
      }, 150);
    },
    [enqueueWrite]
  );

  return {
    isHydrated,
    counters,
    template,
    settings,
    storageError,
    lastSavedAt,
    dismissStorageError,
    addCounter,
    adjustCounterValue,
    renameCounter,
    resetCounter,
    resetAllCounters,
    deleteCounter,
    reorderCounters,
    updateTemplateContent,
  };
}
