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
}

export function splitScheduleLine(line: string): ScheduleLine {
  const match = line.match(/^(.+?)\s+([Àà]s\s.+)$/);
  if (!match) {
    return { day: null, time: line };
  }
  return { day: match[1].trim(), time: match[2].trim() };
}
