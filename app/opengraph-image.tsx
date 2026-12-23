import { linkPreview } from "@/lib/link-preview";
import { site } from "@/lib/site";

export const alt = site.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return linkPreview("Odd pixels", "Free animated UI components for React and HTML");
}
