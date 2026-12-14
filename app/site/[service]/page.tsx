import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ServicePageView } from "@/components/site/service-page-view";
import { buildPageMetadata } from "@/lib/site/seo";
import { servicePages } from "@/lib/site/services";

export const dynamicParams = false;

type ServiceRouteProps = { params: Promise<{ service: string }> };

// La ruta pública se expone sin el prefijo /site mediante proxy.ts.
export function generateStaticParams() {
  return servicePages.map((page) => ({ service: page.slug }));
}

function findPage(slug: string) {
  return servicePages.find((page) => page.slug === slug);
}

export async function generateMetadata({ params }: ServiceRouteProps): Promise<Metadata> {
  const page = findPage((await params).service);
  if (!page) return {};
  return buildPageMetadata({ title: page.seo.title, description: page.seo.description, path: page.path, keywords: page.keywords });
}

export default async function ServiceRoute({ params }: ServiceRouteProps) {
  const page = findPage((await params).service);
  if (!page) notFound();
  return <ServicePageView page={page} />;
}
