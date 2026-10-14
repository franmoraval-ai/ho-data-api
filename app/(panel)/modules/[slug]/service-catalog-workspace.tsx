"use client";

import { Building2, PackagePlus, Tags } from "lucide-react";
import { useActionState } from "react";

import {
  createBusinessLocation,
  createBusinessService,
  createServiceCategory,
  updateBusinessServiceStatus,
  type ServiceCatalogActionState,
} from "./service-catalog-actions";

const initialState: ServiceCatalogActionState = {};

export type CatalogCategory = { id: string; name: string };
export type CatalogLocation = { id: string; name: string; address: string | null; opening_hours: Record<string, { opensAt: string; closesAt: string }> };
export type CatalogService = { id: string; name: string; description: string | null; price: number | null; currency: string; duration_minutes: number | null; booking_enabled: boolean; active: boolean; service_categories: { name: string } | { name: string }[] | null };

export function ServiceCatalogWorkspace({ canManage, categories, locations, services }: {
  canManage: boolean;
  categories: CatalogCategory[];
  locations: CatalogLocation[];
  services: CatalogService[];
}) {
  const [categoryState, categoryAction, categoryPending] = useActionState(createServiceCategory, initialState);
  const [locationState, locationAction, locationPending] = useActionState(createBusinessLocation, initialState);
  const [serviceState, serviceAction, servicePending] = useActionState(createBusinessService, initialState);
  return <div className="service-catalog-workspace">
    {canManage ? <section className="service-catalog-forms">
      <form action={categoryAction} className="content-panel hr-compact-form"><div className="section-heading"><div><p className="eyebrow">Organización</p><h2>Nueva categoría</h2></div><Tags size={20} /></div><label>Nombre<input maxLength={120} name="name" required /></label><label>Descripción<textarea maxLength={500} name="description" rows={2} /></label><button className="save-button" disabled={categoryPending}>Crear categoría</button><ActionMessage state={categoryState} /></form>
      <form action={locationAction} className="content-panel hr-compact-form"><div className="section-heading"><div><p className="eyebrow">Cobertura</p><h2>Nueva sucursal</h2></div><Building2 size={20} /></div><label>Nombre<input maxLength={120} name="name" required /></label><label>Dirección<textarea maxLength={500} name="address" rows={2} /></label><label>Teléfono<input maxLength={40} name="phone" /></label><div className="service-time-fields"><label>Abre<input defaultValue="08:00" name="opens_at" type="time" /></label><label>Cierra<input defaultValue="17:00" name="closes_at" type="time" /></label></div><button className="save-button" disabled={locationPending}>Crear sucursal</button><ActionMessage state={locationState} /></form>
      <form action={serviceAction} className="content-panel hr-compact-form"><div className="section-heading"><div><p className="eyebrow">Oferta</p><h2>Nuevo servicio</h2></div><PackagePlus size={20} /></div><label>Nombre<input maxLength={160} name="name" required /></label><label>Categoría<select name="category_id"><option value="">Sin categoría</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Sucursal<select name="location_id"><option value="">Todas o por definir</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Descripción<textarea maxLength={1000} name="description" rows={2} /></label><div className="service-time-fields"><label>Precio ₡<input min="0" name="price" step="0.01" type="number" /></label><label>Duración (min)<input min="5" name="duration_minutes" step="5" type="number" /></label></div><label className="service-booking-toggle"><input name="booking_enabled" type="checkbox" /> Disponible para citas</label><button className="save-button" disabled={servicePending}>Agregar servicio</button><ActionMessage state={serviceState} /></form>
    </section> : null}
    <section className="content-panel"><div className="section-heading"><div><p className="eyebrow">Catálogo publicado</p><h2>Servicios</h2></div><span>{services.length} registrados</span></div>{services.length ? <div className="service-catalog-list">{services.map((service) => <ServiceRow canManage={canManage} key={service.id} service={service} />)}</div> : <div className="empty-state"><PackagePlus size={28} /><h2>Catálogo vacío</h2><p>Agrega el primer servicio que podrá consultar el asistente.</p></div>}</section>
  </div>;
}

function ServiceRow({ canManage, service }: { canManage: boolean; service: CatalogService }) {
  const [state, action, pending] = useActionState(updateBusinessServiceStatus, initialState);
  const category = Array.isArray(service.service_categories) ? service.service_categories[0] : service.service_categories;
  return <form action={action} className="service-catalog-row"><input name="service_id" type="hidden" value={service.id} /><div><strong>{service.name}</strong><span>{category?.name ?? "Sin categoría"}{service.duration_minutes ? ` · ${service.duration_minutes} min` : ""}</span></div><strong>{service.price === null ? "Consultar" : new Intl.NumberFormat("es-CR", { style: "currency", currency: service.currency }).format(service.price)}</strong><span className={service.booking_enabled ? "status-pill success" : "status-pill"}>{service.booking_enabled ? "Acepta citas" : "Solo consulta"}</span><span className={service.active ? "status-dot active" : "status-dot"}>{service.active ? "Activo" : "Pausado"}</span>{canManage ? <button disabled={pending} type="submit">{service.active ? "Pausar" : "Activar"}</button> : null}<ActionMessage state={state} /></form>;
}

function ActionMessage({ state }: { state: ServiceCatalogActionState }) {
  return state.error || state.success ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null;
}
