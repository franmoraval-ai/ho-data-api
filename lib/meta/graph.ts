type GraphError = { error?: { message?: string } };

export type WhatsAppAsset = {
  id: string;
  name: string | null;
  phones: Array<{
    id: string;
    display_phone_number: string | null;
    verified_name: string | null;
  }>;
};

async function graphRequest<T>(url: URL, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const result = await response.json() as T & GraphError;
  if (!response.ok || result.error) {
    throw new Error(result.error?.message ?? "Meta Graph request failed");
  }
  return result;
}

export async function exchangeEmbeddedSignupCode({
  apiVersion,
  appId,
  appSecret,
  code,
  redirectUri,
}: {
  apiVersion: string;
  appId: string;
  appSecret: string;
  code: string;
  redirectUri: string;
}) {
  const url = new URL(`https://graph.facebook.com/${apiVersion}/oauth/access_token`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", appSecret);
  url.searchParams.set("code", code);
  url.searchParams.set("redirect_uri", redirectUri);
  return graphRequest<{ access_token: string; expires_in?: number }>(url);
}

export async function discoverWhatsAppAssets({
  apiVersion,
  appId,
  appSecret,
  accessToken,
}: {
  apiVersion: string;
  appId: string;
  appSecret: string;
  accessToken: string;
}) {
  const debugUrl = new URL(`https://graph.facebook.com/${apiVersion}/debug_token`);
  debugUrl.searchParams.set("input_token", accessToken);
  debugUrl.searchParams.set("access_token", `${appId}|${appSecret}`);
  const debug = await graphRequest<{
    data: {
      user_id?: string;
      expires_at?: number;
      scopes?: string[];
      granular_scopes?: Array<{ scope: string; target_ids?: string[] }>;
    };
  }>(debugUrl);
  const granularScopes = debug.data.granular_scopes ?? [];
  const wabaIds = [...new Set(
    granularScopes
      .filter((entry) => entry.scope.startsWith("whatsapp_business_"))
      .flatMap((entry) => entry.target_ids ?? [])
  )];

  const assets = await Promise.all(wabaIds.map(async (wabaId): Promise<WhatsAppAsset> => {
    const detailsUrl = new URL(`https://graph.facebook.com/${apiVersion}/${wabaId}`);
    detailsUrl.searchParams.set("fields", "id,name");
    detailsUrl.searchParams.set("access_token", accessToken);
    const details = await graphRequest<{ id: string; name?: string }>(detailsUrl);

    const phonesUrl = new URL(`https://graph.facebook.com/${apiVersion}/${wabaId}/phone_numbers`);
    phonesUrl.searchParams.set("fields", "id,display_phone_number,verified_name");
    phonesUrl.searchParams.set("access_token", accessToken);
    const phones = await graphRequest<{
      data?: Array<{ id: string; display_phone_number?: string; verified_name?: string }>;
    }>(phonesUrl);

    const subscriptionUrl = new URL(`https://graph.facebook.com/${apiVersion}/${wabaId}/subscribed_apps`);
    subscriptionUrl.searchParams.set("access_token", accessToken);
    await graphRequest<{ success: boolean }>(subscriptionUrl, { method: "POST" });

    return {
      id: details.id,
      name: details.name ?? null,
      phones: (phones.data ?? []).map((phone) => ({
        id: phone.id,
        display_phone_number: phone.display_phone_number ?? null,
        verified_name: phone.verified_name ?? null,
      })),
    };
  }));

  return {
    assets,
    userId: debug.data.user_id ?? null,
    expiresAt: debug.data.expires_at
      ? new Date(debug.data.expires_at * 1000).toISOString()
      : null,
    scopes: debug.data.scopes ?? granularScopes.map((entry) => entry.scope),
  };
}