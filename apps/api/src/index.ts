/**
 * Servidor Express do back-end da Paróquia São João Batista da Vila
 * Guarani. Expõe uma API REST (GET /api/home, /api/menu, /api/pastorais,
 * /api/missa-presencial) — nunca o front-end acessa o domínio antigo
 * (saojoaobatistavilaguarani.com.br), só este back-end. Mídia (fotos,
 * logos) é servida direto de um bucket público dedicado no GCS, não
 * passa por aqui (ver apps/api/src/utils/mediaUrl.ts).
 */
import cors from "cors";
import express from "express";
import { PORT, WEB_ORIGIN } from "./config";
import homeRouter from "./routes/home";
import menuRouter from "./routes/menu";
import missaPresencialRouter from "./routes/missaPresencial";
import pastoraisRouter from "./routes/pastorais";
import postsRouter from "./routes/posts";
import adminRouter from "./routes/admin";
import adminUploadRouter from "./routes/adminUpload";
import adminLogsRouter from "./routes/adminLogs";
import adminDashboardRouter from "./routes/adminDashboard";
import adminPastoraisRouter from "./routes/adminPastorais";
import adminMissaPresencialRouter from "./routes/adminMissaPresencial";
import sacramentosRouter from "./routes/sacramentos";
import adminSacramentosRouter from "./routes/adminSacramentos";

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
app.use("/api/sacramentos", sacramentosRouter);
app.use("/api/posts", postsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/admin/upload", adminUploadRouter);
app.use("/api/admin/logs", adminLogsRouter);
app.use("/api/admin/dashboard-stats", adminDashboardRouter);
app.use("/api/admin/pastorais", adminPastoraisRouter);
app.use("/api/admin/missa-presencial", adminMissaPresencialRouter);
app.use("/api/admin/sacramentos", adminSacramentosRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Rota não encontrada" });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[api] Paróquia São João Batista API rodando em http://localhost:${PORT}`);
});
