import styles from "./mass-schedule.module.css";

interface ScheduleTimeProps {
  time: string;
}

const massTimeSplitPattern = /(às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?)/gi;
const massTimePattern = /^às\s+\d+\s+horas(?:\s+e\s+\d+\s+min)?$/i;

export default function ScheduleTime({ time }: ScheduleTimeProps) {
  return (
    <>
      {time.split(massTimeSplitPattern).map((part, index) => {
        if (massTimePattern.test(part)) {
          return (
            <strong className={styles.timeSegment} key={index}>
              {part}
            </strong>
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
