import { Router } from "express";
import { getMissaPresencial } from "../data/repository";
import { toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", (_req, res) => {
  const missa = getMissaPresencial();
  res.json({
    id: missa.id,
    title: missa.title,
    body: missa.body,
    images: toMediaUrls(missa.localPaths ?? []),
  });
});

export default router;
