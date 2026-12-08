import { Router } from "express";
import { getPastoralById, getPastorais } from "../data/repository";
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

router.get("/", (_req, res) => {
  const pastorais = getPastorais();
  res.json(
    pastorais.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      images: toMediaUrls(filterGenericPlaceholder(p.localPaths ?? [])),
    }))
  );
});

router.get("/:id", (req, res) => {
  const pastoral = getPastoralById(req.params.id);
  if (!pastoral) {
    res.status(404).json({ error: "Pastoral não encontrada" });
    return;
  }
  res.json({
    id: pastoral.id,
    title: pastoral.title,
    description: pastoral.description,
    images: toMediaUrls(filterGenericPlaceholder(pastoral.localPaths ?? [])),
  });
});

export default router;
