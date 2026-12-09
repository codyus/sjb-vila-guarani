/**
 * Estatísticas de navegação do site, via Google Analytics Data API
 * (GA4). Autentica com as mesmas Application Default Credentials já
 * usadas pelo Firebase Admin/Cloud Logging — não precisa de chave
 * própria. Isso só funciona depois que a service account do Cloud Run
 * for adicionada como "Viewer" na propriedade GA4 (Administrador →
 * Acesso à propriedade, no console do Analytics). Enquanto isso não
 * acontecer (ou em dev local sem ADC configurado), a consulta falha e
 * retornamos null — o dashboard do admin mostra "não conectado" em
 * vez de quebrar.
 */
import { BetaAnalyticsDataClient } from "@google-analytics/data";

const GA4_PROPERTY_ID = process.env.GA4_PROPERTY_ID ?? "567790891";

let client: BetaAnalyticsDataClient | null = null;
function getClient(): BetaAnalyticsDataClient {
  if (!client) {
    client = new BetaAnalyticsDataClient();
  }
  return client;
}

export interface NavigationStats {
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  rangeDays: number;
}

/**
 * Totais de usuários ativos, sessões e visualizações de página nos
 * últimos `days` dias. Retorna null se a propriedade ainda não tiver
 * liberado acesso à service account (erro de permissão) ou qualquer
 * outra falha de consulta — nunca lança, para não derrubar o resto do
 * dashboard de KPIs.
 */
export async function getNavigationStats(days = 30): Promise<NavigationStats | null> {
  try {
    const [response] = await getClient().runReport({
      property: `properties/${GA4_PROPERTY_ID}`,
      dateRanges: [{ startDate: `${days}daysAgo`, endDate: "today" }],
      metrics: [
        { name: "activeUsers" },
        { name: "sessions" },
        { name: "screenPageViews" },
      ],
    });

    const row = response.rows?.[0];
    if (!row?.metricValues) return null;

    const [activeUsers, sessions, screenPageViews] = row.metricValues.map((v) => Number(v.value ?? 0));
    return { activeUsers, sessions, screenPageViews, rangeDays: days };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao consultar GA4 Data API (property ainda sem acesso liberado?):", error);
    return null;
  }
}
