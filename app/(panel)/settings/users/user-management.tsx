"use client";

import { MailCheck, MailClock, Send, ShieldCheck } from "lucide-react";
import { useActionState } from "react";

import type { Role } from "@/lib/auth";
import {
  inviteCompanyUser,
  type UserActionState,
  updateCompanyUser,
} from "./actions";

const initialUserActionState: UserActionState = {};

const roleOptions: Array<{ value: Role; label: string }> = [
  { value: "owner", label: "Propietario" },
  { value: "admin", label: "Administrador" },
  { value: "manager", label: "Manager" },
  { value: "agent", label: "Agente" },
  { value: "viewer", label: "Lectura" },
];

export type ManagedUser = {
  user_id: string;
  email: string;
  display_name: string | null;
  role: Role;
  active: boolean;
  email_confirmed: boolean;
};

export function UserManagement({ members }: { members: ManagedUser[] }) {
  const [inviteState, inviteAction, invitePending] = useActionState(
    inviteCompanyUser,
    initialUserActionState
  );

  return (
    <div className="user-management-stack">
      <form action={inviteAction} className="content-panel invite-user-form">
        <div className="section-heading"><div><p className="eyebrow">Nuevo acceso</p><h2>Invitar usuario</h2></div><Send aria-hidden="true" size={21} /></div>
        <div className="invite-fields">
          <label>Nombre<input name="full_name" placeholder="Nombre completo" type="text" /></label>
          <label>Correo<input name="email" placeholder="usuario@empresa.com" required type="email" /></label>
          <label>Rol<select defaultValue="viewer" name="role">{roleOptions.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select></label>
          <button className="save-button" disabled={invitePending} type="submit"><Send aria-hidden="true" size={16} />{invitePending ? "Enviando..." : "Invitar"}</button>
        </div>
        <ActionMessage state={inviteState} />
      </form>

      <section className="data-panel">
        <div className="user-directory">
          {members.map((member) => <ManagedUserRow key={member.user_id} member={member} />)}
        </div>
      </section>
    </div>
  );
}

function ManagedUserRow({ member }: { member: ManagedUser }) {
  const [state, action, pending] = useActionState(updateCompanyUser, initialUserActionState);
  return (
    <form action={action} className="user-directory-row managed-user-row">
      <input name="user_id" type="hidden" value={member.user_id} />
      <span className="contact-avatar"><ShieldCheck aria-hidden="true" size={17} /></span>
      <div><strong>{member.display_name ?? member.email.split("@")[0]}</strong><span>{member.email}</span></div>
      <span className={member.email_confirmed ? "invitation-status confirmed" : "invitation-status pending"} title={member.email_confirmed ? "Correo confirmado" : "La invitación aún no ha sido aceptada"}>
        {member.email_confirmed ? <MailCheck aria-hidden="true" size={14} /> : <MailClock aria-hidden="true" size={14} />}
        {member.email_confirmed ? "Confirmado" : "Invitación pendiente"}
      </span>
      <select defaultValue={member.role} name="role" title="Rol">{roleOptions.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select>
      <select defaultValue={String(member.active)} name="active" title="Estado"><option value="true">Activo</option><option value="false">Inactivo</option></select>
      <button disabled={pending} type="submit">{pending ? "..." : "Guardar"}</button>
      <ActionMessage state={state} />
    </form>
  );
}

function ActionMessage({ state }: { state: UserActionState }) {
  return state.error || state.success ? (
    <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>
  ) : null;
}