import type { ReactNode } from "react";
import styles from "./mass-schedule.module.css";
import { splitScheduleLine } from "@/lib/splitScheduleLine";
import ScheduleTime from "./ScheduleTime";

// Linhas de `schedule` com este texto exato (sem horário) são cabeçalhos de
// grupo, não um card de dia/horário — convenção definida no admin a partir
// de dez/2026 (issue #144): um parágrafo com apenas um <b>título</b> em
// negrito, sem texto depois, vira uma dessas linhas (ver
// `htmlToScheduleLines` em apps/api/src/services/scheduleHtml.ts).
const GROUP_HEADERS = ["Durante a semana", "Finais de semana"];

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

interface ScheduleCard {
  day: string | null;
  time: string;
  weekdayLabel?: string;
}

interface ScheduleGroup {
  header: string;
  cards: ScheduleCard[];
}

/** Agrupa as linhas por cabeçalho ("Durante a semana" / "Finais de semana"). */
function groupSchedule(schedule: string[]): ScheduleGroup[] {
  const groups: ScheduleGroup[] = [];
  let current: ScheduleGroup | null = null;

  for (const line of schedule) {
    const trimmedLine = line.trim();
    if (GROUP_HEADERS.includes(trimmedLine)) {
      current = { header: trimmedLine, cards: [] };
      groups.push(current);
      continue;
    }
    const parsed = splitScheduleLine(line);
    if (!current) {
      current = { header: "", cards: [] };
      groups.push(current);
    }
    current.cards.push(parsed);
  }

  return groups;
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
  const groups = groupSchedule(schedule);

  return (
    <section id="horarios" className={styles.section}>
      <Heading className={styles.title}>{title || "Horário das Missas"}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      <div className={styles.columns}>
        {groups.map((group, groupIndex) => (
          <div className={styles.scheduleColumn} key={groupIndex}>
            {group.header && <h3 className={styles.groupHeader}>{group.header}</h3>}
            <div className={styles.grid}>
              {group.cards.map(({ day, time, weekdayLabel }, cardIndex) => (
                <div className={styles.card} key={cardIndex}>
                  <div className={styles.cardHeader}>
                    <span className={styles.cardIcon} aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3a1 1 0 0 1 1 1v.1a6 6 0 0 1 5 5.9v3l1.3 2.6a1 1 0 0 1-.9 1.4H5.6a1 1 0 0 1-.9-1.4L6 13v-3a6 6 0 0 1 5-5.9V4a1 1 0 0 1 1-1z" />
                        <path d="M9 19a3 3 0 0 0 6 0" />
                      </svg>
                    </span>
                    {day && <p className={styles.day}>{day}</p>}
                    {!day && weekdayLabel && <p className={styles.weekdayLabel}>{weekdayLabel}</p>}
                  </div>
                  <div className={styles.cardBody}>
                    {day && weekdayLabel && <p className={styles.weekdayLabel}>{weekdayLabel}</p>}
                    <p className={styles.time}>
                      <ScheduleTime time={time} />
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {children}
    </section>
  );
}
