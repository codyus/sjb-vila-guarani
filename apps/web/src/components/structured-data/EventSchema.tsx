import { MenuData } from "@/lib/types";
import { mediaUrl } from "@/lib/media";

import { siteUrl, canonicalUrl } from "@/lib/seo";
import { massScheduleToEvents } from "@/lib/massScheduleToEvents";

/**
 * Marca os horários de missa (`HorarioMissas.schedule`, mesmo array exibido
 * por `MassSchedule` na página /missa-presencial) como eventos recorrentes
 * `Event` em JSON-LD. Os dias/horários vêm exatamente do conteúdo real
 * editado no admin (ver apps/api/src/services/scheduleHtml.ts) — nada aqui
 * é inventado, apenas traduzido para o vocabulário do schema.org
 * (`massScheduleToEvents`). Linhas sem dia/horário reconhecível (texto
 * livre demais para extrair com segurança) são descartadas em vez de
 * geradas com dados aproximados.
 */
export default function EventSchema({
  schedule,
  menu,
  pathname,
}: {
  schedule: string[];
  menu: MenuData;
  pathname: string;
}) {
  const events = massScheduleToEvents(schedule);

  if (events.length === 0) {
    return null;
  }

  const location = {
    "@type": "Place",
    "name": "Paróquia São João Batista da Vila Guarani",
    "address": menu.topBar.address,
  };

  const organizer = {
    "@type": "Organization",
    "name": "Paróquia São João Batista da Vila Guarani",
    "url": siteUrl,
    "logo": mediaUrl("site/logo-sjb-header.jpg"),
  };

  const schema = {
    "@context": "https://schema.org",
    "@graph": events.map((event) => ({
      "@type": "Event",
      "name": event.name,
      "description": event.description,
      "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
      "eventStatus": "https://schema.org/EventScheduled",
      "mainEntityOfPage": canonicalUrl(pathname),
      "location": location,
      "organizer": organizer,
      "eventSchedule": {
        "@type": "Schedule",
        "scheduleTimezone": "America/Sao_Paulo",
        "repeatFrequency": "P1W",
        "byDay": event.dayOfWeek,
        "startTime": event.startTime,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
