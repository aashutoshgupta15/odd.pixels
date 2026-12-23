import { site } from "@/lib/site";

/** Invites people to get in touch, at the end of the first page. */
export function Connect() {
  if (!site.linkedin) return null;
  return (
    <section className="connect" id="connect">
      <div className="wrap head">
        <h2>What’s missing?</h2>
        <div>
          <p>
            If you’re a designer or developer with feedback, an idea or a component you’d like to
            see here, connect with me on LinkedIn.
          </p>
          <a className="get" href={site.linkedin}>
            Connect on LinkedIn
          </a>
        </div>
      </div>
    </section>
  );
}
