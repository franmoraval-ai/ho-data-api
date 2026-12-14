import { MessageCircleMore } from "lucide-react";
import type { ReactNode } from "react";

import { TrackedLink } from "./tracked-link";
import { buildWhatsAppUrl, type WhatsAppTopic } from "@/lib/site/whatsapp";

type CtaProps = {
  location: string;
  className?: string;
  children: ReactNode;
};

export function WhatsAppLink({ topic, location, className = "site-button primary", children }: CtaProps & { topic: WhatsAppTopic }) {
  return (
    <TrackedLink external className={className} href={buildWhatsAppUrl(topic)} event="whatsapp_click" params={{ topic, location }}>
      <MessageCircleMore aria-hidden="true" size={17} />
      {children}
    </TrackedLink>
  );
}

export function DiagnosticLink({ location, className = "site-button secondary", children }: CtaProps) {
  return (
    <TrackedLink external className={className} href={buildWhatsAppUrl("diagnostico")} event="diagnostic_request" params={{ topic: "diagnostico", location }}>
      {children}
    </TrackedLink>
  );
}
