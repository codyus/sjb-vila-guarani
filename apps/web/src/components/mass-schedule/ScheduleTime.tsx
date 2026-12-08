import styles from "./mass-schedule.module.css";

interface ScheduleTimeProps {
  time: string;
}

const massTimeSplitPattern = /(às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?)/gi;
const massTimePattern = /^às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?$/i;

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
