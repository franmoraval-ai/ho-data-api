import { labArticles } from "./lab.ts";
import { servicePages } from "./services.ts";

// Fecha de la última revisión de contenido; no se usa la fecha de compilación para no simular cambios.
const contentUpdatedAt = "2026-12-14";

export function getSitemapPaths() {
  return [
    { path: "/", lastModified: contentUpdatedAt },
    { path: "/soluciones", lastModified: contentUpdatedAt },
    ...servicePages.map((page) => ({ path: page.path, lastModified: contentUpdatedAt })),
    { path: "/lab", lastModified: contentUpdatedAt },
    ...labArticles.map((article) => ({ path: `/lab/${article.slug}`, lastModified: article.updatedAt })),
    { path: "/privacidad", lastModified: "2026-10-03" },
    { path: "/terminos", lastModified: "2026-10-03" },
  ];
}
