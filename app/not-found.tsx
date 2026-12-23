import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap lost">
      <h1>This page isn’t here</h1>
      <p>The address may have changed, or the component isn’t out yet.</p>
      <Link className="get" href="/#components">
        See the components
      </Link>
    </main>
  );
}
