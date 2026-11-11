"use client";

import { useActionState } from "react";
import { createBikeCustomer, updateBikeCustomer, createBikeBicycle, createBikeWorkOrder, updateBikeWorkOrder, sendBikeFindingPhoto, configureBikeReminders, type BikeActionState } from "./bike-actions";

type Customer = { id: string; full_name: string; phone: string | null; email: string | null; notes: string | null; reminders_opt_in: boolean };
type Bicycle = { id: string; customer_id: string; brand: string; model: string; category: string; frame_serial: string | null };
type Order = { id: string; bicycle_id: string; status: string; description: string; mechanic_notes: string | null; price_crc: number | null; next_maintenance_on: string | null; received_at: string };
type Reminder = { id: string; status: string; remind_on: string; bicycle_id: string };
type Service = { id: string; name: string };
type Appointment = { id: string; customer_name: string; starts_at: string };
type WhatsAppNumber = { id: string; label: string | null };
type Settings = { enabled: boolean; whatsapp_number_id: string | null; template_name: string | null; language_code: string } | null;
const empty: BikeActionState = {};
const categoryNames: Record<string,string> = {road:"Ruta",mtb:"MTB",gravel:"Gravel",urban:"Urbana",other:"Otra"};
const statusNames: Record<string,string> = {received:"Recibida",in_progress:"En proceso",ready:"Lista",delivered:"Entregada",cancelled:"Cancelada"};
function Notice({state}:{state: BikeActionState}) { return state.error || state.success ? <p role="status" className={state.error?"form-message error":"form-message"}>{state.error ?? state.success}</p> : null; }

export function BikeWorkspace({customers,bicycles,orders,reminders,services,appointments,numbers,settings,canManage,canConfigure}:{
 customers:Customer[]; bicycles:Bicycle[]; orders:Order[]; reminders:Reminder[]; services:Service[]; appointments:Appointment[]; numbers:WhatsAppNumber[]; settings:Settings; canManage:boolean; canConfigure:boolean;
}) {
 const [customerState,customerAction,customerPending]=useActionState(createBikeCustomer,empty);
 const [bicycleState,bicycleAction,bicyclePending]=useActionState(createBikeBicycle,empty);
 const [orderState,orderAction,orderPending]=useActionState(createBikeWorkOrder,empty);
 const [settingsState,settingsAction,settingsPending]=useActionState(configureBikeReminders,empty);
 const active=orders.filter(order=>order.status!=="delivered" && order.status!=="cancelled");
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Costa_Rica",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 return <div className="page-stack">
  <section className="content-panel">
   <div className="section-heading"><div><p className="eyebrow">Operación del taller</p><h2>Resumen</h2></div></div>
   <div className="booking-overview-grid">
    <div><strong>{customers.length}</strong><p>Clientes registrados</p></div>
    <div><strong>{bicycles.length}</strong><p>Bicicletas</p></div>
    <div><strong>{active.length}</strong><p>Trabajos activos</p></div>
    <div><strong>{reminders.filter(r=>r.status==="pending" && r.remind_on<=today).length}</strong><p>Recordatorios pendientes</p></div>
   </div>
  </section>
  {canManage && <section className="booking-form-grid">
   <form action={customerAction} className="content-panel hr-compact-form">
    <h2>Registrar cliente</h2>
    <label>Nombre completo<input name="full_name" maxLength={160} required /></label>
    <label>WhatsApp (506XXXXXXXX)<input name="phone" type="tel" maxLength={24} placeholder="50688888888" /></label>
    <label>Correo electrónico<input name="email" type="email" maxLength={254} /></label>
    <label>Notas<textarea name="notes" maxLength={1000} rows={2}/></label>
    <label><input type="checkbox" name="reminders_opt_in"/> El cliente autorizó expresamente recordatorios por WhatsApp</label>
    <button className="save-button" disabled={customerPending}>Crear cliente</button><Notice state={customerState}/>
   </form>
   <form action={bicycleAction} className="content-panel hr-compact-form">
    <h2>Registrar bicicleta</h2>
    <label>Cliente<select name="customer_id" required><option value="">Seleccionar cliente</option>{customers.map(c=><option value={c.id} key={c.id}>{c.full_name}{c.phone?" · "+c.phone:""}</option>)}</select></label>
    <label>Marca<input name="brand" maxLength={80} required/></label>
    <label>Modelo<input name="model" maxLength={100} required/></label>
    <label>Modalidad<select name="category">{Object.entries(categoryNames).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
    <label>Serie del cuadro (opcional)<input name="frame_serial" maxLength={100}/></label>
    <label>Observaciones<textarea name="notes" maxLength={1000} rows={2}/></label>
    <button className="save-button" disabled={bicyclePending}>Guardar bicicleta</button><Notice state={bicycleState}/>
   </form>
   <form action={orderAction} className="content-panel hr-compact-form">
    <h2>Nueva orden de trabajo</h2>
    <label>Bicicleta<select name="bicycle_id" required><option value="">Seleccionar bicicleta</option>{bicycles.map(b=><option key={b.id} value={b.id}>{b.brand} {b.model} · {customers.find(c=>c.id===b.customer_id)?.full_name ?? "Cliente"}</option>)}</select></label>
    <label>Servicio<select name="service_id"><option value="">Sin servicio asociado</option>{services.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
    <label>Cita existente<select name="appointment_id"><option value="">Sin cita asociada</option>{appointments.map(a=><option key={a.id} value={a.id}>{a.customer_name} · {new Intl.DateTimeFormat("es-CR",{timeZone:"America/Costa_Rica",dateStyle:"short",timeStyle:"short"}).format(new Date(a.starts_at))}</option>)}</select></label>
    <label>Trabajo solicitado<textarea name="description" maxLength={2000} minLength={3} required/></label>
    <label>Observaciones del mecánico<textarea name="mechanic_notes" maxLength={2000}/></label>
    <label>Próxima revisión sugerida<input name="next_maintenance_on" type="date" min={today}/></label>
    <button className="save-button" disabled={orderPending}>Crear orden</button><Notice state={orderState}/>
   </form>
  </section>}
  <section className="content-panel">
   <h2>Órdenes de trabajo e historial</h2>
   {orders.length===0?<p>Sin trabajos registrados. Agregá la primera orden.</p>:<div className="hr-record-list">{orders.map(order=><OrderRow key={order.id} order={order} bicycle={bicycles.find(b=>b.id===order.bicycle_id)} customer={customers.find(c=>c.id===bicycles.find(b=>b.id===order.bicycle_id)?.customer_id)} canManage={canManage} today={today}/>)}</div>}
  </section>
  <section className="content-panel">
   <h2>Expedientes de clientes y bicicletas</h2>
   {customers.length===0?<p>Registrá el primer cliente para comenzar.</p>:customers.map(customer=><CustomerRow key={customer.id} customer={customer} bicycles={bicycles.filter(b=>b.customer_id===customer.id)} orders={orders} canManage={canManage}/>)}
  </section>
  <section className="content-panel">
   <h2>Recordatorios de mantenimiento</h2>
   <p>Los recordatorios se generan al marcar una orden como entregada y definir una fecha futura. Para enviar mensajes, se requiere consentimiento y una plantilla aprobada por Meta.</p>
   {reminders.length===0?<p>Aún no hay recordatorios programados.</p>:<div className="hr-record-list">{reminders.map(r=><div key={r.id} className="hr-record"><strong>{bicycles.find(b=>b.id===r.bicycle_id)?.brand} {bicycles.find(b=>b.id===r.bicycle_id)?.model}</strong><span>{r.remind_on} · {r.status}</span></div>)}</div>}
  </section>
  {canConfigure&&<section className="content-panel">
   <h2>Configuración de avisos automáticos</h2>
   <form className="hr-compact-form" action={settingsAction}>
    <label><input type="checkbox" name="enabled" defaultChecked={settings?.enabled??false}/> Habilitar envíos automáticos</label>
    <label>Número del taller<select name="whatsapp_number_id" defaultValue={settings?.whatsapp_number_id??""}><option value="">Seleccionar número</option>{numbers.map(n=><option key={n.id} value={n.id}>{n.label??"WhatsApp"}</option>)}</select></label>
    <label>Nombre exacto de plantilla Meta aprobada<input name="template_name" defaultValue={settings?.template_name??""} maxLength={512}/></label>
    <label>Idioma de la plantilla<input name="language_code" defaultValue={settings?.language_code??"es"} maxLength={8}/></label>
    <button className="save-button" disabled={settingsPending}>Guardar configuración</button><Notice state={settingsState}/>
   </form>
  </section>}
 </div>;
}
function OrderRow({order,bicycle,customer,canManage,today}:{order:Order;bicycle:Bicycle|undefined;customer:Customer|undefined;canManage:boolean;today:string}){
 const [state,action,pending]=useActionState(updateBikeWorkOrder,empty);
 const [findingState,findingAction,findingPending]=useActionState(sendBikeFindingPhoto,empty);
 return <>
  <form action={action} className="hr-record">
   <input type="hidden" name="order_id" value={order.id}/>
   <div><strong>{bicycle?.brand} {bicycle?.model}</strong><span>{customer?.full_name??"Cliente"} · {order.description}</span></div>
   <label>Estado<select name="status" defaultValue={order.status} disabled={!canManage}>{Object.entries(statusNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label>Mano de obra y total (CRC)<input name="price_crc" type="number" min={0} step="0.01" defaultValue={order.price_crc??""} disabled={!canManage}/></label>
   <label>Próximo mantenimiento<input name="next_maintenance_on" type="date" min={today} defaultValue={order.next_maintenance_on??""} disabled={!canManage}/></label>
   <label>Notas<textarea name="mechanic_notes" maxLength={2000} defaultValue={order.mechanic_notes??""} disabled={!canManage}/></label>
   {canManage&&<button disabled={pending} className="save-button">Actualizar orden</button>}<Notice state={state}/>
  </form>
  {canManage&&<form action={findingAction} className="hr-compact-form">
   <input type="hidden" name="order_id" value={order.id}/>
   <h3>Hallazgos para cliente</h3>
   <label>Foto del hallazgo<input name="finding_photo" type="file" accept="image/*" required /></label>
   <label>Comentario (opcional)<textarea name="finding_note" maxLength={500} rows={2} placeholder="Ej. encontramos desgaste de cadena y se recomienda reemplazo" /></label>
   <button disabled={findingPending} className="save-button">Enviar foto por WhatsApp</button>
   <Notice state={findingState}/>
  </form>}
 </>;
}
function CustomerRow({customer,bicycles,orders,canManage}:{customer:Customer;bicycles:Bicycle[];orders:Order[];canManage:boolean}){
 const [state,action,pending]=useActionState(updateBikeCustomer,empty);
 return <details className="hr-record"><summary><strong>{customer.full_name}</strong> · {customer.phone??"Sin teléfono"} · {bicycles.length} bicicletas</summary>
  <ul>{bicycles.map(b=><li key={b.id}>{b.brand} {b.model} ({categoryNames[b.category]??b.category}) — {orders.filter(o=>o.bicycle_id===b.id).length} trabajos</li>)}</ul>
  {canManage&&<form action={action} className="hr-compact-form">
   <input type="hidden" name="customer_id" value={customer.id}/>
   <label>Nombre<input name="full_name" defaultValue={customer.full_name} required maxLength={160}/></label>
   <label>WhatsApp<input name="phone" defaultValue={customer.phone??""} maxLength={24}/></label>
   <label>Correo<input name="email" type="email" defaultValue={customer.email??""} maxLength={254}/></label>
   <label>Notas<textarea name="notes" defaultValue={customer.notes??""} maxLength={1000}/></label>
   <label><input name="reminders_opt_in" type="checkbox" defaultChecked={customer.reminders_opt_in}/> Autorización explícita para recordatorios</label>
   <button disabled={pending} className="save-button">Guardar expediente</button><Notice state={state}/>
  </form>}
 </details>;
}
