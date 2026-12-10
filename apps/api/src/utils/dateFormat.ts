/**
 * O scraping do site original gerou `dateText` em formato misto
 * ("25 de November de 2026" — conectores em português, mês em inglês)
 * porque o tema WordPress montava a data com Intl do servidor em locale
 * errada. Este módulo reconstrói uma data real a partir desse texto e
 * gera (a) o texto formatado 100% em português e (b) um texto relativo
 * amigável ("há 10 dias"), sempre calculado no momento da requisição.
 */

const ENGLISH_MONTHS: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
};

const PORTUGUESE_MONTHS: Record<string, number> = {
  janeiro: 0,
  fevereiro: 1,
  "março": 2,
  abril: 3,
  maio: 4,
  junho: 5,
  julho: 6,
  agosto: 7,
  setembro: 8,
  outubro: 9,
  novembro: 10,
  dezembro: 11,
};

const MONTHS = { ...ENGLISH_MONTHS, ...PORTUGUESE_MONTHS };
const LEGACY_PATTERN = /^(\d{1,2})\s+de\s+([\p{L}]+)\s+de\s+(\d{4})$/iu;

/**
 * Converte o `dateText` legado (pt/en misturado) em um Date real.
 * Retorna null se o texto não bater com o formato esperado — nesse
 * caso o texto original é preservado como fallback.
 */
export function parseLegacyDateText(dateText: string): Date | null {
  const match = dateText.trim().match(LEGACY_PATTERN);
  if (!match) return null;

  const [, dayStr, monthName, yearStr] = match;
  const month = MONTHS[monthName.toLocaleLowerCase("pt-BR")];
  if (month === undefined) return null;

  const day = Number(dayStr);
  const year = Number(yearStr);
  const date = new Date(Date.UTC(year, month, day, 12, 0, 0));
  if (Number.isNaN(date.getTime())) return null;

  // Date normaliza silenciosamente valores como "31 de fevereiro" para
  // março. Datas inválidas devem continuar sem ISO, em vez de aparecerem
  // no intervalo errado do filtro administrativo.
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month
    && date.getUTCDate() === day
    ? date
    : null;
}

const PT_BR_LONG_DATE = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const PT_BR_RELATIVE = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

const DAY_MS = 24 * 60 * 60 * 1000;

/** "há 10 dias", "ontem", "há 3 meses", "há 2 anos" etc. */
export function toRelativeText(date: Date, now: Date = new Date()): string {
  const diffDays = Math.round((date.getTime() - now.getTime()) / DAY_MS);

  if (Math.abs(diffDays) < 30) {
    return PT_BR_RELATIVE.format(diffDays, "day");
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return PT_BR_RELATIVE.format(diffMonths, "month");
  }
  const diffYears = Math.round(diffDays / 365);
  return PT_BR_RELATIVE.format(diffYears, "year");
}

/**
 * A partir do `dateText` legado, devolve `{ dateText, dateRelative,
 * dateISO }` já corrigidos. Se o texto não puder ser interpretado,
 * devolve o texto original sem versão relativa (nunca quebra a página).
 */
export function formatLegacyDate(dateText: string): {
  dateText: string;
  dateRelative: string | null;
  dateISO: string | null;
} {
  const parsed = parseLegacyDateText(dateText);
  if (!parsed) {
    return { dateText, dateRelative: null, dateISO: null };
  }
  return {
    dateText: PT_BR_LONG_DATE.format(parsed),
    dateRelative: toRelativeText(parsed),
    dateISO: parsed.toISOString(),
  };
}
