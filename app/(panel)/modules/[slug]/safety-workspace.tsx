"use client";

import { BellRing, ClipboardList, RadioTower, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { applicationOrigin } from "@/lib/hostname-routing";
import {
  createSafetyChecklist,
  createSafetyExpirationItem,
  createSafetyPoint,
  deleteSafetyChecklist,
  deleteSafetyExpirationItem,
  deleteSafetyPoint,
  updateSafetyExpirationItem,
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

export type SafetyExpirationItemRecord = {
  id: string;
  item_name: string;
  item_type: string | null;
  serial_number: string | null;
  expires_on: string;
  remind_before_days: number;
  notes: string | null;
  active: boolean;
  checklist_id: string | null;
  checklist_title: string | null;
  created_at: string;
  updated_at: string;
};

type ChecklistOption = { id: string; title: string; active: boolean };

function getPointUrl(code: string) {
  return `${applicationOrigin}/p/${code}`;
}

export function SafetyChecklistWorkspace({
  canManage,
  checklists,
  reminders,
}: {
  canManage: boolean;
  checklists: SafetyChecklistRecord[];
  reminders: SafetyExpirationItemRecord[];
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

      <ExpirationRemindersPanel canManage={canManage} checklists={checklists} reminders={reminders} />
    </div>
  );
}

function getExpirationStatus(expiresOn: string, remindBeforeDays: number) {
  const today = new Date();
  const expiresAt = new Date(`${expiresOn}T00:00:00`);
  const diffMs = expiresAt.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays < 0) return { label: "Vencido", className: "" };
  if (diffDays <= remindBeforeDays) return { label: `Vence en ${diffDays} días`, className: "active" };
  return { label: `Vigente (${diffDays} días)`, className: "active" };
}

function formatDateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("es-CR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function ExpirationRemindersPanel({
  canManage,
  reminders,
  checklists,
}: {
  canManage: boolean;
  reminders: SafetyExpirationItemRecord[];
  checklists: SafetyChecklistRecord[];
}) {
  const [createState, createAction, createPending] = useActionState(createSafetyExpirationItem, initialState);

  return (
    <section className="content-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Control preventivo</p><h2>Recordatorios de vencimiento</h2></div>
        <BellRing aria-hidden="true" size={20} />
      </div>

      {canManage ? (
        <form action={createAction} className="hr-compact-form">
          <label>Insumo / equipo<input maxLength={200} name="item_name" placeholder="Extintor ABC 10lb" required /></label>
          <label>Tipo<input maxLength={80} name="item_type" placeholder="Extintor, bota, mascarilla" /></label>
          <label>Serie / lote<input maxLength={80} name="serial_number" placeholder="EXT-001" /></label>
          <label>Vence el<input name="expires_on" required type="date" /></label>
          <label>Días de aviso previo<input defaultValue={30} max={365} min={0} name="remind_before_days" required type="number" /></label>
          <label>
            Lista asociada
            <select defaultValue="" name="checklist_id" required>
              <option disabled value="">Selecciona una lista</option>
              {checklists.map((checklist) => (
                <option key={checklist.id} value={checklist.id}>{checklist.title}</option>
              ))}
            </select>
          </label>
          <label>Notas<textarea maxLength={1000} name="notes" rows={2} /></label>
          <button className="save-button" disabled={createPending} type="submit">Crear recordatorio</button>
          <ActionMessage state={createState} />
        </form>
      ) : null}

      {reminders.length ? (
        <div className="hr-record-list">
          {reminders.map((reminder) => (
            <ExpirationRow canManage={canManage} checklists={checklists} key={reminder.id} reminder={reminder} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <BellRing aria-hidden="true" size={28} />
          <h2>Sin vencimientos configurados</h2>
          <p>Registra extintores, EPP o insumos para recibir control preventivo por fecha.</p>
        </div>
      )}
    </section>
  );
}

function ExpirationRow({
  canManage,
  reminder,
  checklists,
}: {
  canManage: boolean;
  reminder: SafetyExpirationItemRecord;
  checklists: SafetyChecklistRecord[];
}) {
  const [updateState, updateAction, updatePending] = useActionState(updateSafetyExpirationItem, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteSafetyExpirationItem, initialState);
  const status = getExpirationStatus(reminder.expires_on, reminder.remind_before_days);

  return (
    <div className="hr-record hr-record-block">
      <form action={updateAction} className="hr-record-form">
        <input name="reminder_id" type="hidden" value={reminder.id} />
        <label>Insumo / equipo<input defaultValue={reminder.item_name} maxLength={200} name="item_name" required /></label>
        <label>Tipo<input defaultValue={reminder.item_type ?? ""} maxLength={80} name="item_type" /></label>
        <label>Serie / lote<input defaultValue={reminder.serial_number ?? ""} maxLength={80} name="serial_number" /></label>
        <label>Vence el<input defaultValue={reminder.expires_on} name="expires_on" required type="date" /></label>
        <label>Días de aviso previo<input defaultValue={reminder.remind_before_days} max={365} min={0} name="remind_before_days" required type="number" /></label>
        <label>
          Lista asociada
          <select defaultValue={reminder.checklist_id ?? ""} name="checklist_id" required>
            <option disabled value="">Selecciona una lista</option>
            {checklists.map((checklist) => (
              <option key={checklist.id} value={checklist.id}>{checklist.title}</option>
            ))}
          </select>
        </label>
        <label>Notas<textarea defaultValue={reminder.notes ?? ""} maxLength={1000} name="notes" rows={2} /></label>
        <label>
          Estado
          <select defaultValue={reminder.active ? "true" : "false"} name="active">
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </label>
        {canManage ? (
          <button disabled={updatePending} type="submit"><Save aria-hidden="true" size={16} />Guardar</button>
        ) : (
          <span className={`status-dot ${status.className}`}>{status.label}</span>
        )}
        <ActionMessage state={updateState} />
      </form>

      <div className="hr-record-caption">
        <span>Lista: {reminder.checklist_title ?? "Sin lista"}</span>
        <span> · Estado: <span className={`status-dot ${status.className}`}>{status.label}</span></span>
        <span> · Registro: {formatDateLabel(reminder.created_at)}</span>
        <span> · Actualización: {formatDateLabel(reminder.updated_at)}</span>
      </div>

      {canManage ? (
        <form action={deleteAction} className="hr-record-inline-form">
          <input name="reminder_id" type="hidden" value={reminder.id} />
          <button className="secondary-button destructive" disabled={deletePending} type="submit">
            <Trash2 aria-hidden="true" size={16} />Eliminar
          </button>
          <ActionMessage state={deleteState} />
        </form>
      ) : null}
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
