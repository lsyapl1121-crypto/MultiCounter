import type { AppSettings, Counter, TemplateRecord } from "@/types/counter";
import {
  DEFAULT_COUNTER_SEED_NAMES,
  DEFAULT_TEMPLATE_CONTENT,
  DEFAULT_TEMPLATE_ID,
  LEGACY_DEFAULT_TEMPLATE_CONTENT,
} from "@/types/counter";

const DB_NAME = "multi-counter-db";
const DB_VERSION = 1;

const STORE_COUNTERS = "counters";
const STORE_TEMPLATES = "templates";
const STORE_SETTINGS = "settings";
const SETTINGS_KEY = "app-settings";

export class StorageError extends Error {
  public readonly causeError?: unknown;

  constructor(message: string, causeError?: unknown) {
    super(message);
    this.name = "StorageError";
    this.causeError = causeError;
  }
}

export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function sortCounters(counters: Counter[]): Counter[] {
  return [...counters].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function normalizeCounterOrders(counters: Counter[]): Counter[] {
  return sortCounters(counters).map((counter, index) => ({
    ...counter,
    order: index,
  }));
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.reject(
      new StorageError("이 환경에서는 로컬 저장소(IndexedDB)를 사용할 수 없습니다.")
    );
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORE_COUNTERS)) {
        const counterStore = db.createObjectStore(STORE_COUNTERS, {
          keyPath: "id",
        });
        counterStore.createIndex("order", "order", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(
        new StorageError(
          "로컬 데이터베이스를 여는 데 실패했습니다.",
          request.error
        )
      );
    };

    request.onblocked = () => {
      reject(
        new StorageError(
          "다른 탭이 데이터베이스를 사용 중입니다. 탭을 닫고 다시 시도해 주세요."
        )
      );
    };
  });

  return dbPromise;
}

function runTransaction<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => Promise<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeNames, mode);
        } catch (err) {
          reject(new StorageError("저장소 트랜잭션을 시작할 수 없습니다.", err));
          return;
        }

        let settled = false;
        let resultValue: T;

        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve(resultValue);
          }
        };

        tx.onerror = () => {
          if (!settled) {
            settled = true;
            reject(
              new StorageError(
                "데이터를 로컬 저장소에 기록하지 못했습니다.",
                tx.error
              )
            );
          }
        };

        tx.onabort = () => {
          if (!settled) {
            settled = true;
            reject(
              new StorageError("데이터 저장 작업이 중단되었습니다.", tx.error)
            );
          }
        };

        executor(tx)
          .then((val) => {
            resultValue = val;
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              try {
                tx.abort();
              } catch {
                // ignore abort errors if tx already finished
              }
              reject(
                err instanceof StorageError
                  ? err
                  : new StorageError("저장소 작업 중 오류가 발생했습니다.", err)
              );
            }
          });
      })
  );
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface HydratedState {
  counters: Counter[];
  template: TemplateRecord;
  settings: AppSettings;
}

/**
 * Loads all data from IndexedDB. On very first run (no counters and no settings),
 * seeds starter counters and a default template so the app is immediately usable.
 */
export async function loadInitialState(): Promise<HydratedState> {
  return runTransaction(
    [STORE_COUNTERS, STORE_TEMPLATES, STORE_SETTINGS],
    "readwrite",
    async (tx) => {
      const counterStore = tx.objectStore(STORE_COUNTERS);
      const templateStore = tx.objectStore(STORE_TEMPLATES);
      const settingsStore = tx.objectStore(STORE_SETTINGS);

      const [rawCounters, rawTemplate, rawSettingsEntry] = await Promise.all([
        requestToPromise(counterStore.getAll() as IDBRequest<Counter[]>),
        requestToPromise(
          templateStore.get(DEFAULT_TEMPLATE_ID) as IDBRequest<
            TemplateRecord | undefined
          >
        ),
        requestToPromise(
          settingsStore.get(SETTINGS_KEY) as IDBRequest<
            { key: string; value: AppSettings } | undefined
          >
        ),
      ]);

      const now = new Date().toISOString();
      let settings = rawSettingsEntry?.value;
      let counters = sortCounters(rawCounters ?? []);
      let template = rawTemplate;

      const isFirstRun = !settings && counters.length === 0 && !template;

      if (isFirstRun) {
        counters = DEFAULT_COUNTER_SEED_NAMES.map((name, index) => ({
          id: generateId(),
          name,
          value: 0,
          order: index,
          createdAt: now,
          updatedAt: now,
          version: 1,
          syncStatus: "local",
        }));

        for (const counter of counters) {
          counterStore.put(counter);
        }

        template = {
          id: DEFAULT_TEMPLATE_ID,
          name: "기본 템플릿",
          content: DEFAULT_TEMPLATE_CONTENT,
          createdAt: now,
          updatedAt: now,
          version: 1,
          syncStatus: "local",
        };
        templateStore.put(template);

        settings = {
          activeTemplateId: DEFAULT_TEMPLATE_ID,
          hapticsEnabled: true,
          updatedAt: now,
        };
        settingsStore.put({ key: SETTINGS_KEY, value: settings });
      } else {
        if (!template) {
          template = {
            id: DEFAULT_TEMPLATE_ID,
            name: "기본 템플릿",
            content: DEFAULT_TEMPLATE_CONTENT,
            createdAt: now,
            updatedAt: now,
            version: 1,
            syncStatus: "local",
          };
          templateStore.put(template);
        } else if (template.content === LEGACY_DEFAULT_TEMPLATE_CONTENT) {
          // Migrate untouched v1 default template to the new {1},{2},{3},{-2},{-1} scheme
          template = {
            ...template,
            content: DEFAULT_TEMPLATE_CONTENT,
            updatedAt: now,
            version: (template.version ?? 1) + 1,
          };
          templateStore.put(template);
        }

        if (!settings) {
          settings = {
            activeTemplateId: template.id,
            hapticsEnabled: true,
            updatedAt: now,
          };
          settingsStore.put({ key: SETTINGS_KEY, value: settings });
        }
      }

      return { counters, template, settings };
    }
  );
}

export async function saveCounter(counter: Counter): Promise<void> {
  await runTransaction(STORE_COUNTERS, "readwrite", async (tx) => {
    tx.objectStore(STORE_COUNTERS).put(counter);
  });
}

export async function replaceAllCounters(counters: Counter[]): Promise<void> {
  await runTransaction(STORE_COUNTERS, "readwrite", async (tx) => {
    const store = tx.objectStore(STORE_COUNTERS);
    store.clear();
    for (const counter of counters) {
      store.put(counter);
    }
  });
}

export async function deleteCounterById(id: string): Promise<void> {
  await runTransaction(STORE_COUNTERS, "readwrite", async (tx) => {
    tx.objectStore(STORE_COUNTERS).delete(id);
  });
}

export async function saveTemplate(template: TemplateRecord): Promise<void> {
  await runTransaction(STORE_TEMPLATES, "readwrite", async (tx) => {
    tx.objectStore(STORE_TEMPLATES).put(template);
  });
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await runTransaction(STORE_SETTINGS, "readwrite", async (tx) => {
    tx.objectStore(STORE_SETTINGS).put({ key: SETTINGS_KEY, value: settings });
  });
}
