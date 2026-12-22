import { beforeEach } from 'vitest';

/**
 * 最小 localStorage / sessionStorage / window polyfill。
 * 这些测试只涉及纯逻辑模块（zustand persist、API 封装），
 * 不需要完整 DOM，因此用 node 环境加 polyfill 比 jsdom 更轻量稳定。
 */
class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const globals = globalThis as unknown as Record<string, unknown>;

if (typeof globals.window === 'undefined') {
  globals.window = globalThis;
}

if (typeof globals.localStorage === 'undefined') {
  globals.localStorage = new MemoryStorage();
}
if (typeof globals.sessionStorage === 'undefined') {
  globals.sessionStorage = new MemoryStorage();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
