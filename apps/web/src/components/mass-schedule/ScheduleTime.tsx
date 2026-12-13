import styles from "./mass-schedule.module.css";

interface ScheduleTimeProps {
  time: string;
}

// Reconhece tanto "às 10 horas" (e "às 10 horas e 30 min") quanto o
// formato curto "às 07h30", usado no horário de domingo salvo pelo admin.
// Sem o segundo ramo, "às 07h30" não era detectado como horário e a
// quebra de linha antes do horário seguinte ("às 10 horas") era
// suprimida incorretamente (o parser achava que "às 10 horas" era o
// primeiro horário da linha).
const massTimeSplitPattern = /(às\s+\d+\s*h\d{2}|às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?)/gi;
const massTimePattern = /^às\s+\d+\s*h\d{2}$|^às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?$/i;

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
