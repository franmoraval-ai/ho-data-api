import { decryptMetaAccessToken } from "./embedded-signup";

type IntegrationTokenOptions = {
  companyId: string;
  encryptionKey: string;
  headers: Record<string, string>;
  supabaseUrl: string;
  wabaId: string;
};

type IntegrationTokenRow = {
  token_ciphertext?: string;
  token_iv?: string;
  token_auth_tag?: string;
  token_expires_at?: string | null;
};

export async function getMetaIntegrationAccessToken({
  companyId,
  encryptionKey,
  headers,
  supabaseUrl,
  wabaId,
}: IntegrationTokenOptions) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/whatsapp_business_integrations` +
      `?company_id=eq.${encodeURIComponent(companyId)}` +
      `&waba_id=eq.${encodeURIComponent(wabaId)}` +
      `&active=eq.true` +
      `&select=token_ciphertext,token_iv,token_auth_tag,token_expires_at` +
      `&limit=1`,
    { headers }
  );
  if (!response.ok) return null;

  const integration = ((await response.json()) as IntegrationTokenRow[])?.[0];
  if (
    !integration?.token_ciphertext ||
    !integration.token_iv ||
    !integration.token_auth_tag ||
    (integration.token_expires_at && new Date(integration.token_expires_at) <= new Date())
  ) {
    return null;
  }

  try {
    return decryptMetaAccessToken({
      ciphertext: integration.token_ciphertext,
      iv: integration.token_iv,
      authTag: integration.token_auth_tag,
    }, encryptionKey);
  } catch {
    return null;
  }
}