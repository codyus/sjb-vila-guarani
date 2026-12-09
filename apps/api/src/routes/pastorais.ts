import { Router } from "express";
import { getPastoralById, getPastorais } from "../data/repository";
import { listVisiblePastorais, getPastoralDoc } from "../data/pastoraisRepository";
import { toMediaUrls } from "../utils/mediaUrl";

const router = Router();

// A extração do site original trouxe um único ícone genérico
// ("Logo3.jpg") repetido em todas as 25 pastorais — não é uma foto
// real de nenhuma delas. Melhor não exibir nenhuma imagem do que
// repetir a mesma imagem genérica em todo card (pedido do cliente).
const GENERIC_PLACEHOLDER_FILENAME = "Logo3.jpg";

function filterGenericPlaceholder(paths: string[]): string[] {
  return paths.filter((path) => !path.endsWith(GENERIC_PLACEHOLDER_FILENAME));
}

/**
 * Lista as pastorais para a página pública. Fonte de verdade é a
 * coleção Firestore `pastorais` (gerenciável pelo admin, ver issue
 * #42); enquanto não houver NENHUM documento cadastrado ali, cai de
 * volta para os dados extraídos do site antigo em data/extracted.json
 * — assim a página pública nunca fica vazia só porque o admin ainda
 * não cadastrou nada.
 */
router.get("/", async (_req, res) => {
  try {
    const fromFirestore = await listVisiblePastorais();
    if (fromFirestore.length > 0) {
      res.json(
        fromFirestore.map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: p.subtitle ?? null,
          description: p.summary,
          images: [] as string[],
        }))
      );
      return;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao ler pastorais do Firestore, usando fallback:", error);
  }

  const pastorais = getPastorais();
  res.json(
    pastorais.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: null,
      description: p.description,
      images: toMediaUrls(filterGenericPlaceholder(p.localPaths ?? [])),
    }))
  );
});

router.get("/:id", async (req, res) => {
  try {
    const fromFirestore = await getPastoralDoc(req.params.id);
    if (fromFirestore && !fromFirestore.hidden) {
      res.json({
        id: fromFirestore.id,
        title: fromFirestore.title,
        subtitle: fromFirestore.subtitle ?? null,
        description: fromFirestore.summary,
        images: [] as string[],
      });
      return;
    }
    if (fromFirestore) {
      // Existe no Firestore mas está oculta: tratamos como não
      // encontrada para a página pública.
      res.status(404).json({ error: "Pastoral não encontrada" });
      return;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao ler pastoral do Firestore, usando fallback:", error);
  }

  const pastoral = getPastoralById(req.params.id);
  if (!pastoral) {
    res.status(404).json({ error: "Pastoral não encontrada" });
    return;
  }
  res.json({
    id: pastoral.id,
    title: pastoral.title,
    subtitle: null,
    description: pastoral.description,
    images: toMediaUrls(filterGenericPlaceholder(pastoral.localPaths ?? [])),
  });
});

export default router;
