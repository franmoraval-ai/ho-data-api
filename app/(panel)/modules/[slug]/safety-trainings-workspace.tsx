"use client";

import { ClipboardCheck, GraduationCap, UserPlus } from "lucide-react";
import { useActionState } from "react";

import {
  createSafetyEmployee,
  createSafetyTraining,
  recordSafetyTrainingAttendance,
  updateSafetyEmployeeStatus,
  updateSafetyTrainingStatus,
  type SafetyActionState,
} from "./safety-actions";

const initialState: SafetyActionState = {};

export type SafetyEmployeeRecord = {
  id: string;
  full_name: string;
  position: string | null;
  email: string | null;
  status: string;
  attendance_count: number;
};

export type SafetyTrainingRecord = {
  id: string;
  title: string;
  session_date: string;
  instructor: string | null;
  notes: string | null;
  status: string;
  present_count: number;
  absent_count: number;
  justified_count: number;
};

export type SafetyAttendanceRecord = {
  id: string;
  training_title: string;
  employee_name: string;
  status: string;
  recorded_at: string;
};

export function SafetyTrainingsWorkspace({
  canManage,
  employees,
  trainings,
  attendance,
}: {
  canManage: boolean;
  employees: SafetyEmployeeRecord[];
  trainings: SafetyTrainingRecord[];
  attendance: SafetyAttendanceRecord[];
}) {
  const [employeeState, employeeAction, employeePending] = useActionState(createSafetyEmployee, initialState);
  const [trainingState, trainingAction, trainingPending] = useActionState(createSafetyTraining, initialState);
  const [attendanceState, attendanceAction, attendancePending] = useActionState(recordSafetyTrainingAttendance, initialState);

  return (
    <div className="hr-workspace">
      {canManage ? (
        <section className="hr-form-grid">
          <form action={employeeAction} className="content-panel hr-compact-form">
            <div className="section-heading">
              <div><p className="eyebrow">Expedientes básicos</p><h2>Registrar colaborador</h2></div>
              <UserPlus aria-hidden="true" size={20} />
            </div>
            <label>Nombre<input maxLength={200} name="full_name" required /></label>
            <label>Código interno<input maxLength={40} name="employee_code" placeholder="EMP-001" /></label>
            <label>Puesto<input maxLength={160} name="position" /></label>
            <label>Correo<input maxLength={254} name="email" type="email" /></label>
            <button className="save-button" disabled={employeePending} type="submit">Registrar colaborador</button>
            <ActionMessage state={employeeState} />
          </form>

          <form action={trainingAction} className="content-panel hr-compact-form">
            <div className="section-heading">
              <div><p className="eyebrow">Capacitaciones</p><h2>Nueva sesión</h2></div>
              <GraduationCap aria-hidden="true" size={20} />
            </div>
            <label>Título<input maxLength={200} name="title" required /></label>
            <label>Fecha de sesión<input name="session_date" required type="date" /></label>
            <label>Instructor<input maxLength={160} name="instructor" /></label>
            <label>Notas<textarea maxLength={2000} name="notes" rows={3} /></label>
            <button className="save-button" disabled={trainingPending} type="submit">Crear sesión</button>
            <ActionMessage state={trainingState} />
          </form>

          <form action={attendanceAction} className="content-panel hr-compact-form">
            <div className="section-heading">
              <div><p className="eyebrow">Asistencia</p><h2>Registrar asistencia</h2></div>
              <ClipboardCheck aria-hidden="true" size={20} />
            </div>
            <label>
              Sesión
              <select name="training_id" required>
                <option value="">Selecciona una sesión</option>
                {trainings.map((training) => (
                  <option key={training.id} value={training.id}>
                    {training.title} ({training.session_date})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Colaborador
              <select name="employee_id" required>
                <option value="">Selecciona un colaborador</option>
                {employees.filter((employee) => employee.status === "active").map((employee) => (
                  <option key={employee.id} value={employee.id}>{employee.full_name}</option>
                ))}
              </select>
            </label>
            <label>
              Estado
              <select defaultValue="present" name="status" required>
                <option value="present">Presente</option>
                <option value="absent">Ausente</option>
                <option value="justified">Justificado</option>
              </select>
            </label>
            <button className="save-button" disabled={attendancePending} type="submit">Guardar asistencia</button>
            <ActionMessage state={attendanceState} />
          </form>
        </section>
      ) : null}

      <section className="hr-data-grid">
        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Equipo</p><h2>Colaboradores</h2></div></div>
          {employees.length ? (
            <div className="hr-record-list">
              {employees.map((employee) => <EmployeeRow canManage={canManage} employee={employee} key={employee.id} />)}
            </div>
          ) : (
            <div className="empty-state"><UserPlus aria-hidden="true" size={28} /><h2>Sin colaboradores</h2><p>Registra colaboradores para habilitar el control de asistencia.</p></div>
          )}
        </div>

        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Sesiones</p><h2>Capacitaciones</h2></div></div>
          {trainings.length ? (
            <div className="hr-record-list">
              {trainings.map((training) => <TrainingRow canManage={canManage} key={training.id} training={training} />)}
            </div>
          ) : (
            <div className="empty-state"><GraduationCap aria-hidden="true" size={28} /><h2>Sin sesiones</h2><p>Crea la primera sesión para comenzar el registro de asistencia.</p></div>
          )}
        </div>

        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Bitácora</p><h2>Asistencias recientes</h2></div></div>
          {attendance.length ? (
            <div className="hr-record-list">
              {attendance.map((record) => (
                <article className="inspection-entry" key={record.id}>
                  <div>
                    <strong>{record.employee_name}</strong>
                    <span>{record.training_title}</span>
                  </div>
                  <span className={`status-dot ${record.status === "present" ? "active" : ""}`}>
                    {record.status === "present" ? "Presente" : record.status === "justified" ? "Justificado" : "Ausente"}
                  </span>
                  <small>{new Date(record.recorded_at).toLocaleString("es")}</small>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state"><ClipboardCheck aria-hidden="true" size={28} /><h2>Sin asistencias</h2><p>Las asistencias registradas aparecerán en este panel.</p></div>
          )}
        </div>
      </section>
    </div>
  );
}

function EmployeeRow({ canManage, employee }: { canManage: boolean; employee: SafetyEmployeeRecord }) {
  const [state, action, pending] = useActionState(updateSafetyEmployeeStatus, initialState);

  return (
    <form action={action} className="hr-record">
      <input name="employee_id" type="hidden" value={employee.id} />
      <div>
        <strong>{employee.full_name}</strong>
        <span>{employee.position ?? "Sin puesto"} · {employee.email ?? "Sin correo"} · {employee.attendance_count} asistencias</span>
      </div>
      {canManage ? (
        <>
          <select defaultValue={employee.status} name="status">
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
          </select>
          <button disabled={pending} type="submit">Guardar</button>
        </>
      ) : (
        <span className={`status-dot ${employee.status === "active" ? "active" : ""}`}>
          {employee.status === "active" ? "Activo" : "Inactivo"}
        </span>
      )}
      <ActionMessage state={state} />
    </form>
  );
}

function TrainingRow({ canManage, training }: { canManage: boolean; training: SafetyTrainingRecord }) {
  const [state, action, pending] = useActionState(updateSafetyTrainingStatus, initialState);

  return (
    <form action={action} className="hr-record">
      <input name="training_id" type="hidden" value={training.id} />
      <div>
        <strong>{training.title}</strong>
        <span>
          {training.session_date}
          {training.instructor ? ` · ${training.instructor}` : ""}
          {` · P:${training.present_count} A:${training.absent_count} J:${training.justified_count}`}
        </span>
      </div>
      {canManage ? (
        <>
          <select defaultValue={training.status} name="status">
            <option value="scheduled">Programada</option>
            <option value="completed">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
          <button disabled={pending} type="submit">Guardar</button>
        </>
      ) : (
        <span className={`status-dot ${training.status === "completed" ? "active" : ""}`}>{training.status}</span>
      )}
      <ActionMessage state={state} />
    </form>
  );
}

function ActionMessage({ state }: { state: SafetyActionState }) {
  return state.error || state.success
    ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>
    : null;
}
