// Structural types for packages/web/scripts/catalog-checks.mjs. The helpers take the consumer's own
// Playwright page and request, so this file imports neither @playwright/test nor axe-core; the shapes below
// are only the members the helpers use.

export type CatalogEntry = {
  id: string;
  type: string;
  title: string;
  name: string;
  tags?: string[];
};

export type CatalogResponse = {
  ok(): boolean;
  status(): number;
  json(): Promise<unknown>;
};

export type CatalogRequest = {
  get(url: string): Promise<CatalogResponse>;
};

export type CatalogLocator = {
  waitFor(options?: { state?: 'attached' | 'detached' | 'visible' | 'hidden'; timeout?: number }): Promise<unknown>;
};

export type CatalogPage = {
  emulateMedia(options: { colorScheme?: 'dark' | 'light' | null }): Promise<unknown>;
  goto(url: string): Promise<unknown>;
  waitForSelector(selector: string): Promise<unknown>;
  waitForLoadState(state?: string): Promise<unknown>;
  locator(selector: string): CatalogLocator;
  evaluate(pageFunction: (args: [string, string]) => unknown, args: [string, string]): Promise<unknown>;
};

export declare function stories(request: CatalogRequest, options?: { negative?: boolean }): Promise<CatalogEntry[]>;
export declare function openStory(page: CatalogPage, id: string, theme?: string, mode?: string): Promise<void>;
export declare function switchMode(page: CatalogPage, theme: string, mode: string): Promise<void>;
export declare function withAxeRetry<T>(label: string, fn: () => Promise<T>, options?: { onResult?: (result: T) => void }): Promise<T>;
export declare const THEMES: readonly string[];
export declare const MODES: readonly string[];
export declare const WIDTHS: readonly number[];
export declare const PAGE_LEVEL_RULES: readonly string[];
export declare const RETRY_LOG: string;
export declare function switchedOffButtons(directory: string, options?: { tags?: readonly string[]; waiting?: RegExp }): string[];
