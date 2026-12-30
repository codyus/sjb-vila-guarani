/**
 * Endpoint de upload de imagem do admin (multipart/form-data). Grava
 * no bucket público de mídia sob um prefixo por entidade (ex:
 * `carrosseis`, `sobre-padres`) e devolve a URL pública final.
 * Reutilizado pelas telas de carrosséis e sobre-padres (ver issue #27).
 */
import { Router } from "express";
import multer from "multer";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { logAdminAction } from "../services/auditLog";
import { isAllowedImageMimeType, uploadAdminImage } from "../services/mediaStorage";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

/** Prefixos de entidade aceitos — mantém o bucket organizado. */
const ALLOWED_ENTITY_PREFIXES = new Set(["carrosseis", "sobre-padres", "posts", "home-banners"]);

const router = Router();

router.post("/", requireAuth, requireAdmin, upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "Nenhum arquivo enviado (campo 'file')" });
    return;
  }

  const entityPrefix = String(req.body?.entityPrefix ?? "").trim();
  if (!ALLOWED_ENTITY_PREFIXES.has(entityPrefix)) {
    res.status(400).json({
      error: `entityPrefix inválido. Use um de: ${[...ALLOWED_ENTITY_PREFIXES].join(", ")}`,
    });
    return;
  }

  if (!isAllowedImageMimeType(file.mimetype)) {
    res.status(400).json({ error: "Tipo de arquivo não permitido. Envie uma imagem (jpeg/png/webp/gif)." });
    return;
  }

  try {
    const { url, miniUrl, objectPath } = await uploadAdminImage({
      entityPrefix,
      buffer: file.buffer,
      mimeType: file.mimetype,
      originalName: file.originalname,
    });

    await logAdminAction({
      actor: req.user!.email,
      role: req.user!.role,
      ip: req.user!.ip,
      action: "create",
      entityType: "upload",
      entityId: objectPath,
      after: { url, miniUrl, entityPrefix, mimeType: file.mimetype, sizeBytes: file.size },
    });

    // miniUrl: versão reduzida (WebP, até 480px de largura) gerada pelo
    // pipeline de upload — útil para thumbnails/listagens/carrosséis no
    // frontend sem precisar baixar a imagem full em resolução completa.
    res.json({ url, miniUrl });
  } catch (error) {
    console.error("Falha ao enviar imagem para o bucket de mídia:", error);
    res.status(500).json({ error: "Falha ao enviar a imagem" });
  }
});

export default router;
