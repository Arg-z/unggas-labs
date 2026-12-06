/**
 * Minimal in-memory IndexedDB double for the Product 004 storage tests.
 *
 * It implements exactly what `db.ts` uses: open with a forward upgrade, object
 * stores with key paths and (unique) indexes, one transaction at a time over a
 * named store set, the CRUD calls `db.ts` issues, and rollback on abort. It is
 * deliberately not a general IndexedDB: no cursors, no key ranges, no version
 * change events, no durability. A test that needs those needs a browser.
 *
 * Two behaviours matter for the acceptance criteria:
 *   - a unique index refuses a duplicate key exactly like IndexedDB does
 *     (ConstraintError), which is how A7's duplicate handling is proven at the
 *     storage layer and not only in the planner;
 *   - an aborted transaction restores the pre-transaction rows, which is how
 *     the import write path proves all-or-nothing behaviour.
 */

type Row = Record<string, unknown>;

interface FakeIndex {
  readonly name: string;
  readonly keyPath: string | readonly string[];
  readonly unique: boolean;
}

interface FakeStore {
  name: string;
  keyPath: string;
  readonly indexes: Map<string, FakeIndex>;
  readonly data: Map<unknown, Row>;
}

function keyOf(row: Row, keyPath: string | readonly string[]): unknown {
  if (typeof keyPath === "string") return row[keyPath];
  return keyPath.map((part) => row[part]);
}

function sameKey(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => sameKey(value, right[index]));
  }
  return left === right;
}

function keyText(key: unknown): string {
  return JSON.stringify(key ?? null);
}

interface FakeRequest {
  result: unknown;
  error: Error | null;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}

class FakeTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  error: Error | null = null;
  readonly objectStoreNames: { contains(name: string): boolean };
  private pending = 0;
  private finished = false;
  private aborted = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly snapshot: Map<string, Map<unknown, Row>>;

  constructor(
    private readonly database: FakeDatabase,
    readonly storeNames: readonly string[],
    private readonly mode: "readonly" | "readwrite",
  ) {
    this.objectStoreNames = { contains: (name) => storeNames.includes(name) };
    this.snapshot = new Map();
    if (mode === "readwrite") {
      for (const name of storeNames) {
        const store = database.stores.get(name);
        if (store) this.snapshot.set(name, new Map(store.data));
      }
    }
    this.scheduleCompletion();
  }

  objectStore(name: string): FakeObjectStore {
    const store = this.database.stores.get(name);
    if (!store) throw new Error(`No object store named ${name}.`);
    if (!this.storeNames.includes(name)) throw new Error(`Store ${name} is not part of this transaction.`);
    return new FakeObjectStore(this, store);
  }

  abort(): void {
    if (this.finished) return;
    this.aborted = true;
    this.rollback();
    this.finish("abort");
  }

  fail(error: Error): void {
    if (this.finished) return;
    this.error = error;
    this.rollback();
    this.finish("abort");
  }

  /** Registers one pending request so the transaction does not complete early. */
  track<T>(work: () => T): FakeRequest {
    if (this.finished) throw new Error("The transaction has finished.");
    const request: FakeRequest = { result: undefined, error: null, onsuccess: null, onerror: null };
    this.pending += 1;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    queueMicrotask(() => {
      if (this.finished) {
        // A real IndexedDB refuses a request once its transaction has finished.
        this.pending -= 1;
        request.error = new Error("The transaction has finished.");
        request.onerror?.();
        return;
      }
      try {
        request.result = work();
      } catch (error) {
        request.error = error instanceof Error ? error : new Error("Request failed.");
      }
      this.pending -= 1;
      if (request.error) {
        request.onerror?.();
        this.fail(request.error);
        return;
      }
      request.onsuccess?.();
      this.scheduleCompletion();
    });
    return request;
  }

  private scheduleCompletion(): void {
    if (this.finished || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.finished) return;
      if (this.pending > 0) {
        this.scheduleCompletion();
        return;
      }
      if (this.aborted) return;
      this.finish("complete");
    }, 0);
  }

  private rollback(): void {
    for (const [name, rows] of this.snapshot) {
      const store = this.database.stores.get(name);
      if (!store) continue;
      store.data.clear();
      for (const [key, row] of rows) store.data.set(key, row);
    }
  }

  private finish(kind: "complete" | "abort"): void {
    if (this.finished) return;
    this.finished = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    queueMicrotask(() => {
      if (kind === "complete") this.oncomplete?.();
      else this.onabort?.();
    });
  }

  get writable(): boolean {
    return this.mode === "readwrite";
  }
}

class FakeObjectStore {
  constructor(
    private readonly transaction: FakeTransaction,
    private readonly store: FakeStore,
  ) {}

  get indexNames(): { contains(name: string): boolean } {
    return { contains: (name) => this.store.indexes.has(name) };
  }

  createIndex(name: string, keyPath: string | readonly string[], options?: { unique?: boolean }): void {
    this.store.indexes.set(name, { name, keyPath, unique: options?.unique ?? false });
  }

  index(name: string): {
    get(key: unknown): FakeRequest;
    getAll(key?: unknown): FakeRequest;
    getAllKeys(key?: unknown): FakeRequest;
  } {
    const index = this.store.indexes.get(name);
    if (!index) throw new Error(`No index named ${name} on ${this.store.name}.`);
    const matches = (key: unknown): Row[] =>
      [...this.store.data.values()].filter((row) => sameKey(keyOf(row, index.keyPath), key));
    return {
      get: (key) => this.transaction.track(() => matches(key)[0]),
      getAll: (key) =>
        this.transaction.track(() => (key === undefined ? [...this.store.data.values()] : matches(key))),
      getAllKeys: (key) =>
        this.transaction.track(() =>
          [...this.store.data.entries()]
            .filter(([, row]) => (key === undefined ? true : sameKey(keyOf(row, index.keyPath), key)))
            .map(([primary]) => primary),
        ),
    };
  }

  put(row: Row): FakeRequest {
    return this.transaction.track(() => {
      if (!this.transaction.writable) throw new Error("Read-only transaction.");
      const primary = keyOf(row, this.store.keyPath);
      if (primary === undefined || primary === null) throw new Error("Row has no key.");
      for (const index of this.store.indexes.values()) {
        if (!index.unique) continue;
        const candidate = keyOf(row, index.keyPath);
        for (const [existingKey, existing] of this.store.data) {
          if (sameKey(existingKey, primary)) continue;
          if (sameKey(keyOf(existing, index.keyPath), candidate)) {
            throw new Error(
              `ConstraintError: unique index ${index.name} already holds ${keyText(candidate)}.`,
            );
          }
        }
      }
      this.store.data.set(primary, row);
      return primary;
    });
  }

  get(key: unknown): FakeRequest {
    return this.transaction.track(() => this.store.data.get(key));
  }

  getAll(): FakeRequest {
    return this.transaction.track(() => [...this.store.data.values()]);
  }

  getAllKeys(): FakeRequest {
    return this.transaction.track(() => [...this.store.data.keys()]);
  }

  count(): FakeRequest {
    return this.transaction.track(() => this.store.data.size);
  }

  delete(key: unknown): FakeRequest {
    return this.transaction.track(() => {
      if (!this.transaction.writable) throw new Error("Read-only transaction.");
      this.store.data.delete(key);
      return undefined;
    });
  }

  clear(): FakeRequest {
    return this.transaction.track(() => {
      if (!this.transaction.writable) throw new Error("Read-only transaction.");
      this.store.data.clear();
      return undefined;
    });
  }
}

class FakeDatabase {
  readonly stores = new Map<string, FakeStore>();
  version = 0;
  onversionchange: (() => void) | null = null;
  onclose: (() => void) | null = null;

  /** Array-like with `contains`, exactly as `db.ts` reads it (Array.from plus contains). */
  get objectStoreNames(): string[] & { contains(name: string): boolean } {
    return Object.assign([...this.stores.keys()], { contains: (name: string) => this.stores.has(name) });
  }

  createObjectStore(name: string, options: { keyPath: string }): FakeObjectStore {
    const store: FakeStore = { name, keyPath: options.keyPath, indexes: new Map(), data: new Map() };
    this.stores.set(name, store);
    const transaction = new FakeTransaction(this, [name], "readwrite");
    return new FakeObjectStore(transaction, store);
  }

  transaction(names: string | readonly string[], mode: "readonly" | "readwrite"): FakeTransaction {
    const list = typeof names === "string" ? [names] : [...names];
    for (const name of list) {
      if (!this.stores.has(name)) throw new Error(`No object store named ${name}.`);
    }
    return new FakeTransaction(this, list, mode);
  }

  close(): void {
    /* nothing to release */
  }
}

export interface FakeIndexedDbHandle {
  readonly factory: IDBFactory;
  readonly database: () => FakeDatabase | null;
  readonly openedNames: readonly string[];
  /** Rows currently stored in one store of the last opened database. */
  readonly rows: (storeName: string) => readonly Record<string, unknown>[];
  readonly storeNames: () => readonly string[];
  readonly reset: () => void;
}

/** Installs a fresh fake on `globalThis.indexedDB`; `reset` restores the previous value. */
export function installFakeIndexedDb(): FakeIndexedDbHandle {
  const databases = new Map<string, FakeDatabase>();
  const openedNames: string[] = [];
  let last: FakeDatabase | null = null;

  const factory = {
    open: (name: string, version?: number) => {
      openedNames.push(name);
      const request: {
        result: FakeDatabase | null;
        error: Error | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
        onupgradeneeded: ((event: { oldVersion: number }) => void) | null;
        onblocked: (() => void) | null;
        transaction: FakeTransaction | null;
      } = {
        result: null,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        onblocked: null,
        transaction: null,
      };
      queueMicrotask(() => {
        const existing = databases.get(name);
        const target = version ?? 1;
        if (existing && existing.version > target) {
          request.error = new Error(`VersionError: stored ${existing.version} > requested ${target}.`);
          request.onerror?.();
          return;
        }
        const oldVersion = existing?.version ?? 0;
        const database = existing ?? new FakeDatabase();
        databases.set(name, database);
        last = database;
        if (target > oldVersion) {
          database.version = target;
          request.result = database;
          request.transaction = new FakeTransaction(database, [...database.stores.keys()], "readwrite");
          request.onupgradeneeded?.({ oldVersion });
        }
        request.result = database;
        request.onsuccess?.();
      });
      return request;
    },
  };

  const scope = globalThis as { indexedDB?: unknown };
  const previous = scope.indexedDB;
  scope.indexedDB = factory;

  return {
    factory: factory as unknown as IDBFactory,
    database: () => last,
    openedNames,
    rows: (storeName) => [...(last?.stores.get(storeName)?.data.values() ?? [])],
    storeNames: () => [...(last?.stores.keys() ?? [])],
    reset: () => {
      scope.indexedDB = previous;
    },
  };
}
