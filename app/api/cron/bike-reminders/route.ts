import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { hasValidSinpeCronAuthorization } from "@/lib/sinpe/authorization";

export const runtime="nodejs";
export const maxDuration=60;

// Ejecución externa con Authorization: Bearer CRON_SECRET.
// No se programa automáticamente: confirmar plantilla, consentimiento y número primero.
export async function GET(request:NextRequest) {
 if(!hasValidSinpeCronAuthorization(request.headers.get("authorization"))) return new Response("Unauthorized",{status:401});
 const db=createAdminClient();
 const {data:claims,error:claimError}=await db.rpc("claim_bike_reminders",{target_limit:10});
 if(claimError) return Response.json({error:"No se pudieron reservar recordatorios"},{status:500});
 let sent=0, failed=0, review=0;
 for(const claim of claims??[]) {
  const {data:reminder}=await db.from("bike_reminders")
   .select("id,company_id,bicycle_id,work_order_id")
   .eq("company_id",claim.company_id).eq("id",claim.id).eq("status","processing").maybeSingle();
  if(!reminder)continue;
  let errorCode="manual_review_required";
  try {
   const [{data:order},{data:bike},{data:settings}]=await Promise.all([
    db.from("bike_work_orders").select("status,bicycle_id").eq("company_id",reminder.company_id).eq("id",reminder.work_order_id).maybeSingle(),
    db.from("bike_bicycles").select("customer_id").eq("company_id",reminder.company_id).eq("id",reminder.bicycle_id).maybeSingle(),
    db.from("bike_reminder_settings").select("enabled,whatsapp_number_id,template_name,language_code").eq("company_id",reminder.company_id).maybeSingle(),
   ]);
   const {data:customer}=bike?await db.from("bike_customers").select("phone,reminders_opt_in,reminders_consented_at").eq("company_id",reminder.company_id).eq("id",bike.customer_id).maybeSingle():{data:null};
   if(order?.status!=="delivered"||order.bicycle_id!==reminder.bicycle_id||!settings?.enabled||!customer?.reminders_opt_in||!customer.reminders_consented_at||!customer.phone||!settings.whatsapp_number_id||!settings.template_name) {
    errorCode="no_longer_eligible";
    await db.from("bike_reminders").update({status:"cancelled",last_error:errorCode,updated_at:new Date().toISOString()}).eq("id",reminder.id).eq("company_id",reminder.company_id).eq("status","processing");
    continue;
   }
   const {data:number}=await db.from("whatsapp_numbers").select("phone_number_id,waba_id,active,mode").eq("company_id",reminder.company_id).eq("id",settings.whatsapp_number_id).maybeSingle();
   if(!number?.active||number.mode!=="commercial"||!number.waba_id){errorCode="number_not_connected";throw new Error(errorCode);}
   const url=process.env.SUPABASE_URL??process.env.NEXT_PUBLIC_SUPABASE_URL;
   const key=process.env.SUPABASE_SECRET_KEY;
   const encryptionKey=process.env.META_TOKEN_ENCRYPTION_KEY;
   if(!url||!key||!encryptionKey){errorCode="integration_not_configured";throw new Error(errorCode);}
   const token=await getMetaIntegrationAccessToken({
    companyId:reminder.company_id,wabaId:number.waba_id,encryptionKey,
    supabaseUrl:url,headers:{apikey:key,Authorization:`Bearer ${key}`},
   });
   if(!token){errorCode="integration_token_unavailable";throw new Error(errorCode);}
   // Plantilla aprobada sin parámetros para evitar exponer nombres o datos.
   // El administrador debe configurar una plantilla estática válida.
   const response=await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION??"v26.0"}/${number.phone_number_id}/messages`,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},
    body:JSON.stringify({messaging_product:"whatsapp",to:customer.phone,type:"template",
     template:{name:settings.template_name,language:{code:settings.language_code}}}),
   });
   if(!response.ok){errorCode=`meta_status_${response.status}`;throw new Error(errorCode);}
   const payload=await response.json() as {messages?:Array<{id?:string}>};
   if(!payload.messages?.[0]?.id){errorCode="meta_delivery_unconfirmed";throw new Error(errorCode);}
   await db.from("bike_reminders").update({status:"sent",whatsapp_message_id:payload.messages[0].id,sent_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()}).eq("company_id",reminder.company_id).eq("id",reminder.id).eq("status","processing");
   sent++;
  } catch {
   // Ante un error después del intento, NO reintentar automáticamente:
   // Meta pudo haber recibido el mensaje aunque la respuesta se perdiera.
   await db.from("bike_reminders").update({status:"failed",last_error:errorCode,updated_at:new Date().toISOString()}).eq("company_id",reminder.company_id).eq("id",reminder.id).eq("status","processing");
   failed++;review++;
  }
 }
 return Response.json({claimed:(claims??[]).length,sent,failed,manual_review:review});
}
