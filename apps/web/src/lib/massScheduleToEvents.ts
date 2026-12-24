import { splitScheduleLine } from "./splitScheduleLine";

/**
 * Converte as linhas de `HorarioMissas.schedule` (mesmo array de texto livre
 * usado pelo componente `MassSchedule` em apps/web/src/components/mass-schedule,
 * vindo do admin/API — ver apps/api/src/services/scheduleHtml.ts) em eventos
 * recorrentes para o `EventSchema` (JSON-LD). Não inventa dia/horário: só
 * traduz o texto já exibido na página para o vocabulário do schema.org,
 * reaproveitando o mesmo parser (`splitScheduleLine`) usado pela UI.
 */
export interface MassScheduleEvent {
  /** Nome do evento (ex: "Missa — Aos Sábado"). */
  name: string;
  /** Texto original da linha, usado como descrição (conteúdo real, não inventado). */
  description: string;
  /** Dias da semana no vocabulário schema.org (ex: "https://schema.org/Saturday"). */
  dayOfWeek: string[];
  /** Primeiro horário encontrado na linha, no formato "HH:MM:SS". */
  startTime: string | null;
}

const DAY_OF_WEEK_BASE = "https://schema.org/";

const WEEKDAY_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const ORDINAL_TO_DAY: Record<string, string> = {
  "2": "Monday",
  "3": "Tuesday",
  "4": "Wednesday",
  "5": "Thursday",
  "6": "Friday",
  "7": "Saturday",
};

const KEYWORD_TO_DAY: Array<{ pattern: RegExp; day: string }> = [
  { pattern: /domingo/i, day: "Sunday" },
  { pattern: /s[áa]bado/i, day: "Saturday" },
  { pattern: /segunda/i, day: "Monday" },
  { pattern: /ter[çc]a/i, day: "Tuesday" },
  { pattern: /quarta/i, day: "Wednesday" },
  { pattern: /quinta/i, day: "Thursday" },
  { pattern: /sexta/i, day: "Friday" },
];

function extractOrdinalDays(text: string): string[] {
  const days: string[] = [];
  const ordinalRegex = /(\d)\s*[°ºª]\s*feiras?/gi;
  let match: RegExpExecArray | null;
  while ((match = ordinalRegex.exec(text)) !== null) {
    const day = ORDINAL_TO_DAY[match[1]];
    if (day && !days.includes(day)) {
      days.push(day);
    }
  }
  return days;
}

function extractKeywordDays(text: string): string[] {
  const days: string[] = [];
  for (const { pattern, day } of KEYWORD_TO_DAY) {
    if (pattern.test(text) && !days.includes(day)) {
      days.push(day);
    }
  }
  return days;
}

/**
 * Reconhece intervalos escritos por extenso, ex: "Terça a sexta-feira"
 * (issue #144 — antes o conteúdo listava cada dia com ordinal "3° Feira –
 * 4° Feira – ...", capturado por `extractOrdinalDays`; o texto novo só
 * cita o primeiro e o último dia do intervalo). Sem isso, dias no meio do
 * intervalo (quarta e quinta, no exemplo) ficariam de fora dos dados
 * estruturados do evento.
 */
function extractWeekdayRange(text: string): string[] {
  const dayAlternation = KEYWORD_TO_DAY.map(({ pattern }) => pattern.source).join("|");
  const rangeRegex = new RegExp(
    `(${dayAlternation})[^a-zà-ú]+a[^a-zà-ú]+(${dayAlternation})`,
    "i",
  );
  const rangeMatch = text.match(rangeRegex);
  if (!rangeMatch) {
    return [];
  }
  const startDay = KEYWORD_TO_DAY.find(({ pattern }) => pattern.test(rangeMatch[1]))?.day;
  const endDay = KEYWORD_TO_DAY.find(({ pattern }) => pattern.test(rangeMatch[2]))?.day;
  if (!startDay || !endDay) {
    return [];
  }
  const startIndex = WEEKDAY_ORDER.indexOf(startDay);
  const endIndex = WEEKDAY_ORDER.indexOf(endDay);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    return [];
  }
  return WEEKDAY_ORDER.slice(startIndex, endIndex + 1);
}

/**
 * Deriva os dias da semana (schema.org) a partir da linha original completa
 * (não apenas do rótulo de dia já separado pela UI), porque o padrão
 * "Durante a Semana 3° Feira – 4° Feira ..." só tem os ordinais "N° Feira"
 * no texto bruto — o `weekdayLabel` da UI já vem reformatado ("3ª, 4ª
 * feira") e perderia o ordinal de cada dia individual.
 */
function resolveDayOfWeek(rawLine: string): string[] {
  const rangeDays = extractWeekdayRange(rawLine);
  if (rangeDays.length > 0) {
    return rangeDays.map((day) => `${DAY_OF_WEEK_BASE}${day}`);
  }
  const ordinalDays = extractOrdinalDays(rawLine);
  if (ordinalDays.length > 0) {
    return ordinalDays.map((day) => `${DAY_OF_WEEK_BASE}${day}`);
  }
  const keywordDays = extractKeywordDays(rawLine);
  return keywordDays.map((day) => `${DAY_OF_WEEK_BASE}${day}`);
}

/** Extrai o primeiro horário ("HH:MM:SS") presente no texto, sem inventar valores. */
function extractStartTime(text: string): string | null {
  const shortMatch = text.match(/(\d{1,2})\s*h\s*(\d{2})?/i);
  if (shortMatch) {
    const minutes = shortMatch[2] ? shortMatch[2].padStart(2, "0") : "00";
    return `${shortMatch[1].padStart(2, "0")}:${minutes}:00`;
  }
  const longMatch = text.match(/(\d{1,2})\s+horas(?:\s+e\s+(\d{1,2})\s+min)?/i);
  if (longMatch) {
    const minutes = longMatch[2] ? longMatch[2].padStart(2, "0") : "00";
    return `${longMatch[1].padStart(2, "0")}:${minutes}:00`;
  }
  return null;
}

export function massScheduleToEvents(schedule: string[]): MassScheduleEvent[] {
  return schedule
    .map((line) => {
      const { day, time } = splitScheduleLine(line);
      const dayLabel = day ?? "";
      const dayOfWeek = resolveDayOfWeek(line);
      const startTime = extractStartTime(time);
      const isAdoracao = /adora[çc][ãa]o/i.test(line);
      const name = isAdoracao
        ? `Adoração ao Santíssimo${dayLabel ? ` — ${dayLabel}` : ""}`
        : `Missa${dayLabel ? ` — ${dayLabel}` : ""}`;

      return {
        name,
        description: line,
        dayOfWeek,
        startTime,
      };
    })
    .filter((event) => event.dayOfWeek.length > 0 && event.startTime !== null);
}
