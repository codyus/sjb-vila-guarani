import ErrorPage from "@/components/error-page/ErrorPage";

/**
 * Renderizado pelo Next.js sempre que notFound() é chamado (ex.:
 * notícia/pastoral inexistente) ou a URL não corresponde a nenhuma
 * rota. O Next.js mantém a resposta HTTP real como 404 — esta página
 * só troca o conteúdo visual, não é um redirect para outra URL.
 */
export default function NotFound() {
  return (
    <ErrorPage
      statusCode={404}
      title="Página não encontrada"
      message="O conteúdo que você procura não existe ou foi movido. Confira o endereço ou volte para o início."
    />
  );
}
