import { NextRequest, NextResponse } from "next/server";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import {
  getApplicationOrigin,
  isPublicHostname,
} from "@/lib/hostname-routing";
import {
  encryptMetaAccessToken,
  verifyEmbeddedSignupState,
} from "@/lib/meta/embedded-signup";
import {
  discoverWhatsAppAssets,
  exchangeEmbeddedSignupCode,
} from "@/lib/meta/graph";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function clientRedirect(request: NextRequest, companyId: string, result: string) {
  const url = new URL(`/clients/${companyId}`, request.url);
  url.searchParams.set("whatsapp", result);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const hostname = request.headers.get("x-forwarded-host") ??
    request.headers.get("host");
  if (isPublicHostname(hostname)) {
    const callbackUrl = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      getApplicationOrigin(hostname, request.nextUrl.origin)
    );
    return NextResponse.redirect(callbackUrl);
  }

  const searchParams = request.nextUrl.searchParams;
  const stateValue = searchParams.get("state") ?? "";
  const stateSecret = process.env.META_OAUTH_STATE_SECRET;
  const state = stateSecret
    ? verifyEmbeddedSignupState(stateValue, stateSecret)
    : null;
  if (!state) return new Response("Invalid OAuth state", { status: 400 });

  const nonce = request.cookies.get("meta_signup_nonce")?.value;
  if (!nonce || nonce !== state.nonce) {
    return new Response("Invalid OAuth nonce", { status: 400 });
  }

  const membership = await getCurrentMembership();
  if (
    !membership ||
    !canManageClients(membership) ||
    membership.userId !== state.userId
  ) return new Response("Unauthorized", { status: 401 });

  const oauthError = searchParams.get("error");
  if (oauthError || !searchParams.get("code")) {
    const cancelled = oauthError === "access_denied" &&
      searchParams.get("error_reason") === "user_denied";
    if (!cancelled) {
      console.error("Meta OAuth returned without a code", {
        error: oauthError ?? "missing_code",
        reason: searchParams.get("error_reason"),
        code: searchParams.get("error_code"),
      });
    }
    return clientRedirect(
      request,
      state.companyId,
      cancelled ? "cancelled" : "oauth-error"
    );
  }

  const supabase = await createClient();
  const company = await supabase
    .from("companies")
    .select("id")
    .eq("id", state.companyId)
    .eq("is_internal", false)
    .maybeSingle();
  if (company.error || !company.data) {
    return new Response("Client unavailable", { status: 404 });
  }

  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET ?? process.env.WHATSAPP_APP_SECRET;
  const redirectUri = process.env.META_EMBEDDED_SIGNUP_REDIRECT_URI;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!appId || !appSecret || !redirectUri || !encryptionKey) {
    return new Response("Meta Embedded Signup is not configured", { status: 503 });
  }

  try {
    const apiVersion = process.env.WHATSAPP_API_VERSION ?? "v26.0";
    const token = await exchangeEmbeddedSignupCode({
      apiVersion,
      appId,
      appSecret,
      code: searchParams.get("code")!,
      redirectUri,
    });
    const discovery = await discoverWhatsAppAssets({
      apiVersion,
      appId,
      appSecret,
      accessToken: token.access_token,
    });
    if (!discovery.assets.length || !discovery.userId) {
      return clientRedirect(request, state.companyId, "no-assets");
    }

    const encrypted = encryptMetaAccessToken(token.access_token, encryptionKey);
    const admin = createAdminClient();
    const completion = await admin.rpc("complete_whatsapp_embedded_signup_with_user", {
      target_company_id: state.companyId,
      target_actor_id: membership.userId,
      target_wabas: discovery.assets,
      target_token_ciphertext: encrypted.ciphertext,
      target_token_iv: encrypted.iv,
      target_token_auth_tag: encrypted.authTag,
      target_token_expires_at: discovery.expiresAt,
      target_scopes: discovery.scopes,
      target_meta_user_id: discovery.userId,
    });
    if (completion.error) throw completion.error;

    const response = clientRedirect(request, state.companyId, "connected");
    response.cookies.delete("meta_signup_nonce");
    return response;
  } catch (error) {
    console.error("Meta Embedded Signup failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return clientRedirect(request, state.companyId, "error");
  }
}