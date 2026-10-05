"use client";

import { Save } from "lucide-react";
import { useActionState, useState } from "react";

import { ModuleIcon } from "@/components/module-icon";
import { moduleAnalyticsWidgets } from "@/lib/module-analytics";
import {
  saveCompanyModules,
  saveCompanyProducts,
  type ConfigurationState,
} from "./actions";

const initialConfigurationState: ConfigurationState = {};

type ProductOption = {
  id: string;
  name: string;
  description: string | null;
  catalogActive: boolean;
  status: string;
  startedAt: string | null;
  endsAt: string | null;
};

type ModuleOption = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  catalogActive: boolean;
  enabled: boolean;
  position: number;
  config: Record<string, unknown>;
};

type DashboardConfiguratorProps = {
  companyId: string;
  products: ProductOption[];
  modules: ModuleOption[];
};

export function DashboardConfigurator({
  companyId,
  products,
  modules,
}: DashboardConfiguratorProps) {
  const [productState, productAction, productsPending] = useActionState(
    saveCompanyProducts,
    initialConfigurationState
  );
  const [moduleState, moduleAction, modulesPending] = useActionState(
    saveCompanyModules,
    initialConfigurationState
  );

  return (
    <section className="configuration-grid" id="dashboard-configuration">
      <form action={productAction} className="content-panel configuration-panel">
        <input name="company_id" type="hidden" value={companyId} />
        <div className="section-heading">
          <div>
            <p className="eyebrow">Contratación</p>
            <h2>Productos</h2>
          </div>
        </div>
        <div className="configuration-list product-subscription-list">
          {products.map((product) => (
            <article className="product-subscription" key={product.id}>
              <div>
                <strong>{product.name}{product.catalogActive ? null : <span className="catalog-retired">Retirado</span>}</strong>
                <small>{product.description}</small>
              </div>
              <div className="product-subscription-fields">
                <label>Estado<select defaultValue={product.status} disabled={!product.catalogActive} name={`status_${product.id}`}><option value="active">Activo</option><option value="paused">Pausado</option><option value="cancelled">Cancelado</option><option value="expired">Vencido</option></select></label>
                <label>Inicio<input defaultValue={product.startedAt ?? ""} disabled={!product.catalogActive} name={`started_at_${product.id}`} type="date" /></label>
                <label>Fin<input defaultValue={product.endsAt ?? ""} disabled={!product.catalogActive} name={`ends_at_${product.id}`} type="date" /></label>
              </div>
            </article>
          ))}
        </div>
        <ConfigurationFooter pending={productsPending} state={productState} />
      </form>

      <form action={moduleAction} className="content-panel configuration-panel">
        <input name="company_id" type="hidden" value={companyId} />
        <div className="section-heading">
          <div>
            <p className="eyebrow">Navegación y accesos</p>
            <h2>Módulos del dashboard</h2>
          </div>
        </div>
        <div className="configuration-list module-configuration-list">
          {modules.map((module) => (
            <article className="module-configuration" key={module.id}>
              <label className="configuration-option">
                <input
                  defaultChecked={module.enabled}
                  disabled={!module.catalogActive}
                  name="module_id"
                  type="checkbox"
                  value={module.id}
                />
                <span className="switch-control" aria-hidden="true" />
                <span className="module-option-copy">
                  <span className="module-option-icon">
                    <ModuleIcon name={module.icon} />
                  </span>
                  <span>
                    <strong>{module.name}{module.catalogActive ? null : <span className="catalog-retired">Retirado</span>}</strong>
                    <small>{module.description}</small>
                  </span>
                </span>
              </label>
              <ModuleSettings dashboardModule={module} />
            </article>
          ))}
        </div>
        <ConfigurationFooter pending={modulesPending} state={moduleState} />
      </form>
    </section>
  );
}

function ConfigurationFooter({
  pending,
  state,
}: {
  pending: boolean;
  state: { error?: string; success?: string };
}) {
  return (
    <footer className="configuration-footer">
      <span className={state.error ? "form-message error" : "form-message"}>
        {state.error ?? state.success ?? ""}
      </span>
      <button className="save-button" disabled={pending} type="submit">
        <Save aria-hidden="true" size={17} />
        {pending ? "Guardando..." : "Guardar"}
      </button>
    </footer>
  );
}

function ModuleSettings({ dashboardModule }: { dashboardModule: ModuleOption }) {
  const widgets = moduleAnalyticsWidgets[dashboardModule.slug] ?? [];
  const initialSelection = Array.isArray(dashboardModule.config.analyticsWidgets)
    ? dashboardModule.config.analyticsWidgets.filter((key): key is string => typeof key === "string")
    : widgets.map((widget) => widget.key);
  const [selectedWidgets, setSelectedWidgets] = useState(initialSelection);
  const config = { ...dashboardModule.config, analyticsWidgets: selectedWidgets };

  function toggleWidget(key: string) {
    setSelectedWidgets((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
  }

  return (
    <div className="module-settings">
      <label>Orden<input defaultValue={dashboardModule.position} disabled={!dashboardModule.catalogActive} min="0" name={`position_${dashboardModule.id}`} type="number" /></label>
      {widgets.length ? (
        <fieldset className="widget-selector">
          <legend>Widgets analíticos</legend>
          {widgets.map((widget) => (
            <label key={widget.key}>
              <input checked={selectedWidgets.includes(widget.key)} disabled={!dashboardModule.catalogActive} onChange={() => toggleWidget(widget.key)} type="checkbox" />
              <span>{widget.label}</span>
            </label>
          ))}
          <input disabled={!dashboardModule.catalogActive} name={`config_${dashboardModule.id}`} type="hidden" value={JSON.stringify(config)} />
        </fieldset>
      ) : (
        <label>Configuración JSON<textarea defaultValue={JSON.stringify(dashboardModule.config)} disabled={!dashboardModule.catalogActive} name={`config_${dashboardModule.id}`} rows={2} /></label>
      )}
    </div>
  );
}