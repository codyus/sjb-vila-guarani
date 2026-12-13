import type { ReactNode } from "react";
import styles from "./mass-schedule.module.css";
import { splitScheduleLine } from "@/lib/splitScheduleLine";
import ScheduleTime from "./ScheduleTime";

interface MassScheduleProps {
  title?: string;
  description?: string;
  schedule: string[];
  children?: ReactNode;
}

export default function MassSchedule({ title, description, schedule, children }: MassScheduleProps) {
  if (schedule.length === 0) {
    return null;
  }

  return (
    <section id="horarios" className={styles.section}>
      <h2 className={styles.title}>{title || "Horário das Missas"}</h2>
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
