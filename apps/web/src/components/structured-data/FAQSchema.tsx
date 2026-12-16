export interface FAQItem {
  question: string;
  answer: string;
}

/**
 * Marca perguntas/respostas de uma página como `FAQPage` em JSON-LD. Recebe
 * os pares `question`/`answer` já montados pelo chamador a partir de
 * conteúdo real existente na página (ex: descrição + requisitos de cada
 * sacramento, parágrafos do Bazar Solidário) — este componente não gera
 * nem adivinha texto, apenas serializa o que foi passado.
 */
export default function FAQSchema({ items }: { items: FAQItem[] }) {
  if (items.length === 0) {
    return null;
  }

  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": items.map((item) => ({
      "@type": "Question",
      "name": item.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": item.answer,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
