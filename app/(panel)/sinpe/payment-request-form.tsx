"use client";

import { Plus } from "lucide-react";
import { useActionState } from "react";

import { createSinpePaymentRequest, type SinpeRequestActionState } from "./actions";

type AccountOption = { id: string; bank: string; sinpePhone: string };
const initialState: SinpeRequestActionState = {};

export function PaymentRequestForm({ accounts }: { accounts: AccountOption[] }) {
  const [state, action, pending] = useActionState(createSinpePaymentRequest, initialState);

  return (
    <form action={action} className="content-panel sinpe-request-form">
      <div className="section-heading"><div><p className="eyebrow">Nuevo cobro</p><h2>Crear solicitud</h2></div><Plus aria-hidden="true" size={21} /></div>
      <div className="sinpe-request-fields">
        <label>Cuenta<select name="account_id" required><option value="">Seleccionar</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.bank} · {account.sinpePhone}</option>)}</select></label>
        <label>Monto (CRC)<input inputMode="decimal" min="1" name="amount" placeholder="12500" required step="0.01" type="number" /></label>
        <label>Nombre del pagador<input maxLength={500} name="payer_name" placeholder="Opcional" /></label>
        <label>Teléfono del pagador<input inputMode="tel" maxLength={50} name="payer_phone" placeholder="Opcional" /></label>
      </div>
      <div className="sinpe-mailbox-actions">
        <button className="save-button" disabled={pending || !accounts.length} type="submit"><Plus aria-hidden="true" size={16} />{pending ? "Creando..." : "Crear solicitud"}</button>
        {state.error || state.success ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null}
      </div>
    </form>
  );
}