import type { MetadataRoute } from "next";
import { components } from "@/lib/components";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/components", ...components.map(({ slug }) => `/components/${slug}`)];
  return pages.map((page) => ({ url: `${site.url}${page}` }));
}
