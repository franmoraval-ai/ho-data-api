"use client";

import { Archive, ContactRound, RotateCcw, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { setContactArchived } from "./actions";
import { DeleteContactButton } from "./delete-contact-button";

export type ContactDirectoryItem = {
  id: string;
  name: string | null;
  phone_number: string | null;
  updated_at: string;
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function ContactDirectory({
  archived,
  canDelete,
  contacts,
}: {
  archived: boolean;
  canDelete: boolean;
  contacts: ContactDirectoryItem[];
}) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("recent");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const visibleContacts = contacts
    .filter((contact) => {
      if (!deferredQuery) return true;
      return normalizeSearch(`${contact.name ?? ""} ${contact.phone_number ?? ""}`).includes(deferredQuery);
    })
    .toSorted((first, second) => order === "name"
      ? (first.name ?? first.phone_number ?? "").localeCompare(second.name ?? second.phone_number ?? "", "es")
      : new Date(second.updated_at).getTime() - new Date(first.updated_at).getTime());

  return (
    <>
      <div className="contact-toolbar">
        <label className="pipeline-search">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">Buscar contactos</span>
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nombre o teléfono" type="search" value={query} />
          {query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}
        </label>
        <label className="notification-status-filter">
          <span>Orden</span>
          <select onChange={(event) => setOrder(event.target.value)} value={order}>
            <option value="recent">Actividad reciente</option>
            <option value="name">Nombre A-Z</option>
          </select>
        </label>
        <span aria-live="polite" className="record-count">{visibleContacts.length} visibles</span>
      </div>

      <section className="data-panel">
        {visibleContacts.length ? (
          <div className="contact-grid">
            {visibleContacts.map((contact) => (
              <article className="contact-row" key={contact.id}>
                <span className="contact-avatar" aria-hidden="true">{(contact.name ?? contact.phone_number ?? "C").charAt(0).toUpperCase()}</span>
                <div>
                  <strong>{contact.name ?? "Sin nombre"}</strong>
                  <span>{contact.phone_number ?? "Sin teléfono"}</span>
                  <time dateTime={contact.updated_at}>Actualizado {new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(contact.updated_at))}</time>
                </div>
                <div className="contact-row-actions">
                  <form action={setContactArchived} onSubmit={(event) => {
                    if (!archived && !window.confirm(`¿Archivar a ${contact.name ?? contact.phone_number ?? "este contacto"}? Podrás restaurarlo desde el historial.`)) event.preventDefault();
                  }}>
                    <input name="contact_id" type="hidden" value={contact.id} />
                    <input name="archived" type="hidden" value={String(!archived)} />
                    <button className="icon-action danger" title={archived ? "Restaurar contacto" : "Archivar contacto"} type="submit">{archived ? <RotateCcw aria-hidden="true" size={16} /> : <Archive aria-hidden="true" size={16} />}<span className="sr-only">{archived ? "Restaurar contacto" : "Archivar contacto"}</span></button>
                  </form>
                  {archived && canDelete ? <DeleteContactButton contactId={contact.id} /> : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state"><ContactRound aria-hidden="true" size={28} /><h2>{query ? "No hay coincidencias" : "No hay contactos"}</h2><p>{query ? "Prueba con otro nombre o teléfono." : "Los contactos de WhatsApp aparecerán aquí."}</p>{query ? <button className="archive-toggle" onClick={() => setQuery("")} type="button">Limpiar búsqueda</button> : null}</div>
        )}
      </section>
    </>
  );
}