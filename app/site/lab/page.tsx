import Link from "next/link";

import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { PageEvent } from "@/components/site/page-event";
import { SiteShell } from "@/components/site/site-shell";
import { WhatsAppLink } from "@/components/site/whatsapp-cta";
import { formatArticleDate } from "@/lib/site/format";
import { getCategoryLabel, labArticles, labCategories, readingMinutes } from "@/lib/site/lab";
import { buildPageMetadata } from "@/lib/site/seo";

export const metadata = buildPageMetadata({
  title: "HO Data LAB: artículos sobre tecnología, seguridad y datos",
  description: "Artículos educativos de HO Data sobre inteligencia artificial, automatización, CCTV, seguridad electrónica, redes y ciberseguridad.",
  path: "/lab",
  keywords: ["inteligencia artificial para empresas", "mantenimiento CCTV Costa Rica", "redes PoE"],
});

type LabProps = { searchParams: Promise<{ categoria?: string }> };

export default async function LabPage({ searchParams }: LabProps) {
  const { categoria } = await searchParams;
  const selected = labCategories.find((category) => category.slug === categoria);
  const articles = [...labArticles]
    .filter((article) => !selected || article.category === selected.slug)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return (
    <SiteShell>
      <PageEvent name="service_view" params={{ service: "lab", page: "/lab" }} />
      <section className="page-hero single">
        <div className="page-hero-copy">
          <Breadcrumbs crumbs={[{ name: "Inicio", path: "/" }, { name: "LAB", path: "/lab" }]} />
          <p className="site-kicker">HO Data LAB</p>
          <h1>Conocimiento técnico explicado con claridad.</h1>
          <p className="page-lead">Artículos educativos sobre inteligencia artificial, automatización, seguridad electrónica y redes, escritos para quienes toman decisiones en empresas.</p>
        </div>
      </section>

      <section className="content-section lab-list-section">
        <nav className="lab-filters" aria-label="Categorías de LAB">
          <Link href="/lab" aria-current={selected ? undefined : "page"}>Todas</Link>
          {labCategories.map((category) => (
            <Link key={category.slug} href={`/lab?categoria=${category.slug}`} aria-current={selected?.slug === category.slug ? "page" : undefined}>{category.label}</Link>
          ))}
        </nav>

        {articles.length === 0 ? (
          <p className="lab-empty">Aún no hay artículos en esta categoría. Estamos preparando nuevos contenidos.</p>
        ) : (
          <ul className="lab-grid">
            {articles.map((article) => (
              <li key={article.slug}>
                <article className="lab-card">
                  <p className="lab-card-meta">{getCategoryLabel(article.category)} · {readingMinutes(article)} min de lectura</p>
                  <h2><Link href={`/lab/${article.slug}`}>{article.title}</Link></h2>
                  <p>{article.summary}</p>
                  <p className="lab-card-date">Publicado el <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt)}</time></p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cta-band">
        <h2>¿Tiene un caso concreto en su empresa?</h2>
        <p>Cuéntenos su situación y le indicaremos cómo podemos ayudar.</p>
        <div className="site-actions"><WhatsAppLink topic="lab" location="lab-index" className="site-button primary">Consultar por WhatsApp</WhatsAppLink></div>
      </section>
    </SiteShell>
  );
}
