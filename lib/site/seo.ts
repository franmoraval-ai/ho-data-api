import type { Metadata } from "next";

import { absoluteUrl, contactEmails, organization, siteName, siteSlogan, whatsappNumber } from "./config.ts";
import type { LabArticle } from "./lab.ts";
import type { ServicePage } from "./services.ts";

type PageMetadataInput = {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
};

export function buildPageMetadata({ title, description, path, keywords, type = "website", publishedTime, modifiedTime }: PageMetadataInput): Metadata {
  const fullTitle = `${title} | ${siteName}`;
  return {
    title: { absolute: fullTitle },
    description,
    keywords,
    alternates: { canonical: path },
    openGraph: {
      type,
      locale: "es_CR",
      url: absoluteUrl(path),
      siteName,
      title: fullTitle,
      description,
      ...(type === "article" ? { publishedTime, modifiedTime } : {}),
    },
    twitter: { card: "summary", title: fullTitle, description },
  };
}

// Evita cerrar la etiqueta script desde contenido serializado.
export function serializeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
}

export type Crumb = { name: string; path: string };

export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteName,
    legalName: organization.legalName,
    url: absoluteUrl("/"),
    slogan: siteSlogan,
    email: contactEmails.info,
    telephone: `+${whatsappNumber}`,
    address: {
      "@type": "PostalAddress",
      addressLocality: organization.locality,
      addressRegion: organization.region,
      addressCountry: organization.country,
    },
    areaServed: { "@type": "Country", name: "Costa Rica" },
  };
}

export function serviceJsonLd(page: ServicePage) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: page.h1,
    serviceType: page.navLabel,
    description: page.seo.description,
    url: absoluteUrl(page.path),
    provider: { "@type": "Organization", name: siteName, url: absoluteUrl("/") },
    areaServed: { "@type": "Country", name: "Costa Rica" },
  };
}

export function faqJsonLd(faqs: ServicePage["faqs"]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function articleJsonLd(article: LabArticle) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.seo.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: { "@type": "Organization", name: article.author },
    publisher: { "@type": "Organization", name: siteName, url: absoluteUrl("/") },
    mainEntityOfPage: absoluteUrl(`/lab/${article.slug}`),
    inLanguage: "es-CR",
    ...(article.cover ? { image: absoluteUrl(article.cover.src) } : {}),
  };
}
