import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site/config";
import { getSitemapPaths } from "@/lib/site/sitemap";

export default function sitemap(): MetadataRoute.Sitemap {
  return getSitemapPaths().map(({ path, lastModified }) => ({ url: absoluteUrl(path), lastModified }));
}
