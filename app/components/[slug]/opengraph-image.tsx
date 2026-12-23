import { notFound } from "next/navigation";
import { components, getComponent, plainName } from "@/lib/components";
import { linkPreview } from "@/lib/link-preview";

export const alt = "The name of the component in large pixels";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return components.map(({ slug }) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const entry = getComponent((await params).slug);
  if (!entry) notFound();
  return linkPreview(entry.name, plainName(entry));
}
