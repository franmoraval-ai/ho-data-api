"use client";

import { Building2, LayoutDashboard, PackageCheck, Save } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { createClientCompany, type CreateClientState } from "../actions";

const initialState: CreateClientState = {};

type CatalogOption = { id: string; name: string; description: string | null };
type IndustryTemplateOption = {
  id: string;
  name: string;
  industry: string;
  description: string | null;
  config: Record<string, unknown>;
  productIds: string[];
  moduleIds: string[];
};

export function NewClientForm({
  products,
  modules,
  templates,
}: {
  products: CatalogOption[];
  modules: CatalogOption[];
  templates: IndustryTemplateOption[];
}) {
  const [state, action, pending] = useActionState(createClientCompany, initialState);
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const selectedTemplate = templates.find((template) => template.id === templateId);
  const [productIds, setProductIds] = useState<string[]>(selectedTemplate?.productIds ?? []);
  const [moduleIds, setModuleIds] = useState<string[]>(selectedTemplate?.moduleIds ?? []);
  const [inviteOwner, setInviteOwner] = useState(true);

  function selectTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    setTemplateId(id);
    setProductIds(template?.productIds ?? []);
    setModuleIds(template?.moduleIds ?? []);
  }

  function toggleSelection(id: string, selected: string[], update: (ids: string[]) => void) {
    update(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  }

  return (
    <form action={action} className="content-panel new-client-form">
      <div className="section-heading">
        <div><p className="eyebrow">Nueva empresa</p><h2>Datos del cliente</h2></div>
        <Building2 aria-hidden="true" size={22} />
      </div>
      <div className="new-client-fields">
        <label className="new-client-name">Empresa<input autoFocus maxLength={160} name="name" placeholder="Nombre legal o comercial" required /></label>
        <label>Contacto principal<input maxLength={200} name="contact_name" placeholder="Nombre completo" required={inviteOwner} /></label>
        <label>Correo<input maxLength={254} name="contact_email" placeholder="contacto@empresa.com" required={inviteOwner} type="email" /></label>
        <label>Teléfono<input maxLength={40} name="contact_phone" placeholder="+506 0000 0000" type="tel" /></label>
        <label className="new-client-notes">Notas<textarea maxLength={4000} name="notes" placeholder="Contexto comercial u operativo" rows={4} /></label>
      </div>
      <section className="industry-template-selector">
        <div className="section-heading"><div><p className="eyebrow">Acceso inicial</p><h2>Propietario de la empresa</h2></div></div>
        <label><input checked={inviteOwner} name="invite_owner" onChange={(event) => setInviteOwner(event.target.checked)} type="checkbox" /> Enviar al contacto principal un enlace para crear su contraseña</label>
        <p className="industry-template-summary">El usuario quedará vinculado exclusivamente a esta empresa con rol de propietario.</p>
      </section>
      <section className="industry-template-selector">
        <div className="section-heading">
          <div><p className="eyebrow">Configuración inicial</p><h2>Plantilla por industria</h2></div>
        </div>
        <label>
          Solución prediseñada
          <select
            name="template_id"
            onChange={(event) => selectTemplate(event.target.value)}
            required
            value={templateId}
          >
            {templates.map((template) => (
              <option key={template.id} value={template.id}>{template.industry} · {template.name}</option>
            ))}
          </select>
        </label>
        {selectedTemplate ? (
          <div className="industry-template-summary">
            <strong>{selectedTemplate.name}</strong>
            <p>{selectedTemplate.description}</p>
            <small>La plantilla prepara el asistente, productos y módulos. Puedes ajustar la selección antes de crear el cliente.</small>
          </div>
        ) : <p className="form-message error">No hay plantillas activas disponibles.</p>}
      </section>
      <div className="onboarding-configuration">
        <fieldset>
          <legend><PackageCheck aria-hidden="true" size={18} /><span><strong>Productos</strong><small>Contratación inicial</small></span></legend>
          <div className="onboarding-options">
            {products.map((product) => <label key={product.id}><input checked={productIds.includes(product.id)} name="product_id" onChange={() => toggleSelection(product.id, productIds, setProductIds)} type="checkbox" value={product.id} /><span className="switch-control" aria-hidden="true" /><span><strong>{product.name}</strong><small>{product.description}</small></span></label>)}
          </div>
        </fieldset>
        <fieldset>
          <legend><LayoutDashboard aria-hidden="true" size={18} /><span><strong>Módulos</strong><small>Dashboard inicial</small></span></legend>
          <div className="onboarding-options">
            {modules.map((module) => <label key={module.id}><input checked={moduleIds.includes(module.id)} name="module_id" onChange={() => toggleSelection(module.id, moduleIds, setModuleIds)} type="checkbox" value={module.id} /><span className="switch-control" aria-hidden="true" /><span><strong>{module.name}</strong><small>{module.description}</small></span></label>)}
          </div>
        </fieldset>
      </div>
      <footer className="configuration-footer">
        <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? ""}</span>
        <div className="new-client-actions">
          <Link className="secondary-button" href="/clients">Cancelar</Link>
          <button className="save-button" disabled={pending || !templateId} type="submit"><Save aria-hidden="true" size={17} />{pending ? "Creando..." : "Crear cliente"}</button>
        </div>
      </footer>
    </form>
  );
}
