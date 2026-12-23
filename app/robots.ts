import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/** Every search engine and AI assistant may read the whole site. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${site.url}/sitemap.xml` };
}
