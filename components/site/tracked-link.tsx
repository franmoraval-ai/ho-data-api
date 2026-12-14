"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trackEvent, type AnalyticsEventName } from "@/lib/site/analytics";

type TrackedLinkProps = {
  href: string;
  className?: string;
  event?: AnalyticsEventName;
  params?: Record<string, string>;
  // Enlaces externos y a la plataforma usan navegación completa.
  plain?: boolean;
  external?: boolean;
  children: ReactNode;
};

export function TrackedLink({ href, className, event, params, plain = false, external = false, children }: TrackedLinkProps) {
  const onClick = event ? () => trackEvent(event, params) : undefined;

  if (external) {
    return (
      <a className={className} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        {children}
      </a>
    );
  }

  if (plain) {
    return (
      <a className={className} href={href} onClick={onClick}>
        {children}
      </a>
    );
  }

  return (
    <Link className={className} href={href} onClick={onClick}>
      {children}
    </Link>
  );
}
