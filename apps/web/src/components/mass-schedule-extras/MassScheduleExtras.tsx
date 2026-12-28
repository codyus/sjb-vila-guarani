import type { MissaPresencialGroup } from "@/lib/types";
import ChristmasHighlight from "@/components/christmas-highlight/ChristmasHighlight";
import styles from "./mass-schedule-extras.module.css";

/**
 * Card "Horário da Secretaria" + banner de Natal, usado como filho de
 * <MassSchedule> tanto em /missa quanto na home — mesmos textos e
 * espaçamentos nas duas páginas (pedido do Alexandre, 28/12/2026).
 */
export default function MassScheduleExtras({
  secretariaGroup,
}: {
  secretariaGroup?: MissaPresencialGroup;
}) {
  return (
    <div className={styles.extras}>
      {secretariaGroup && (
        <div className={styles.sidebarCard}>
          <div className={styles.sidebarHeader}>
            <span className={styles.sidebarIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 3" />
              </svg>
            </span>
            <h3 className={styles.sidebarTitle}>{secretariaGroup.title}</h3>
          </div>
          {/* eslint-disable-next-line react/no-danger */}
          <div
            className={styles.sidebarContent}
            dangerouslySetInnerHTML={{ __html: secretariaGroup.contentHtml }}
          />
        </div>
      )}
      <ChristmasHighlight />
    </div>
  );
}
