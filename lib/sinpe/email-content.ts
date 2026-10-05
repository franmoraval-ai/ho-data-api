import { convert } from "html-to-text";
import type { ParsedMail } from "mailparser";

export function sinpeEmailText(mail: Pick<ParsedMail, "text" | "html">) {
  if (mail.text?.trim()) return mail.text;
  return typeof mail.html === "string"
    ? convert(mail.html, { wordwrap: false })
    : "";
}