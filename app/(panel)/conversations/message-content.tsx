import { Download, FileText } from "lucide-react";
import Image from "next/image";

export function MessageContent({ id, text, type }: { id: string; text: string | null; type: string | null }) {
  const cleaned = text?.trim();
  const caption = cleaned && cleaned.toLowerCase() !== "[unsupported]" ? cleaned : null;
  const mediaUrl = `/api/messages/${encodeURIComponent(id)}/media`;
  const downloadUrl = `${mediaUrl}?download=1`;

  if (type === "image" || type === "sticker") {
    return (
      <div className="message-media">
        <Image alt={caption ?? "Imagen recibida por WhatsApp"} height={320} src={mediaUrl} unoptimized width={420} />
        {caption ? <p>{caption}</p> : null}
        <a className="message-download" download href={downloadUrl}>
          <Download aria-hidden="true" size={15} />
          Descargar imagen
        </a>
      </div>
    );
  }

  if (type === "audio") return <div className="message-media"><audio controls preload="none" src={mediaUrl}>Tu navegador no puede reproducir este audio.</audio>{caption ? <p>{caption}</p> : null}</div>;
  if (type === "video") return <div className="message-media"><video controls preload="metadata" src={mediaUrl}>Tu navegador no puede reproducir este video.</video>{caption ? <p>{caption}</p> : null}</div>;
  if (type === "document") {
    return (
      <div className="message-document">
        <FileText aria-hidden="true" size={18} />
        <span>{caption ?? "Documento recibido"}</span>
        <a aria-label="Descargar documento" download href={downloadUrl}>
          <Download aria-hidden="true" size={16} />
        </a>
      </div>
    );
  }
  return <p>{caption ?? labelFor(type)}</p>;
}

function labelFor(type: string | null) {
  const labels: Record<string, string> = {
    location: "Ubicación recibida",
    contacts: "Contacto recibido",
    reaction: "Reacción recibida",
    button: "Respuesta de botón recibida",
    interactive: "Respuesta interactiva recibida",
    system: "Aviso del sistema de WhatsApp",
  };
  return labels[type ?? ""] ?? (type ? `Mensaje de WhatsApp recibido (${type})` : "Mensaje de WhatsApp recibido");
}
