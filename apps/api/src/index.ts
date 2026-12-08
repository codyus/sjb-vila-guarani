/**
 * Servidor Express do back-end da Paróquia São João Batista da Vila
 * Guarani. Expõe uma API REST (GET /api/home, /api/menu, /api/pastorais,
 * /api/missa-presencial) e serve as mídias locais em /media — nunca o
 * front-end acessa o domínio antigo (saojoaobatistavilaguarani.com.br),
 * só este back-end.
 */
import cors from "cors";
import express from "express";
import fs from "fs";
import { MEDIA_DIR, PORT, WEB_ORIGIN } from "./config";
import homeRouter from "./routes/home";
import menuRouter from "./routes/menu";
import missaPresencialRouter from "./routes/missaPresencial";
import pastoraisRouter from "./routes/pastorais";
import postsRouter from "./routes/posts";
import adminRouter from "./routes/admin";

const app = express();

app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/home", homeRouter);
app.use("/api/menu", menuRouter);
app.use("/api/missa-presencial", missaPresencialRouter);
app.use("/api/pastorais", pastoraisRouter);
app.use("/api/posts", postsRouter);
app.use("/api/admin", adminRouter);

if (!fs.existsSync(MEDIA_DIR)) {
  // eslint-disable-next-line no-console
  console.warn(`[api] Diretório de mídia não encontrado: ${MEDIA_DIR}`);
}
app.use(
  "/media",
  express.static(MEDIA_DIR, {
    maxAge: "7d",
    immutable: true,
  })
);

app.use((_req, res) => {
  res.status(404).json({ error: "Rota não encontrada" });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[api] Paróquia São João Batista API rodando em http://localhost:${PORT}`);
});
