import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { PageEvent } from "@/components/site/page-event";
import { ShareButtons } from "@/components/site/share-buttons";
import { SiteShell } from "@/components/site/site-shell";
import { WhatsAppLink } from "@/components/site/whatsapp-cta";
import { absoluteUrl } from "@/lib/site/config";
import { formatArticleDate } from "@/lib/site/format";
import { getCategoryLabel, getLabArticle, labArticles, readingMinutes, type ArticleBlock } from "@/lib/site/lab";
import { articleJsonLd, buildPageMetadata } from "@/lib/site/seo";

export const dynamicParams = false;

type ArticleProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return labArticles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: ArticleProps): Promise<Metadata> {
  const article = getLabArticle((await params).slug);
  if (!article) return {};
  return buildPageMetadata({
    title: article.seo.title,
    description: article.seo.description,
    path: `/lab/${article.slug}`,
    type: "article",
    publishedTime: article.publishedAt,
    modifiedTime: article.updatedAt,
  });
}

function renderBlock(block: ArticleBlock, index: number) {
  switch (block.type) {
    case "h2":
      return <h2 key={index}>{block.text}</h2>;
    case "p":
      return <p key={index}>{block.text}</p>;
    case "ul":
      return <ul key={index}>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
    case "ol":
      return <ol key={index}>{block.items.map((item) => <li key={item}>{item}</li>)}</ol>;
    case "note":
      return <aside key={index} className="article-note">{block.text}</aside>;
  }
}

export default async function LabArticlePage({ params }: ArticleProps) {
  const article = getLabArticle((await params).slug);
  if (!article) notFound();

  const path = `/lab/${article.slug}`;
  const related = article.related.flatMap((slug) => getLabArticle(slug) ?? []);

  return (
    <SiteShell>
      <PageEvent name="article_view" params={{ article: article.slug, page: path }} />
      <JsonLd data={articleJsonLd(article)} />
      <article className="article-page">
        <header className="article-header">
          <Breadcrumbs crumbs={[{ name: "Inicio", path: "/" }, { name: "LAB", path: "/lab" }, { name: article.title, path }]} />
          <p className="site-kicker">{getCategoryLabel(article.category)}</p>
          <h1>{article.title}</h1>
          <p className="page-lead">{article.summary}</p>
          <p className="article-meta">
            Por {article.author} · Publicado el <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt)}</time>
            {article.updatedAt !== article.publishedAt && <> · Actualizado el <time dateTime={article.updatedAt}>{formatArticleDate(article.updatedAt)}</time></>}
            {" "}· {readingMinutes(article)} min de lectura
          </p>
        </header>

        {article.cover && (
          <figure className="article-cover">
            <Image src={article.cover.src} alt={article.cover.alt} width={article.cover.width} height={article.cover.height} priority sizes="(max-width: 900px) 100vw, 820px" />
          </figure>
        )}

        <div className="article-body">{article.body.map(renderBlock)}</div>

        <section className="article-sources" aria-labelledby="fuentes">
          <h2 id="fuentes">Fuentes y referencias</h2>
          <ul>
            {article.sources.map((source) => (
              <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>
            ))}
          </ul>
        </section>

        <ShareButtons url={absoluteUrl(path)} title={article.title} slug={article.slug} />

        <section className="article-cta">
          <h2>¿Quiere aplicar esto en su empresa?</h2>
          <p>Conversemos sobre su caso y le orientamos sobre los siguientes pasos.</p>
          <WhatsAppLink topic={article.topic} location="article-cta" className="site-button primary">Consultar por WhatsApp</WhatsAppLink>
        </section>

        {related.length > 0 && (
          <section className="article-related" aria-labelledby="relacionados">
            <h2 id="relacionados">Artículos relacionados</h2>
            <ul>{related.map((item) => <li key={item.slug}><Link href={`/lab/${item.slug}`}>{item.title}</Link></li>)}</ul>
          </section>
        )}
      </article>
    </SiteShell>
  );
}
