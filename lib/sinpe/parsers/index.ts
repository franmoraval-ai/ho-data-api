import { parseGenericSinpeEmail } from "./generic.ts";
import { parsePopularSinpeEmail } from "./popular.ts";
import type { SinpeEmailContent, SinpeParsedEvent, SinpeParser } from "./types.ts";

const bankParsers: Partial<Record<string, SinpeParser>> = {
  popular: parsePopularSinpeEmail,
  "banco popular": parsePopularSinpeEmail,
};

export function parseSinpeEmail(
  email: SinpeEmailContent,
  bank: string | null = null
): SinpeParsedEvent {
  return (bank && bankParsers[bank.toLowerCase()] || parseGenericSinpeEmail)(email);
}

export type { SinpeEmailContent, SinpeParsedEvent, SinpeParser } from "./types.ts";
