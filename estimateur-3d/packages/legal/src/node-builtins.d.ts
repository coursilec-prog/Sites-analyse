/**
 * Minimal typings of the two Node built-ins used by `templates.ts`.
 * The monorepo has no `@types/node` ; the rest of this package stays free of Node APIs.
 */
declare module 'node:fs' {
  export function readFileSync(path: URL | string, encoding: 'utf8'): string;
  export function readdirSync(path: URL | string): string[];
}
