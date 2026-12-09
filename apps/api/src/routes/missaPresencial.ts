import { Router } from "express";
import { getMissaPresencial } from "../data/repository";
import { getMissaPresencialConfig } from "../data/missaPresencialRepository";
import { toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", async (_req, res) => {
  const missa = getMissaPresencial();
  const config = await getMissaPresencialConfig();
  res.json({
    ...config,
    body: missa.body,
    images: toMediaUrls(missa.localPaths ?? []),
  });
});

export default router;
