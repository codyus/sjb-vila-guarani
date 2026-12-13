import type { ReactNode } from "react";
import styles from "./mass-schedule.module.css";
import { splitScheduleLine } from "@/lib/splitScheduleLine";
import ScheduleTime from "./ScheduleTime";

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
