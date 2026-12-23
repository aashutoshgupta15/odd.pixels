import Link from "next/link";
import { Demo } from "@/components/demos";
import { components, defaultValues } from "@/lib/components";

/** Every released component, live, on the first page. */
export function Shelf() {
  return (
    <section className="shelf" id="components">
      <div className="wrap">
        <div className="head">
          <h2>The first one is ready</h2>
          <p>
            Try the spotlight card here, then copy its code for React or plain HTML. More will
            follow, one at a time.
          </p>
        </div>
        <ul className="grid">
          {components.map((c) => (
            <li key={c.slug}>
              <Demo slug={c.slug} values={defaultValues(c)} />
              <h3>{c.name}</h3>
              <p>{c.teaser}</p>
              <Link className="get" href={`/components/${c.slug}`}>
                Get the {c.name.toLowerCase()}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
