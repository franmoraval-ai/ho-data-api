import Image from "next/image";
import type { ReactNode } from "react";

export type MediaImage = { src: string; alt: string; width: number; height: number };

// Sin imagen muestra un esquema neutro; al recibir un recurso con licencia comercial verificada lo reemplaza.
export function MediaSlot({ tag, image, icon }: { tag: string; image?: MediaImage; icon: ReactNode }) {
  if (image) {
    return (
      <div className="media-slot has-image">
        <Image src={image.src} alt={image.alt} width={image.width} height={image.height} sizes="(max-width: 980px) 100vw, 560px" />
      </div>
    );
  }

  return (
    <div className="media-slot" aria-hidden="true">
      <span className="media-slot-icon">{icon}</span>
      <span className="media-slot-tag">{tag}</span>
    </div>
  );
}
