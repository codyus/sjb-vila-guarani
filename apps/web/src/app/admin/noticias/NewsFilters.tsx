"use client";

import styles from "./noticias.module.css";

export interface NewsFilterValues {
  query: string;
  fromDate: string;
  toDate: string;
}

interface NewsFiltersProps extends NewsFilterValues {
  onQueryChange: (query: string) => void;
  onFromDateChange: (date: string) => void;
  onToDateChange: (date: string) => void;
}

export default function NewsFilters({
  query,
  fromDate,
  toDate,
  onQueryChange,
  onFromDateChange,
  onToDateChange,
}: NewsFiltersProps) {
  return (
    <div className={styles.filterGrid}>
      <label className={styles.fieldLabel}>
        Buscar por título
        <input
          className={styles.textInput}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Digite parte do nome da notícia"
        />
      </label>
      <label className={styles.fieldLabel}>
        Publicada a partir de
        <input
          className={styles.textInput}
          type="date"
          value={fromDate}
          max={toDate || undefined}
          onChange={(event) => onFromDateChange(event.target.value)}
        />
      </label>
      <label className={styles.fieldLabel}>
        Publicada até
        <input
          className={styles.textInput}
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(event) => onToDateChange(event.target.value)}
        />
      </label>
    </div>
  );
}
