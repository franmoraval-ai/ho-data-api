"use client";

import { useEffect } from "react";

import { trackEvent, type AnalyticsEventName } from "@/lib/site/analytics";

export function PageEvent({ name, params }: { name: AnalyticsEventName; params?: Record<string, string> }) {
  const serialized = JSON.stringify(params ?? {});

  useEffect(() => {
    trackEvent(name, JSON.parse(serialized));
  }, [name, serialized]);

  return null;
}
