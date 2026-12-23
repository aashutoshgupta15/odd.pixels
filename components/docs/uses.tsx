import type { ComponentEntry } from "@/lib/components";

/** What the component is for, and the kinds of apps and pages it suits. */
export function Uses({ entry }: { entry: ComponentEntry }) {
  return (
    <section>
      <h2>Where it fits</h2>
      <p className="lead">{entry.about}</p>
      <dl className="uses">
        {entry.fits.map(({ where, how }) => (
          <div key={where}>
            <dt>{where}</dt>
            <dd>{how}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
