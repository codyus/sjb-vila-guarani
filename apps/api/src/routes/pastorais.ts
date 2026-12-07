import { Router } from "express";
import { getPastoralById, getPastorais } from "../data/repository";
import { toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", (_req, res) => {
  const pastorais = getPastorais();
  res.json(
    pastorais.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      images: toMediaUrls(p.localPaths ?? []),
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
    images: toMediaUrls(pastoral.localPaths ?? []),
  });
});

export default router;
