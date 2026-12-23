// Checks that every component is complete, and that all its parts agree.
// Run with: npm run registry:check
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { demos, plays } from "@/components/demos";
import { components } from "@/lib/components";
import { REACT_MARKER, getSource } from "@/lib/source";

interface RegistryItem {
  name: string;
  title: string;
  description: string;
  dependencies?: string[];
  files: { path: string; content?: string }[];
}

const problems: string[] = [];
const expect = (ok: unknown, message: string) => {
  if (!ok) problems.push(message);
};
const read = (file: string) => readFileSync(file, "utf8");
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function main() {
  const items: RegistryItem[] = JSON.parse(read("registry.json")).items;
  const slugs = components.map((c) => c.slug).sort();

  // The site, the registry and the folder must list the same components.
  const files = readdirSync("components/ui").map((f) => f.replace(/\.tsx$/, ""));
  expect(same(files.sort(), slugs), `components/ui has [${files}], the site has [${slugs}]`);
  const names = items.map((i) => i.name).sort();
  expect(same(names, slugs), `registry.json has [${names}], the site has [${slugs}]`);

  for (const entry of components) {
    const { slug } = entry;
    const item = items.find((i) => i.name === slug);
    const file = `components/ui/${slug}.tsx`;
    if (!item || !existsSync(file)) continue;
    const code = read(file);

    expect(demos[slug], `${slug}: no demo in components/demos/index.tsx`);
    expect(plays[slug], `${slug}: no play in components/demos/index.tsx`);
    expect(item.title === entry.name, `${slug}: the title differs from registry.json`);
    expect(
      item.description === entry.description,
      `${slug}: the description differs from registry.json`,
    );
    expect(
      code.includes(`// ${entry.name} from Oddpixels\n// Copyright (c) `) &&
        code.includes("MIT License"),
      `${slug}: the copyright header is missing`,
    );
    expect(code.includes("prefers-reduced-motion"), `${slug}: reduced motion isn't handled`);

    // Every package a component imports must be installed along with it.
    const imported = [...code.matchAll(/from "([^"./@][^"/]*|@[^"/]+\/[^"/]+)/g)].map((m) => m[1]);
    for (const name of new Set(imported)) {
      if (name === "react") continue;
      const listed = item.dependencies?.some((d) => d === name || d.startsWith(`${name}@`));
      expect(listed, `${slug}: "${name}" isn't in its registry.json dependencies`);
    }

    if (code.includes(REACT_MARKER)) {
      const { script } = await getSource(slug);
      expect(!/^import /m.test(script), `${slug}: the HTML version still imports something`);
    } else problems.push(`${slug}: the "${REACT_MARKER}" line is missing`);

    // What people install must be the current code.
    const built = `public/r/${slug}.json`;
    const fresh =
      existsSync(built) &&
      (JSON.parse(read(built)) as RegistryItem).files.every((f) => f.content === read(f.path));
    expect(fresh, `${slug}: ${built} is out of date, run npm run registry:build`);
  }

  if (problems.length) {
    console.error(problems.map((p) => `- ${p}`).join("\n"));
    process.exit(1);
  }
  console.log(`${components.length} component(s) complete and in sync.`);
}

main();
