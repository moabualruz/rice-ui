// Types for gen-tokens.mjs, imported by the token parity test.
export const SOURCE: string;
export const OUT_CSS: string;
export const OUT_TS: string;
export function blocks(css: string): { selector: string; props: string[] }[];
export function generate(css: string): { themesCss: string; tokensTs: string; names: string[] };
export const FONTS_DIR: string;
export const FONT_FILES: [pkg: string, from: string, to: string][];
