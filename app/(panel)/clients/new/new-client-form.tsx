"use client";

import { Building2, LayoutDashboard, PackageCheck, Save } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { createClientCompany, type CreateClientState } from "../actions";

const initialState: CreateClientState = {};

type CatalogOption = { id: string; name: string; description: string | null };

export function NewClientForm({ products, modules }: { products: CatalogOption[]; modules: CatalogOption[] }) {
  const [state, action, pending] = useActionState(createClientCompany, initialState);

  return (
    <form action={action} className="content-panel new-client-form">
      <div className="section-heading">
        <div><p className="eyebrow">Nueva empresa</p><h2>Datos del cliente</h2></div>
        <Building2 aria-hidden="true" size={22} />
      </div>
      <div className="new-client-fields">
        <label className="new-client-name">Empresa<input autoFocus maxLength={160} name="name" placeholder="Nombre legal o comercial" required /></label>
        <label>Contacto principal<input maxLength={200} name="contact_name" placeholder="Nombre completo" /></label>
        <label>Correo<input maxLength={254} name="contact_email" placeholder="contacto@empresa.com" type="email" /></label>
        <label>Teléfono<input maxLength={40} name="contact_phone" placeholder="+506 0000 0000" type="tel" /></label>
        <label className="new-client-notes">Notas<textarea maxLength={4000} name="notes" placeholder="Contexto comercial u operativo" rows={4} /></label>
      </div>
      <div className="onboarding-configuration">
        <fieldset>
          <legend><PackageCheck aria-hidden="true" size={18} /><span><strong>Productos</strong><small>Contratación inicial</small></span></legend>
          <div className="onboarding-options">
            {products.map((product) => <label key={product.id}><input name="product_id" type="checkbox" value={product.id} /><span className="switch-control" aria-hidden="true" /><span><strong>{product.name}</strong><small>{product.description}</small></span></label>)}
          </div>
        </fieldset>
        <fieldset>
          <legend><LayoutDashboard aria-hidden="true" size={18} /><span><strong>Módulos</strong><small>Dashboard inicial</small></span></legend>
          <div className="onboarding-options">
            {modules.map((module) => <label key={module.id}><input name="module_id" type="checkbox" value={module.id} /><span className="switch-control" aria-hidden="true" /><span><strong>{module.name}</strong><small>{module.description}</small></span></label>)}
          </div>
        </fieldset>
      </div>
      <footer className="configuration-footer">
        <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? ""}</span>
        <div className="new-client-actions">
          <Link className="secondary-button" href="/clients">Cancelar</Link>
          <button className="save-button" disabled={pending} type="submit"><Save aria-hidden="true" size={17} />{pending ? "Creando..." : "Crear cliente"}</button>
        </div>
      </footer>
    </form>
  );
}