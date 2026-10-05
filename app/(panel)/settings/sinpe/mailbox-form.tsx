"use client";

import { MailCheck, Save } from "lucide-react";
import { useActionState } from "react";

import { saveSinpeMailbox, type SinpeMailboxActionState } from "./actions";

export type SinpeMailboxValues = {
  accountId: string;
  bank: string;
  sinpePhone: string;
  emailAddress: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
};

const initialState: SinpeMailboxActionState = {};

export function SinpeMailboxForm({ values }: { values?: SinpeMailboxValues }) {
  const [state, action, pending] = useActionState(saveSinpeMailbox, initialState);

  return (
    <form action={action} className="content-panel sinpe-mailbox-form">
      <div className="section-heading">
        <div><p className="eyebrow">Conexión bancaria</p><h2>{values ? "Actualizar correo" : "Conectar correo"}</h2></div>
        <MailCheck aria-hidden="true" size={22} />
      </div>
      <input name="account_id" type="hidden" value={values?.accountId ?? ""} />
      <div className="sinpe-mailbox-fields">
        <label>Banco<input defaultValue={values?.bank} name="bank" placeholder="Banco Nacional" required /></label>
        <label>Número SINPE<input defaultValue={values?.sinpePhone} inputMode="tel" name="sinpe_phone" placeholder="8888 8888" required /></label>
        <label>Correo que recibe notificaciones<input defaultValue={values?.emailAddress} name="email_address" placeholder="pagos@empresa.com" required type="email" /></label>
        <label>Servidor IMAP<input defaultValue={values?.host ?? "imap.gmail.com"} name="imap_host" placeholder="imap.gmail.com" required /></label>
        <label>Puerto<input defaultValue={values?.port ?? 993} max="65535" min="1" name="imap_port" required type="number" /></label>
        <label>Seguridad<select defaultValue={String(values?.secure ?? true)} name="imap_secure"><option value="true">SSL/TLS</option><option value="false">Sin SSL</option></select></label>
        <label>Usuario IMAP<input autoComplete="username" defaultValue={values?.username} name="username" required /></label>
        <label>Contraseña de aplicación<input autoComplete="new-password" name="password" placeholder="Contraseña de aplicación" required type="password" /></label>
      </div>
      <div className="sinpe-mailbox-actions">
        <button className="save-button" disabled={pending} type="submit"><Save aria-hidden="true" size={16} />{pending ? "Comprobando..." : "Probar y guardar"}</button>
        {state.error || state.success ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null}
      </div>
    </form>
  );
}