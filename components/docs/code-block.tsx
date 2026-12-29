"use client";

import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";

const TOKENS = /(\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|`[^`]*`)/g;

/** A light touch of colour, for comments and strings only. */
function highlight(code: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const match of code.matchAll(TOKENS)) {
    parts.push(<Fragment key={at}>{code.slice(at, match.index)}</Fragment>);
    parts.push(
      <span key={`${match.index}t`} className={match[1] ? "comment" : "string"}>
        {match[0]}
      </span>,
    );
    at = match.index + match[0].length;
  }
  parts.push(code.slice(at));
  return parts;
}

export function CodeBlock({
  label,
  code,
  onCopied,
}: {
  label: ReactNode;
  code: string;
  onCopied?: () => void;
}) {
  const pre = useRef<HTMLPreElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [status, setStatus] = useState("Copy");
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus("Copied");
      onCopied?.();
    } catch {
      // No clipboard access: select the code so the keyboard shortcut works.
      getSelection()?.selectAllChildren(pre.current!);
      setStatus("Press Ctrl+C or ⌘C");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), 2200);
  }

  return (
    <div className="code">
      <div>
        <p>{label}</p>
        <button className="copy" type="button" onClick={copy}>
          {status}
        </button>
      </div>
      <pre ref={pre} tabIndex={0}>
        {highlight(code)}
      </pre>
    </div>
  );
}
