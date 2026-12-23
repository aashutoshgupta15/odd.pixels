import { readFile } from "node:fs/promises";
import path from "node:path";
import { format } from "prettier";
import ts from "typescript";

/** Splits a component file: everything above this line works without React. */
export const REACT_MARKER = "/* React */";

export interface ComponentSource {
  /** The file as it ships. */
  react: string;
  /** The part above the marker, as plain JavaScript. */
  script: string;
}

/**
 * Reads components/ui/<slug>.tsx and derives the plain JavaScript version from it,
 * so the preview, the install command and both copies always come from one file.
 */
export async function getSource(slug: string): Promise<ComponentSource> {
  const react = await readFile(path.join(process.cwd(), "components/ui", `${slug}.tsx`), "utf8");
  const [plain, component] = react.split(REACT_MARKER);
  if (!component) throw new Error(`${slug}.tsx has no "${REACT_MARKER}" line`);

  // TypeScript drops blank lines, so mark them before the types are removed.
  const marked = plain
    .replace(/^"use client";\n/, "")
    .replace(/^import [^;]*from "react";\n/gm, "")
    .replace(/\n\n+/g, "\n//@@\n");
  const { outputText } = ts.transpileModule(marked, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  const script = await format(outputText.replace(/^\s*\/\/@@$/gm, ""), {
    parser: "babel",
    printWidth: 100,
  });

  return { react: react.trim(), script: script.trim() };
}
