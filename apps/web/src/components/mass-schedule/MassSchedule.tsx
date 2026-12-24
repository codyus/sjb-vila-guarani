import type { ReactNode } from "react";
import styles from "./mass-schedule.module.css";
import { splitScheduleLine } from "@/lib/splitScheduleLine";
import ScheduleTime from "./ScheduleTime";

// Linhas de `schedule` com este texto exato (sem horário) são cabeçalhos de
// grupo, não um card de dia/horário — convenção definida no admin a partir
// de dez/2026 (issue #144): um parágrafo com apenas um <b>título</b> em
// negrito, sem texto depois, vira uma dessas linhas (ver
// `htmlToScheduleLines` em apps/api/src/services/scheduleHtml.ts).
const GROUP_HEADERS = new Set(["Durante a semana", "Finais de semana"]);

interface MassScheduleProps {
  title?: string;
  description?: string;
  schedule: string[];
  children?: ReactNode;
  /**
   * Nível do heading do título da seção. A home já tem seu próprio H1 (ver
   * PageHero em HomeView), então aqui o título deve ser H2. Já a página
   * dedicada de Missa Presencial usa este componente como heading principal
   * da página, então precisa de H1 (ver MissaPresencialView). Default "h2"
   * para manter o comportamento atual em quem não passar a prop.
   */
  headingLevel?: "h1" | "h2";
}

export default function MassSchedule({
  title,
  description,
  schedule,
  children,
  headingLevel = "h2",
}: MassScheduleProps) {
  if (schedule.length === 0) {
    return null;
  }

  const Heading = headingLevel;

  return (
    <section id="horarios" className={styles.section}>
      <Heading className={styles.title}>{title || "Horário das Missas"}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      <div className={styles.grid}>
        {schedule.map((line, index) => {
          const trimmedLine = line.trim();
          if (GROUP_HEADERS.has(trimmedLine)) {
            return (
              <h3 className={styles.groupHeader} key={index}>
                {trimmedLine}
              </h3>
            );
          }
          const { day, time, weekdayLabel } = splitScheduleLine(line);
          return (
            <div className={styles.card} key={index}>
              {day && <p className={styles.day}>{day}</p>}
              {weekdayLabel && <p className={styles.weekdayLabel}>{weekdayLabel}</p>}
              <p className={styles.time}>
                <ScheduleTime time={time} />
              </p>
            </div>
          );
        })}
      </div>
      {children}
    </section>
  );
}
