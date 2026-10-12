// Types for gen-tokens.mjs, imported by the token parity test.
export const SOURCE: string;
export const OUT_CSS: string;
export const OUT_TS: string;
export const OUT_VALUES: string;
export const FONTS_DIR: string;
export const FONT_FILES: [pkg: string, from: string, to: string][];
export function fontSource(pkg: string, from: string): string;
export function blocks(css: string): { selector: string; props: string[] }[];
export function values(css: string): { scales: Record<string, string | number>; themes: Record<string, Record<'dark' | 'light', Record<string, string | number>>> };
export function generate(css: string): { themesCss: string; tokensTs: string; valuesTs: string; names: string[] };
