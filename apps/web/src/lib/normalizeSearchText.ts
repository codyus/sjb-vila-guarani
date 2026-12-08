/**
 * Normaliza texto para comparação de busca: minúsculas e sem
 * acentuação/diacríticos (ex.: "Ç" e "ç" -> "c", "É" -> "e"), para que a
 * busca seja acento-insensitiva e maiúsculo-insensitiva.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
