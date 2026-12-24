import styles from "./mass-schedule.module.css";

interface ScheduleTimeProps {
  time: string;
}

// Reconhece horários curtos como "19h", "7h30" ou "20h" (formato salvo pelo
// admin a partir de dez/2026, sem mais "às") e também o formato legado por
// extenso ("10 horas", "10 horas e 30 min"), para compatibilidade. Cada
// ocorrência de horário quebra linha e fica em negrito; o texto entre
// horários (ex: ", Missa com as crianças") fica como descrição normal.
const HOUR_PATTERN_SOURCE =
  "\\d{1,2}\\s*h\\s*\\d{0,2}|\\d{1,2}\\s+horas(?:\\s+e\\s+\\d{1,2}\\s+min)?";
const massTimeSplitPattern = new RegExp(`(${HOUR_PATTERN_SOURCE})`, "gi");
const massTimePattern = new RegExp(`^(?:${HOUR_PATTERN_SOURCE})$`, "i");

export default function ScheduleTime({ time }: ScheduleTimeProps) {
  let sawFirstTime = false;

  return (
    <>
      {time.split(massTimeSplitPattern).map((part, index) => {
        if (massTimePattern.test(part)) {
          const isFirst = !sawFirstTime;
          sawFirstTime = true;
          return (
            <span key={index}>
              {!isFirst && <br />}
              <strong className={styles.timeSegment}>{part}</strong>
            </span>
          );
        }

        return (
          <span className={styles.timeDescription} key={index}>
            {part}
          </span>
        );
      })}
    </>
  );
}
