"use client";

import { ClipboardCheck, ShieldCheck } from "lucide-react";
import { useActionState, useMemo, useState } from "react";

import { createSafetyInspection, type SafetyActionState } from "./safety-actions";

const initialState: SafetyActionState = {};

export type SafetyInspectionQuestion = {
  id: string;
  prompt: string;
  position: number;
};

export type SafetyInspectionPoint = {
  id: string;
  name: string;
  code: string;
  location: string | null;
  checklist_title: string | null;
  questions: SafetyInspectionQuestion[];
};

export type SafetyInspectionRecord = {
  id: string;
  point_name: string;
  point_code: string;
  result: string;
  notes: string | null;
  inspected_at: string;
  answers_count: number;
  fail_count: number;
};

type SafetyInspectionsWorkspaceProps = {
  canSubmit: boolean;
  points: SafetyInspectionPoint[];
  inspections: SafetyInspectionRecord[];
  initialPointId?: string;
  lockedPoint?: boolean;
};

const resultLabels: Record<string, string> = {
  pass: "Conforme",
  fail: "No conforme",
  mixed: "Mixto",
  na: "N/A",
};

export function SafetyInspectionsWorkspace({
  canSubmit,
  points,
  inspections,
  initialPointId,
  lockedPoint = false,
}: SafetyInspectionsWorkspaceProps) {
  const [state, action, pending] = useActionState(createSafetyInspection, initialState);
  const [selectedPointId, setSelectedPointId] = useState<string>(initialPointId ?? points[0]?.id ?? "");

  const selectedPoint = useMemo(
    () => points.find((point) => point.id === selectedPointId) ?? null,
    [points, selectedPointId]
  );

  return (
    <div className="hr-workspace">
      <section className="content-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Operación de campo</p><h2>Registrar inspección</h2></div>
          <ClipboardCheck aria-hidden="true" size={20} />
        </div>
        {points.length ? (
          <form action={action} className="inspection-form">
            {lockedPoint ? (
              <input name="point_id" type="hidden" value={selectedPoint?.id ?? ""} />
            ) : (
              <label>
                Punto NFC
                <select
                  name="point_id"
                  onChange={(event) => setSelectedPointId(event.target.value)}
                  required
                  value={selectedPointId}
                >
                  {points.map((point) => (
                    <option key={point.id} value={point.id}>
                      {point.name} ({point.code})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {selectedPoint ? (
              <>
                <div className="inspection-point-meta">
                  <strong>{selectedPoint.name}</strong>
                  <span>{selectedPoint.location ?? "Ubicación no especificada"}</span>
                  <span>Lista: {selectedPoint.checklist_title ?? "Sin lista asignada"}</span>
                </div>

                {selectedPoint.questions.length ? (
                  <div className="inspection-question-list">
                    {selectedPoint.questions
                      .slice()
                      .sort((left, right) => left.position - right.position)
                      .map((question, index) => (
                        <label className="inspection-question" key={question.id}>
                          <strong>{index + 1}. {question.prompt}</strong>
                          <select defaultValue="pass" name={`answer_${question.id}`} required>
                            <option value="pass">Conforme</option>
                            <option value="fail">No conforme</option>
                            <option value="na">No aplica</option>
                          </select>
                        </label>
                      ))}
                  </div>
                ) : (
                  <p className="form-message error">Este punto no tiene preguntas disponibles. Asigna o actualiza la lista de control.</p>
                )}

                <label>
                  Notas de la inspección
                  <textarea maxLength={2000} name="notes" placeholder="Observaciones, hallazgos o acciones requeridas." rows={3} />
                </label>

                {canSubmit ? (
                  <button className="save-button" disabled={pending || !selectedPoint.questions.length} type="submit">
                    <ShieldCheck aria-hidden="true" size={16} />
                    {pending ? "Guardando..." : "Guardar inspección"}
                  </button>
                ) : (
                  <p className="form-message error">Tu rol actual es de consulta y no puede registrar inspecciones.</p>
                )}
              </>
            ) : (
              <p className="form-message error">Selecciona un punto NFC para continuar.</p>
            )}

            <ActionMessage state={state} />
          </form>
        ) : (
          <div className="empty-state">
            <ClipboardCheck aria-hidden="true" size={28} />
            <h2>Sin puntos disponibles</h2>
            <p>Primero crea y activa puntos NFC para habilitar el registro de inspecciones.</p>
          </div>
        )}
      </section>

      <section className="content-panel">
        <div className="section-heading"><div><p className="eyebrow">Historial</p><h2>Inspecciones recientes</h2></div></div>
        {inspections.length ? (
          <div className="hr-record-list">
            {inspections.map((inspection) => (
              <article className="inspection-entry" key={inspection.id}>
                <div>
                  <strong>{inspection.point_name}</strong>
                  <span>{inspection.point_code} · {new Date(inspection.inspected_at).toLocaleString("es")}</span>
                </div>
                <span className={`status-dot ${inspection.result === "pass" ? "active" : ""}`}>
                  {resultLabels[inspection.result] ?? inspection.result}
                </span>
                <small>
                  {inspection.answers_count} respuestas · {inspection.fail_count} no conformidades
                </small>
                {inspection.notes ? <p>{inspection.notes}</p> : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state"><ShieldCheck aria-hidden="true" size={28} /><h2>Aún sin inspecciones</h2><p>Cuando registres una inspección aparecerá en este historial.</p></div>
        )}
      </section>
    </div>
  );
}

function ActionMessage({ state }: { state: SafetyActionState }) {
  return state.error || state.success
    ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>
    : null;
}
