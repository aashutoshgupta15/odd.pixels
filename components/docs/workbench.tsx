"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { Demo } from "@/components/demos";
import { CodeBlock } from "@/components/docs/code-block";
import { UsedButton } from "@/components/site/used";
import { defaultValues, getComponent } from "@/lib/components";
import { used } from "@/lib/lists";
import { installCommand } from "@/lib/site";
import type { ComponentSource } from "@/lib/source";

const TABS = [
  { id: "react", label: "React" },
  { id: "html", label: "HTML" },
] as const;

/** The live preview, its settings, and code that follows those settings. */
export function Workbench({ slug, source }: { slug: string; source: ComponentSource }) {
  const entry = getComponent(slug)!;
  const defaults = defaultValues(entry);
  const [typed, setTyped] = useState(defaults);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("react");
  const tabs = useRef<HTMLDivElement>(null);

  // An emptied text field falls back to its default, so the preview is never blank.
  const values = Object.fromEntries(
    Object.entries(typed).map(([k, v]) => [k, typeof v === "string" ? v.trim() || defaults[k] : v]),
  );

  const markUsed = () => used.set(slug, true);

  function switchTab(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const next = tab === "react" ? "html" : "react";
    setTab(next);
    tabs.current?.querySelector<HTMLButtonElement>(`#tab-${next}`)?.focus();
  }

  return (
    <>
      <div className="view">
        <Demo slug={slug} values={values} />
      </div>
      <form className="controls" aria-label="Settings" onSubmit={(e) => e.preventDefault()}>
        {entry.controls.map((c) => (
          <label key={c.key}>
            {c.label}
            {c.type === "range" ? (
              <input
                type="range"
                name={c.key}
                min={c.min}
                max={c.max}
                step={c.step}
                value={typed[c.key]}
                onChange={(e) => setTyped({ ...typed, [c.key]: Number(e.target.value) })}
              />
            ) : (
              <input
                type="text"
                name={c.key}
                maxLength={c.maxLength}
                autoComplete="off"
                value={typed[c.key]}
                onChange={(e) => setTyped({ ...typed, [c.key]: e.target.value })}
              />
            )}
          </label>
        ))}
        <button className="reset" type="button" onClick={() => setTyped(defaults)}>
          Reset
        </button>
      </form>

      <div className="copying">
        <h2>Copy the code</h2>
        <UsedButton slug={slug} />
      </div>
      <div className="tabs" role="tablist" aria-label="Code format" ref={tabs}>
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="code-panel"
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={switchTab}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* copying by hand counts too */}
      <div id="code-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} onCopy={markUsed}>
        {tab === "react" ? (
          <>
            <CodeBlock
              label="Install it with the shadcn CLI"
              code={installCommand(slug)}
              onCopied={markUsed}
            />
            <CodeBlock
              label={
                <>
                  Or save this as <code>components/ui/{slug}.tsx</code>
                </>
              }
              code={source.react}
              onCopied={markUsed}
            />
            <CodeBlock
              label="Then use it with your settings"
              code={entry.usage.react(values)}
              onCopied={markUsed}
            />
          </>
        ) : (
          <CodeBlock
            key="html"
            label="Paste this into your page, with your settings included"
            code={entry.usage.html(values, source.script)}
            onCopied={markUsed}
          />
        )}
      </div>
    </>
  );
}
