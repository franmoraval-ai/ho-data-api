export function formatArticleDate(value: string) {
  return new Intl.DateTimeFormat("es-CR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}
