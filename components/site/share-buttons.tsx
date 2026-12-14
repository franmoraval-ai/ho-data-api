"use client";

import { Link2 } from "lucide-react";
import { useState } from "react";

import { trackEvent } from "@/lib/site/analytics";

type ShareButtonsProps = { url: string; title: string; slug: string };

export function ShareButtons({ url, title, slug }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const channels = [
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
    { id: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` },
  ];

  async function copyLink() {
    trackEvent("article_share", { article: slug, channel: "copy" });
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="share-buttons">
      <p id="share-label">Compartir este artículo</p>
      <div role="group" aria-labelledby="share-label">
        {channels.map((channel) => (
          <a
            key={channel.id}
            href={channel.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("article_share", { article: slug, channel: channel.id })}
          >
            {channel.label}
          </a>
        ))}
        <button type="button" onClick={copyLink}><Link2 aria-hidden="true" size={14} />Copiar enlace</button>
      </div>
      <span role="status" className="share-status">{copied ? "Enlace copiado" : ""}</span>
    </div>
  );
}
