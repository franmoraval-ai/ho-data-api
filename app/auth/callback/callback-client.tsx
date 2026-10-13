"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function AuthCallbackClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    async function completeAuthFlow() {
      const hash = new URLSearchParams(globalThis.location.hash.slice(1));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      const code = searchParams.get("code");
      const flow = searchParams.get("flow") === "invite" ? "invite" : "recovery";
      const result = accessToken && refreshToken
        ? await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        : code
          ? await supabase.auth.exchangeCodeForSession(code)
          : { error: new Error("missing_recovery_credentials") };

      if (result.error) {
        setError(true);
        return;
      }
      router.replace(`/reset-password?flow=${flow}`);
    }

    void completeAuthFlow();
  }, [router, searchParams]);

  if (error) return <p className="form-error">El enlace expiró o ya fue utilizado.</p>;
  return <p className="form-success"><LoaderCircle aria-hidden="true" className="spin" size={16} />Validando enlace...</p>;
}