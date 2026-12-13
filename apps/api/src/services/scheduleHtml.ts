/**
 * Converte o HTML editado no admin (grupo "Horários das missas" da página
 * Missa Presencial, rota /admin/missa-presencial) para o mesmo formato de
 * linhas de texto puro que `HorarioMissas.schedule` sempre teve
 * (ex: "Aos Sábado às 17 horas"), usado pelos boxes de `MassSchedule`
 * (apps/web/src/components/mass-schedule) via `splitScheduleLine`.
 *
 * Isso existe porque, antes desta correção, a home e a página pública de
 * missa presencial liam sempre o horário estático legado
 * (data/extracted.json via getHome().horarioMissas), nunca o conteúdo
 * salvo pelo admin — então editar o horário de domingo no admin não
 * refletia no site. Esta função é o elo que faltava, mantendo os boxes
 * (CSS/estrutura) exatamente como estão hoje.
 */

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Reconstrói a linha "Durante a Semana N° Feira – N° Feira – ... às H
 * horas" a partir do texto livre do admin (ex: "3ª, 4ª, 5ª e 6ª Feira às
 * 19 horas"), repetindo "Feira" após cada ordinal — é esse formato exato
 * que `splitScheduleLine` espera para extrair todos os dias da semana
 * (ver regex `/(\d+)\s*[°ºª]\s*feira/gi`). Sem essa normalização, variações
 * de pontuação do texto livre do admin fariam o box perder dias da lista.
 */
function rebuildDuranteASemanaLine(restText: string): string | null {
  const ordinals: string[] = [];
  const ordinalRegex = /(\d+)\s*[°ºª]/g;
  let ordinalMatch: RegExpExecArray | null;
  while ((ordinalMatch = ordinalRegex.exec(restText)) !== null) {
    ordinals.push(ordinalMatch[1]);
  }
  const hourMatch = restText.match(/às\s+(\d+)\s*(?:h(?:oras)?)?/i);
  if (ordinals.length === 0 || !hourMatch) {
    return null;
  }
  const weekdays = ordinals.map((n) => `${n}° Feira`).join(" – ");
  return `Durante a Semana ${weekdays} às ${hourMatch[1]} horas`;
}

/**
 * Converte o `contentHtml` de um grupo do admin (parágrafos `<p>` com um
 * `<b>` inicial identificando o dia) em um array de linhas de horário.
 */
export function htmlToScheduleLines(html: string): string[] {
  if (!html) {
    return [];
  }
  const paragraphs = html.match(/<p[^>]*>[\s\S]*?<\/p>/gi) ?? [];
  return paragraphs
    .map((p) => {
      const inner = p.replace(/^<p[^>]*>/i, "").replace(/<\/p>$/i, "");
      const boldMatch = inner.match(/<b>([\s\S]*?)<\/b>/i);
      const day = boldMatch ? stripTags(boldMatch[1]) : "";
      const rest = boldMatch ? inner.slice(boldMatch.index! + boldMatch[0].length) : inner;
      const restText = stripTags(rest);

      if (day.toLowerCase().startsWith("durante a semana")) {
        const rebuilt = rebuildDuranteASemanaLine(restText);
        if (rebuilt) {
          return rebuilt;
        }
      }

      if (!day) {
        return restText;
      }
      return restText ? `${day} ${restText}`.trim() : day;
    })
    .filter((line) => line.length > 0);
}
