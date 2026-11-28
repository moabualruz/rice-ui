// Vite's `?inline` suffix imports a stylesheet as a string; the library build (tsc, without vite/client types) needs the declaration too.
declare module '*.css?inline' {
  const css: string;
  export default css;
}
