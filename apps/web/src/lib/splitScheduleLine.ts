/**
 * Separa uma linha de horário de missa (texto livre vindo do site original,
 * ex: "Durante a Semana 3° Feira – 4° Feira – 5° Feira – 6° Feira às 19
 * horas") em um rótulo de dia ("Durante a Semana 3° Feira – ...") e o
 * restante com o horário ("às 19 horas"), para poder destacar o dia em
 * negrito/cor diferente na UI.
 *
 * Divide no primeiro " às "/" Às " precedido de espaço, preservando
 * ocorrências adicionais de "às" dentro do próprio horário (ex: múltiplos
 * horários de domingo) no campo de horário.
 */
export interface ScheduleLine {
  day: string | null;
  time: string;
  weekdayLabel?: string;
}

export function splitScheduleLine(line: string): ScheduleLine {
  const normalizedLine = line.replace(/\(\s+/g, "(");
  const weekdayMatch = normalizedLine.match(
    /^Durante\s+a\s+Semana\s+(.+?)\s+às\s+(\d+)\s+horas\s*$/i,
  );
  if (weekdayMatch) {
    const weekdays = [...weekdayMatch[1].matchAll(/(\d+)\s*[°ºª]\s*feira/gi)].map(
      ([, ordinal]) => `${ordinal}ª`,
    );

    if (weekdays.length > 0) {
      return {
        day: "Durante a semana",
        weekdayLabel: `${weekdays.join(", ")} feira`,
        time: `${weekdayMatch[2]}h`,
      };
    }
  }

  // Formato novo (dez/2026): "Dia: horário(s)", ex: "Sábado: 17h" ou
  // "Terça a sexta-feira: 19h". Checado antes do formato legado "Dia às
  // horário" porque as linhas atuais não usam mais "às".
  const colonMatch = normalizedLine.match(/^([^:]+):\s*(.+)$/);
  if (colonMatch) {
    return { day: colonMatch[1].trim(), time: colonMatch[2].trim() };
  }

  const match = normalizedLine.match(/^(.+?)\s+([Àà]s\s.+)$/);
  if (!match) {
    return { day: null, time: normalizedLine };
  }
  return { day: match[1].trim(), time: match[2].trim() };
}
