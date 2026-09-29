"use client";

import { Save } from "lucide-react";
import { useActionState } from "react";

import {
  type HrActionState,
  updateHrPersonProfile,
} from "../../actions";

const initialHrActionState: HrActionState = {};

export type HrPersonProfile = {
  id: string;
  full_name: string;
  person_type: string;
  employee_code: string | null;
  email: string | null;
  phone: string | null;
  position: string | null;
  department: string | null;
  status: string;
  hired_at: string | null;
};

export function PersonProfileForm({ person }: { person: HrPersonProfile }) {
  const [state, action, pending] = useActionState(
    updateHrPersonProfile,
    initialHrActionState
  );

  return (
    <form action={action} className="content-panel hr-compact-form hr-profile-form">
      <input name="person_id" type="hidden" value={person.id} />
      <div className="hr-profile-grid">
        <label>Nombre completo<input defaultValue={person.full_name} name="full_name" required /></label>
        <label>Tipo<select defaultValue={person.person_type} name="person_type"><option value="employee">Colaborador</option><option value="candidate">Candidato</option></select></label>
        <label>Código de empleado<input defaultValue={person.employee_code ?? ""} name="employee_code" /></label>
        <label>Estado<select defaultValue={person.status} name="status"><option value="active">Activo</option><option value="inactive">Inactivo</option><option value="on_leave">Ausente</option><option value="hired">Contratado</option><option value="rejected">Descartado</option><option value="archived">Archivado</option></select></label>
        <label>Puesto<input defaultValue={person.position ?? ""} name="position" /></label>
        <label>Departamento<input defaultValue={person.department ?? ""} name="department" /></label>
        <label>Correo<input defaultValue={person.email ?? ""} name="email" type="email" /></label>
        <label>Teléfono<input defaultValue={person.phone ?? ""} name="phone" type="tel" /></label>
        <label>Fecha de ingreso<input defaultValue={person.hired_at ?? ""} name="hired_at" type="date" /></label>
      </div>
      <div className="hr-profile-footer">
        <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>
        <button className="save-button" disabled={pending} type="submit"><Save aria-hidden="true" size={16} />Guardar perfil</button>
      </div>
    </form>
  );
}