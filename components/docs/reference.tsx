import type { ComponentEntry, Prop } from "@/lib/components";

function Default({ prop }: { prop: Prop }) {
  if (prop.required) return "Required";
  if (prop.default === undefined) return "Optional";
  return (
    <>
      Starts as <code>{prop.default}</code>
    </>
  );
}

/** The props and the usage notes, side by side. */
export function Reference({ entry }: { entry: ComponentEntry }) {
  return (
    <div className="about">
      <div>
        <h2>Settings</h2>
        <dl>
          {entry.props.map((prop) => (
            <div key={prop.name}>
              <dt>
                <code>{prop.name}</code>
                <span>
                  <Default prop={prop} />
                </span>
              </dt>
              <dd>{prop.description}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h2>Good to know</h2>
        <ul className="notes">
          {entry.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
