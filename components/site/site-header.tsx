"use client";

import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { TrackedLink } from "./tracked-link";
import { mainNavLinks, solutionNavLinks } from "@/lib/site/pillars";
import { platformPath } from "@/lib/site/config";

type OpenMenu = "solutions" | "mobile" | null;

export function SiteHeader() {
  const [open, setOpen] = useState<OpenMenu>(null);
  const headerRef = useRef<HTMLElement>(null);
  const solutionsButton = useRef<HTMLButtonElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const solutionsId = useId();
  const mobileId = useId();

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      (open === "solutions" ? solutionsButton : mobileButton).current?.focus();
      setOpen(null);
    }

    function onPointerDown(event: PointerEvent) {
      if (!headerRef.current?.contains(event.target as Node)) setOpen(null);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(null);
  const [home, ...restLinks] = mainNavLinks;

  return (
    <header className="site-header" ref={headerRef}>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <nav className="site-nav" aria-label="Navegación principal">
        <Link href="/" aria-label="HO Data, inicio" onClick={close}><BrandLogo /></Link>

        <div className="site-nav-links">
          <Link href={home.href}>{home.label}</Link>
          <div
            className="nav-dropdown"
            onBlur={(event) => {
              if (open === "solutions" && !event.currentTarget.contains(event.relatedTarget)) close();
            }}
          >
            <button
              ref={solutionsButton}
              type="button"
              aria-expanded={open === "solutions"}
              aria-controls={solutionsId}
              onClick={() => setOpen(open === "solutions" ? null : "solutions")}
            >
              Soluciones<ChevronDown aria-hidden="true" size={14} />
            </button>
            {open === "solutions" && (
              <div className="nav-panel" id={solutionsId}>
                <ul>
                  {solutionNavLinks.map((link) => (
                    <li key={link.href}><Link href={link.href} onClick={close}>{link.label}</Link></li>
                  ))}
                </ul>
                <Link className="nav-panel-all" href="/soluciones" onClick={close}>Ver todas las soluciones<ArrowRight aria-hidden="true" size={14} /></Link>
              </div>
            )}
          </div>
          {restLinks.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
        </div>

        <div className="site-nav-end">
          <TrackedLink plain className="site-nav-access" href={platformPath} event="platform_login_click" params={{ location: "header" }}>
            Ingresar<ArrowRight aria-hidden="true" size={15} />
          </TrackedLink>
          <button
            ref={mobileButton}
            type="button"
            className="nav-toggle"
            aria-expanded={open === "mobile"}
            aria-controls={mobileId}
            aria-label={open === "mobile" ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen(open === "mobile" ? null : "mobile")}
          >
            {open === "mobile" ? <X aria-hidden="true" size={20} /> : <Menu aria-hidden="true" size={20} />}
          </button>
        </div>
      </nav>

      {open === "mobile" && (
        <div className="nav-mobile" id={mobileId}>
          <Link href={home.href} onClick={close}>{home.label}</Link>
          <p>Soluciones</p>
          <ul>
            {solutionNavLinks.map((link) => (
              <li key={link.href}><Link href={link.href} onClick={close}>{link.label}</Link></li>
            ))}
          </ul>
          {restLinks.map((link) => <Link key={link.href} href={link.href} onClick={close}>{link.label}</Link>)}
          <TrackedLink plain className="site-button primary" href={platformPath} event="platform_login_click" params={{ location: "mobile-menu" }}>
            Ingresar a la plataforma
          </TrackedLink>
        </div>
      )}
    </header>
  );
}
