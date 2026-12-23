// Helpers for writing the code samples on a component page.
// JSX, HTML and JavaScript each need their own escaping for the words people type.

export type Values = Record<string, string | number>;

export const jsxText = (v: string) => (/[<>{}&]/.test(v) ? `{${JSON.stringify(v)}}` : v);

export const jsxAttribute = (v: string) =>
  /["\\\n&]/.test(v) ? `{${JSON.stringify(v)}}` : `"${v}"`;

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const htmlText = (v: string) => v.replace(/[&<>"]/g, (c) => ENTITIES[c]);
