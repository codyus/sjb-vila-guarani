"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAdminAuth } from "./AdminAuthContext";
import styles from "./atendimentos-widget.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const POLL_MS = 60_000;

type Status = "aberto" | "encerrado";

interface Mensagem {
  autor: string;
  autorRole?: "admin" | "superadmin";
  texto: string;
  criadoEm: string;
}

interface Atendimento {
  id: string;
  titulo: string;
  descricao: string;
  criadoPor: string;
  status: Status;
  criadoEm: string;
  atualizadoEm: string;
  mensagens: Mensagem[];
  encerradoPor?: string;
  encerradoEm?: string;
  mensagemEncerramento?: string;
  vistoPorSuperadmin: boolean;
  vistoPeloCriador: boolean;
}

interface Resumo {
  abertosNaoVistos: number;
  encerradosNaoVistosPeloCriador: number;
}

function formatarData(iso: string): string {
  try {
    return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

type View = { kind: "lista" } | { kind: "novo" } | { kind: "detalhe"; id: string };

/**
 * Menu flutuante global de "atendimentos": qualquer admin abre um
 * chamado interno (ex: "quero ordenar pastorais alfabeticamente"); só
 * superadmin responde/encerra. Montado uma vez em AdminShell, visível
 * em toda a área administrativa (exceto login).
 */
export default function AtendimentosWidget() {
  const { user, isAdmin, isSuperAdmin } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "lista" });
  const [aba, setAba] = useState<"abertos" | "meus">("abertos");
  const [itens, setItens] = useState<Atendimento[]>([]);
  const [resumo, setResumo] = useState<Resumo>({ abertosNaoVistos: 0, encerradosNaoVistosPeloCriador: 0 });
  const [detalhe, setDetalhe] = useState<Atendimento | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [novoTitulo, setNovoTitulo] = useState("");
  const [novaDescricao, setNovaDescricao] = useState("");
  const [novoEnviando, setNovoEnviando] = useState(false);

  const [respostaTexto, setRespostaTexto] = useState("");
  const [respostaEnviando, setRespostaEnviando] = useState(false);
  const [encerrando, setEncerrando] = useState(false);
  const [mensagemEncerramento, setMensagemEncerramento] = useState("");

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const authFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      if (!user) throw new Error("Não autenticado");
      const token = await user.getIdToken();
      return fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(init.headers ?? {}),
        },
      });
    },
    [user],
  );

  const carregarResumo = useCallback(async () => {
    try {
      const res = await authFetch("/api/admin/atendimentos/resumo");
      if (!res.ok) return;
      setResumo((await res.json()) as Resumo);
    } catch {
      // notificação é best-effort — não derruba o resto da UI
    }
  }, [authFetch]);

  const carregarLista = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/atendimentos");
      if (!res.ok) throw new Error("Falha ao carregar atendimentos");
      const body = (await res.json()) as { itens: Atendimento[] };
      setItens(body.itens);
    } catch {
      setError("Não foi possível carregar os atendimentos.");
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  const carregarDetalhe = useCallback(
    async (id: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch(`/api/admin/atendimentos/${id}`);
        if (!res.ok) throw new Error("Falha ao carregar atendimento");
        setDetalhe((await res.json()) as Atendimento);
      } catch {
        setError("Não foi possível carregar esse atendimento.");
      } finally {
        setLoading(false);
      }
    },
    [authFetch],
  );

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    carregarResumo();
    pollRef.current = setInterval(carregarResumo, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [user, isAdmin, carregarResumo]);

  useEffect(() => {
    if (!open) return;
    if (view.kind === "lista") carregarLista();
    if (view.kind === "detalhe") carregarDetalhe(view.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view]);

  if (!user || isAdmin !== true) return null;

  const badgeCount = (isSuperAdmin ? resumo.abertosNaoVistos : 0) + resumo.encerradosNaoVistosPeloCriador;

  function abrirWidget() {
    setOpen(true);
    setView({ kind: "lista" });
    setAba(isSuperAdmin ? "abertos" : "meus");
  }

  async function criarAtendimento(event: React.FormEvent) {
    event.preventDefault();
    if (!novaDescricao.trim()) {
      setError("Descreva o que você precisa.");
      return;
    }
    setNovoEnviando(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/atendimentos", {
        method: "POST",
        body: JSON.stringify({ titulo: novoTitulo.trim(), descricao: novaDescricao.trim() }),
      });
      if (!res.ok) throw new Error("Falha ao criar atendimento");
      setNovoTitulo("");
      setNovaDescricao("");
      setView({ kind: "lista" });
      await Promise.all([carregarLista(), carregarResumo()]);
    } catch {
      setError("Não foi possível criar o atendimento. Tente de novo.");
    } finally {
      setNovoEnviando(false);
    }
  }

  async function enviarResposta() {
    if (!detalhe || !respostaTexto.trim()) return;
    setRespostaEnviando(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/atendimentos/${detalhe.id}/mensagens`, {
        method: "POST",
        body: JSON.stringify({ texto: respostaTexto.trim() }),
      });
      if (!res.ok) throw new Error("Falha ao enviar mensagem");
      setRespostaTexto("");
      await carregarDetalhe(detalhe.id);
    } catch {
      setError("Não foi possível enviar a mensagem.");
    } finally {
      setRespostaEnviando(false);
    }
  }

  async function encerrarAtendimento() {
    if (!detalhe || !mensagemEncerramento.trim()) return;
    setRespostaEnviando(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/atendimentos/${detalhe.id}/encerrar`, {
        method: "POST",
        body: JSON.stringify({ mensagem: mensagemEncerramento.trim() }),
      });
      if (!res.ok) throw new Error("Falha ao encerrar atendimento");
      setMensagemEncerramento("");
      setEncerrando(false);
      await carregarDetalhe(detalhe.id);
      await carregarResumo();
    } catch {
      setError("Não foi possível encerrar o atendimento.");
    } finally {
      setRespostaEnviando(false);
    }
  }

  const listaFiltrada = itens.filter((item) =>
    isSuperAdmin ? (aba === "abertos" ? item.status === "aberto" : item.criadoPor === user.email) : true,
  );

  return (
    <>
      <button
        type="button"
        className={styles.fab}
        onClick={abrirWidget}
        aria-label="Abrir atendimentos"
        title="Atendimentos"
      >
        🛎️
        {badgeCount > 0 && <span className={styles.badge}>{badgeCount > 9 ? "9+" : badgeCount}</span>}
      </button>

      {open && (
        <div className={styles.panel} role="dialog" aria-label="Atendimentos">
          <div className={styles.panelHeader}>
            {view.kind !== "lista" && (
              <button type="button" className={styles.backButton} onClick={() => setView({ kind: "lista" })} aria-label="Voltar">
                ←
              </button>
            )}
            <h2 className={styles.panelTitle}>
              {view.kind === "lista" ? "Atendimentos" : view.kind === "novo" ? "Novo atendimento" : detalhe?.titulo ?? "Atendimento"}
            </h2>
            <button type="button" className={styles.closeButton} onClick={() => setOpen(false)} aria-label="Fechar">
              ×
            </button>
          </div>

          <div className={styles.panelBody}>
            {error && <p className={styles.error}>{error}</p>}

            {view.kind === "lista" && (
              <>
                <button type="button" className={styles.primaryButton} onClick={() => setView({ kind: "novo" })}>
                  + Novo atendimento
                </button>

                {isSuperAdmin && (
                  <div className={styles.tabs}>
                    <button
                      type="button"
                      className={aba === "abertos" ? styles.tabActive : styles.tab}
                      onClick={() => setAba("abertos")}
                    >
                      Abertos
                    </button>
                    <button
                      type="button"
                      className={aba === "meus" ? styles.tabActive : styles.tab}
                      onClick={() => setAba("meus")}
                    >
                      Meus atendimentos
                    </button>
                  </div>
                )}

                {loading && <p className={styles.hint}>Carregando…</p>}
                {!loading && listaFiltrada.length === 0 && <p className={styles.hint}>Nenhum atendimento por aqui.</p>}

                <ul className={styles.list}>
                  {listaFiltrada.map((item) => {
                    const naoVisto = isSuperAdmin
                      ? item.status === "aberto" && !item.vistoPorSuperadmin
                      : item.criadoPor === user.email && item.status === "encerrado" && !item.vistoPeloCriador;
                    return (
                      <li key={item.id}>
                        <button type="button" className={styles.listItem} onClick={() => setView({ kind: "detalhe", id: item.id })}>
                          {naoVisto && <span className={styles.dot} aria-label="Não visto" />}
                          <span className={styles.listItemTitle}>{item.titulo}</span>
                          <span className={item.status === "aberto" ? styles.statusAberto : styles.statusEncerrado}>
                            {item.status === "aberto" ? "Aberto" : "Encerrado"}
                          </span>
                          <span className={styles.listItemDate}>{formatarData(item.criadoEm)}</span>
                          {isSuperAdmin && aba === "abertos" && <span className={styles.listItemAuthor}>{item.criadoPor}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {view.kind === "novo" && (
              <form onSubmit={criarAtendimento} className={styles.form}>
                <label className={styles.label}>
                  Título (opcional)
                  <input
                    type="text"
                    className={styles.input}
                    value={novoTitulo}
                    onChange={(event) => setNovoTitulo(event.target.value)}
                    disabled={novoEnviando}
                    placeholder="Ex: Ordenar pastorais alfabeticamente"
                  />
                </label>
                <label className={styles.label}>
                  O que você precisa?
                  <textarea
                    className={styles.textarea}
                    value={novaDescricao}
                    onChange={(event) => setNovaDescricao(event.target.value)}
                    disabled={novoEnviando}
                    rows={4}
                    required
                  />
                </label>
                <button type="submit" className={styles.primaryButton} disabled={novoEnviando}>
                  {novoEnviando ? "Enviando…" : "Abrir atendimento"}
                </button>
              </form>
            )}

            {view.kind === "detalhe" && detalhe && (
              <div className={styles.detalhe}>
                <span className={detalhe.status === "aberto" ? styles.statusAberto : styles.statusEncerrado}>
                  {detalhe.status === "aberto" ? "Aberto" : "Encerrado"}
                </span>
                <p className={styles.detalheMeta}>
                  Aberto por {detalhe.criadoPor} em {formatarData(detalhe.criadoEm)}
                </p>
                <p className={styles.detalheDescricao}>{detalhe.descricao}</p>

                {detalhe.mensagens.length > 0 && (
                  <ul className={styles.thread}>
                    {detalhe.mensagens.map((msg, index) => (
                      <li key={index} className={styles.threadItem}>
                        <strong>{msg.autor}</strong>
                        <span className={styles.threadDate}>{formatarData(msg.criadoEm)}</span>
                        <p>{msg.texto}</p>
                      </li>
                    ))}
                  </ul>
                )}

                {detalhe.status === "encerrado" && detalhe.mensagemEncerramento && (
                  <div className={styles.encerramentoBox}>
                    <strong>Encerrado por {detalhe.encerradoPor}</strong>
                    <span className={styles.threadDate}>{detalhe.encerradoEm && formatarData(detalhe.encerradoEm)}</span>
                    <p>{detalhe.mensagemEncerramento}</p>
                  </div>
                )}

                {isSuperAdmin && detalhe.status === "aberto" && (
                  <div className={styles.respostaBox}>
                    <textarea
                      className={styles.textarea}
                      placeholder="Escreva uma atualização…"
                      value={respostaTexto}
                      onChange={(event) => setRespostaTexto(event.target.value)}
                      disabled={respostaEnviando}
                      rows={3}
                    />
                    <div className={styles.respostaActions}>
                      <button type="button" className={styles.secondaryButton} onClick={enviarResposta} disabled={respostaEnviando || !respostaTexto.trim()}>
                        Adicionar atualização
                      </button>
                      {!encerrando ? (
                        <button type="button" className={styles.dangerButton} onClick={() => setEncerrando(true)} disabled={respostaEnviando}>
                          Encerrar atendimento
                        </button>
                      ) : null}
                    </div>

                    {encerrando && (
                      <div className={styles.encerrarForm}>
                        <textarea
                          className={styles.textarea}
                          placeholder="Como foi resolvido?"
                          value={mensagemEncerramento}
                          onChange={(event) => setMensagemEncerramento(event.target.value)}
                          disabled={respostaEnviando}
                          rows={3}
                        />
                        <div className={styles.respostaActions}>
                          <button type="button" className={styles.secondaryButton} onClick={() => setEncerrando(false)} disabled={respostaEnviando}>
                            Cancelar
                          </button>
                          <button
                            type="button"
                            className={styles.dangerButton}
                            onClick={encerrarAtendimento}
                            disabled={respostaEnviando || !mensagemEncerramento.trim()}
                          >
                            Confirmar encerramento
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
