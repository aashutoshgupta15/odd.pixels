import Link from "next/link";
import { components, groups } from "@/lib/components";

/** Every component again, sorted by what someone is making. */
export function Groups() {
  return (
    <section>
      <h2>What are you making?</h2>
      <dl className="uses">
        {Object.entries(groups).map(([group, title]) => (
          <div key={group}>
            <dt>{title}</dt>
            {components
              .filter((entry) => entry.group === group)
              .map(({ slug, name, kind }) => (
                <dd key={slug}>
                  <Link href={`/components/${slug}`}>{name}</Link>,{" "}
                  {/^[aeiou]/i.test(kind) ? "an" : "a"} {kind}
                </dd>
              ))}
          </div>
        ))}
      </dl>
    </section>
  );
}
