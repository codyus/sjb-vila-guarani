import styles from "./mass-schedule.module.css";

interface MassScheduleProps {
  title?: string;
  schedule: string[];
}

export default function MassSchedule({ title, schedule }: MassScheduleProps) {
  if (schedule.length === 0) {
    return null;
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{title || "Horário das Missas"}</h2>
      <div className={styles.grid}>
        {schedule.map((line, index) => (
          <div className={styles.card} key={index}>
            <p className={styles.time}>{line}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
