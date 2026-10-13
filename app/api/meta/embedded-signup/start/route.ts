import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import {
  createEmbeddedSignupState,
  getEmbeddedSignupCookieDomain,
} from "@/lib/meta/embedded-signup";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const membership = await getCurrentMembership();
  if (!membership || !canManageClients(membership)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const companyId = new URL(request.url).searchParams.get("company_id") ?? "";
  const appId = process.env.META_APP_ID;
  const configId = process.env.META_EMBEDDED_SIGNUP_CONFIG_ID;
  const redirectUri = process.env.META_EMBEDDED_SIGNUP_REDIRECT_URI;
  const stateSecret = process.env.META_OAUTH_STATE_SECRET;
  if (!appId || !configId || !redirectUri || !stateSecret) {
    return new Response("Meta Embedded Signup is not configured", { status: 503 });
  }

  const supabase = await createClient();
  const company = await supabase
    .from("companies")
    .select("id")
    .eq("id", companyId)
    .eq("is_internal", false)
    .maybeSingle();
  if (company.error || !company.data) {
    return new Response("Client unavailable", { status: 404 });
  }

  const nonce = randomBytes(24).toString("base64url");
  const state = createEmbeddedSignupState({
    companyId,
    userId: membership.userId,
    nonce,
    expiresAt: Date.now() + 10 * 60 * 1000,
  }, stateSecret);
  const apiVersion = process.env.WHATSAPP_API_VERSION ?? "v26.0";
  const authorizationUrl = new URL(`https://www.facebook.com/${apiVersion}/dialog/oauth`);
  authorizationUrl.searchParams.set("client_id", appId);
  authorizationUrl.searchParams.set("config_id", configId);
  authorizationUrl.searchParams.set("redirect_uri", redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("override_default_response_type", "true");
  authorizationUrl.searchParams.set("extras", JSON.stringify({
    setup: {},
    featureType: "whatsapp_business_app_onboarding",
    sessionInfoVersion: "3",
  }));
  authorizationUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizationUrl);
  const cookieDomain = getEmbeddedSignupCookieDomain(request.url, redirectUri);
  response.cookies.set("meta_signup_nonce", nonce, {
    httpOnly: true,
    maxAge: 10 * 60,
    path: "/api/meta/embedded-signup/callback",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
  return response;
}