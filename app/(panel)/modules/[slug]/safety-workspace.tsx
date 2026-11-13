"use client";

import { ClipboardList, RadioTower, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { applicationOrigin } from "@/lib/hostname-routing";
import {
  createSafetyChecklist,
  createSafetyPoint,
  deleteSafetyChecklist,
  deleteSafetyPoint,
  updateSafetyChecklist,
  updateSafetyPoint,
  type SafetyActionState,
} from "./safety-actions";

const initialState: SafetyActionState = {};

export type SafetyChecklistRecord = {
  id: string;
  title: string;
  description: string | null;
  active: boolean;
  questions: string[];
};

export type SafetyPointRecord = {
  id: string;
  name: string;
  code: string;
  location: string | null;
  active: boolean;
  checklist_id: string | null;
  checklist_title: string | null;
};

type ChecklistOption = { id: string; title: string; active: boolean };

function getPointUrl(code: string) {
  return `${applicationOrigin}/p/${code}`;
}

export function SafetyChecklistWorkspace({
  canManage,
  checklists,
}: {
  canManage: boolean;
  checklists: SafetyChecklistRecord[];
}) {
  const [createState, createAction, createPending] = useActionState(createSafetyChecklist, initialState);

  return (
    <div className="hr-workspace">
      {canManage ? (
        <section className="hr-form-grid">
          <form action={createAction} className="content-panel hr-compact-form">
            <div className="section-heading">
              <div><p className="eyebrow">Configuración</p><h2>Nueva lista de control</h2></div>
              <ClipboardList aria-hidden="true" size={20} />
            </div>
            <label>Título<input maxLength={160} name="title" required /></label>
            <label>Descripción<textarea maxLength={1000} name="description" rows={2} /></label>
            <label>
              Preguntas (una por línea)
              <textarea
                name="questions"
                placeholder="Extintor cargado y vigente&#10;Señalización visible&#10;Acceso libre de obstrucciones"
                required
                rows={6}
              />
            </label>
            <button className="save-button" disabled={createPending} type="submit">Crear lista</button>
            <ActionMessage state={createState} />
          </form>
        </section>
      ) : null}

      <section className="content-panel">
        <div className="section-heading"><div><p className="eyebrow">Inventario</p><h2>Listas de control</h2></div></div>
        {checklists.length ? (
          <div className="hr-record-list">
            {checklists.map((checklist) => (
              <ChecklistRow canManage={canManage} checklist={checklist} key={checklist.id} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <ClipboardList aria-hidden="true" size={28} />
            <h2>Sin listas registradas</h2>
            <p>Crea tu primera lista para comenzar a operar inspecciones.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function ChecklistRow({ canManage, checklist }: { canManage: boolean; checklist: SafetyChecklistRecord }) {
  const [updateState, updateAction, updatePending] = useActionState(updateSafetyChecklist, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteSafetyChecklist, initialState);

  return (
    <div className="hr-record hr-record-block">
      <form action={updateAction} className="hr-record-form">
        <input name="checklist_id" type="hidden" value={checklist.id} />
        <label>
          Título
          <input defaultValue={checklist.title} maxLength={160} name="title" required />
        </label>
        <label>
          Descripción
          <textarea defaultValue={checklist.description ?? ""} maxLength={1000} name="description" rows={2} />
        </label>
        <label>
          Preguntas (una por línea)
          <textarea defaultValue={checklist.questions.join("\n")} name="questions" required rows={5} />
        </label>
        <label>
          Estado
          <select defaultValue={checklist.active ? "true" : "false"} disabled={!canManage} name="active">
            <option value="true">Activa</option>
            <option value="false">Inactiva</option>
          </select>
        </label>
        {canManage ? (
          <button disabled={updatePending} type="submit"><Save aria-hidden="true" size={16} />Guardar</button>
        ) : (
          <span className={`status-dot ${checklist.active ? "active" : ""}`}>{checklist.active ? "Activa" : "Inactiva"}</span>
        )}
        <ActionMessage state={updateState} />
      </form>

      {canManage ? (
        <form action={deleteAction} className="hr-record-inline-form">
          <input name="checklist_id" type="hidden" value={checklist.id} />
          <button className="secondary-button destructive" disabled={deletePending} type="submit">
            <Trash2 aria-hidden="true" size={16} />Eliminar
          </button>
          <ActionMessage state={deleteState} />
        </form>
      ) : null}
    </div>
  );
}

export function SafetyPointsWorkspace({
  canManage,
  points,
  checklists,
}: {
  canManage: boolean;
  points: SafetyPointRecord[];
  checklists: ChecklistOption[];
}) {
  const [createState, createAction, createPending] = useActionState(createSafetyPoint, initialState);

  return (
    <div className="hr-workspace">
      {canManage ? (
        <section className="hr-form-grid">
          <form action={createAction} className="content-panel hr-compact-form">
            <div className="section-heading">
              <div><p className="eyebrow">Puntos operativos</p><h2>Nuevo punto NFC</h2></div>
              <RadioTower aria-hidden="true" size={20} />
            </div>
            <label>Nombre<input maxLength={160} name="name" placeholder="EXT-001" required /></label>
            <label>Código<input maxLength={80} name="code" placeholder="ext-001" /></label>
            <label>Ubicación<input maxLength={240} name="location" placeholder="Bodega principal" /></label>
            <label>
              Lista asignada
              <select defaultValue="" name="checklist_id">
                <option value="">Sin lista</option>
                {checklists.filter((item) => item.active).map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
              </select>
            </label>
            <button className="save-button" disabled={createPending} type="submit">Crear punto</button>
            <ActionMessage state={createState} />
          </form>
        </section>
      ) : null}

      <section className="content-panel">
        <div className="section-heading"><div><p className="eyebrow">Inventario</p><h2>Puntos NFC</h2></div></div>
        {points.length ? (
          <div className="hr-record-list">
            {points.map((point) => (
              <PointRow canManage={canManage} checklists={checklists} key={point.id} point={point} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <RadioTower aria-hidden="true" size={28} />
            <h2>Sin puntos registrados</h2>
            <p>Los puntos NFC aparecerán aquí conforme se creen en la operación.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function PointRow({
  canManage,
  point,
  checklists,
}: {
  canManage: boolean;
  point: SafetyPointRecord;
  checklists: ChecklistOption[];
}) {
  const [updateState, updateAction, updatePending] = useActionState(updateSafetyPoint, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteSafetyPoint, initialState);
  const pointUrl = getPointUrl(point.code);

  return (
    <div className="hr-record hr-record-block">
      <form action={updateAction} className="hr-record-form">
        <input name="point_id" type="hidden" value={point.id} />
        <label>
          Nombre
          <input defaultValue={point.name} maxLength={160} name="name" required />
        </label>
        <label>
          Código
          <input defaultValue={point.code} maxLength={80} name="code" required />
        </label>
        <label>
          Ubicación
          <input defaultValue={point.location ?? ""} maxLength={240} name="location" />
        </label>
        <label>
          Lista asignada
          <select defaultValue={point.checklist_id ?? ""} name="checklist_id">
            <option value="">Sin lista</option>
            {checklists.map((item) => (
              <option key={item.id} value={item.id}>{item.title}{item.active ? "" : " (inactiva)"}</option>
            ))}
          </select>
        </label>
        <label>
          Estado
          <select defaultValue={point.active ? "true" : "false"} disabled={!canManage} name="active">
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </label>
        {canManage ? (
          <button disabled={updatePending} type="submit"><Save aria-hidden="true" size={16} />Guardar</button>
        ) : (
          <span className={`status-dot ${point.active ? "active" : ""}`}>{point.active ? "Activo" : "Inactivo"}</span>
        )}
        <ActionMessage state={updateState} />
      </form>

      <div className="hr-record-caption">
        <span>Lista actual: {point.checklist_title ?? "Sin asignar"}</span>
        <span> · URL NFC: <Link className="hr-person-link" href={pointUrl} target="_blank">{pointUrl}</Link></span>
      </div>

      {canManage ? (
        <form action={deleteAction} className="hr-record-inline-form">
          <input name="point_id" type="hidden" value={point.id} />
          <button className="secondary-button destructive" disabled={deletePending} type="submit">
            <Trash2 aria-hidden="true" size={16} />Eliminar
          </button>
          <ActionMessage state={deleteState} />
        </form>
      ) : null}
    </div>
  );
}

function ActionMessage({ state }: { state: SafetyActionState }) {
  return state.error || state.success
    ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>
    : null;
}
