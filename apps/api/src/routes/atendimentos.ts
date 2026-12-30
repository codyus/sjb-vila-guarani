/**
 * Rotas do sistema interno de "atendimentos" (chamados administrativos):
 * qualquer admin pode abrir um chamado; só superadmin responde/encerra.
 * Ver apps/api/src/data/atendimentosRepository.ts pro modelo de dados
 * e a lógica dos flags de notificação.
 */
import { Router } from "express";
import { requireAuth, requireAdmin, requireSuperAdmin } from "../middleware/auth";
import {
  addMensagem,
  createAtendimento,
  encerrarAtendimento,
  getAtendimento,
  listAtendimentos,
  marcarVistoPeloCriador,
  marcarVistoPorSuperadmin,
  resumoAtendimentos,
} from "../data/atendimentosRepository";
import { logAdminAction } from "../services/auditLog";

const router = Router();

router.use(requireAuth, requireAdmin);

/** Lista: superadmin vê todos os chamados; admin comum só os que ele mesmo abriu. */
router.get("/", async (req, res) => {
  const isSuperAdmin = req.user!.isSuperAdmin;
  const itens = await listAtendimentos(isSuperAdmin ? {} : { apenasCriadoPor: req.user!.email });
  res.json({ itens });
});

/** Contadores pro badge do menu flutuante (ver resumoAtendimentos). */
router.get("/resumo", async (req, res) => {
  const resumo = await resumoAtendimentos({ email: req.user!.email, isSuperAdmin: req.user!.isSuperAdmin });
  res.json(resumo);
});

router.post("/", async (req, res) => {
  const titulo = typeof req.body?.titulo === "string" ? req.body.titulo.trim() : "";
  const descricao = typeof req.body?.descricao === "string" ? req.body.descricao.trim() : "";

  if (!descricao) {
    res.status(400).json({ error: "Descreva o que você precisa." });
    return;
  }

  const atendimento = await createAtendimento({
    titulo: titulo || descricao.slice(0, 60),
    descricao,
    criadoPor: req.user!.email,
    criadoPorRole: req.user!.role,
  });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "create",
    entityType: "atendimento",
    entityId: atendimento.id,
    after: { titulo: atendimento.titulo },
  });

  res.status(201).json(atendimento);
});

/** Busca um chamado — exige ser o criador ou ser superadmin. Marca como visto de acordo com quem abriu. */
router.get("/:id", async (req, res) => {
  const atendimento = await getAtendimento(req.params.id);
  if (!atendimento) {
    res.status(404).json({ error: "Atendimento não encontrado" });
    return;
  }

  const isOwner = atendimento.criadoPor === req.user!.email;
  if (!isOwner && !req.user!.isSuperAdmin) {
    res.status(403).json({ error: "Você só pode ver os atendimentos que você mesmo abriu." });
    return;
  }

  if (req.user!.isSuperAdmin && !atendimento.vistoPorSuperadmin) {
    await marcarVistoPorSuperadmin(atendimento.id);
    atendimento.vistoPorSuperadmin = true;
  }
  if (isOwner && atendimento.status === "encerrado" && !atendimento.vistoPeloCriador) {
    await marcarVistoPeloCriador(atendimento.id);
    atendimento.vistoPeloCriador = true;
  }

  res.json(atendimento);
});

/** Adiciona uma iteração/atualização ao chamado (resposta do superadmin). Só em chamados ainda abertos. */
router.post("/:id/mensagens", requireSuperAdmin, async (req, res) => {
  const texto = typeof req.body?.texto === "string" ? req.body.texto.trim() : "";
  if (!texto) {
    res.status(400).json({ error: "Escreva uma mensagem." });
    return;
  }

  const existing = await getAtendimento(req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Atendimento não encontrado" });
    return;
  }
  if (existing.status === "encerrado") {
    res.status(409).json({ error: "Esse atendimento já está encerrado." });
    return;
  }

  const atendimento = await addMensagem(req.params.id, {
    autor: req.user!.email,
    autorRole: req.user!.role,
    texto,
    criadoEm: new Date().toISOString(),
  });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "update",
    entityType: "atendimento",
    entityId: req.params.id,
    after: { mensagem: texto },
  });

  res.json(atendimento);
});

/** Encerra o chamado com uma mensagem final — só superadmin. */
router.post("/:id/encerrar", requireSuperAdmin, async (req, res) => {
  const mensagem = typeof req.body?.mensagem === "string" ? req.body.mensagem.trim() : "";
  if (!mensagem) {
    res.status(400).json({ error: "Descreva como o atendimento foi resolvido." });
    return;
  }

  const existing = await getAtendimento(req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Atendimento não encontrado" });
    return;
  }
  if (existing.status === "encerrado") {
    res.status(409).json({ error: "Esse atendimento já está encerrado." });
    return;
  }

  const atendimento = await encerrarAtendimento(req.params.id, {
    encerradoPor: req.user!.email,
    encerradoPorRole: req.user!.role,
    mensagem,
  });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "update",
    entityType: "atendimento",
    entityId: req.params.id,
    after: { status: "encerrado", mensagemEncerramento: mensagem },
  });

  res.json(atendimento);
});

export default router;
