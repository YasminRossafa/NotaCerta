import "server-only";

import { acervoCondensado, repertorioPorId } from "@/lib/acervo";
import {
  CorrecaoModeloSchema,
  CorrecaoSchema,
  ReescritaUnicaModeloSchema,
  ROTULO_PARAGRAFO,
  type CorrecaoModelo,
  type Correcao,
  type Entrada,
  type Paragrafo,
} from "@/lib/schema";
import {
  PROMPT_ACERVO_CABECALHO,
  PROMPT_METODO,
  PROMPT_REESCRITA_UNICA,
} from "@/lib/server/metodo-prompt";
import {
  idsDaShortlist,
  montarShortlist,
  renderizarShortlistParaPrompt,
  type Shortlist,
} from "@/lib/server/repertorio-shortlist";
import { ErroProvider, obterProvider, type AiProvider } from "@/lib/ai/provider";

/**
 * Serviço de correção e transcrição (spec §9 / Step 2). Único lugar do projeto que fala com
 * o provedor de IA (Anthropic ou Gemini, escolhido por `AI_PROVIDER` — ver `lib/ai/provider.ts`).
 */

export type CodigoErroCorretor =
  | "configuracao"
  | "api_indisponivel"
  | "saida_invalida"
  | "entrada_invalida"
  | "imagem_ilegivel"
  | "tempo_esgotado"
  | "limite_provedor";

/** Abaixo disso, a transcrição da foto é tratada como ilegível (spec Step 3). */
const TRANSCRICAO_MINIMA = 15;

export class ErroCorretor extends Error {
  constructor(
    public codigo: CodigoErroCorretor,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroCorretor";
  }
}

/** System prompt estático (método + acervo condensado) — igual em toda chamada. */
function systemPromptCompleto(): string {
  return `${PROMPT_METODO}\n\n${PROMPT_ACERVO_CABECALHO}\n${acervoCondensado()}`;
}

/**
 * Instrução de repertório: fica no turno do usuário (não no system prompt cacheado) porque
 * varia por plano — Fundador pede mais sugestões (spec §18.4) sem invalidar o cache.
 */
function linhaRepertorio(maxRepertorio: number): string {
  if (maxRepertorio <= 3) return "";
  return `\n\nEste aluno é do Plano Fundador: selecione 4 a 5 itens do acervo em "repertorioSugestoes" (em vez de 2 a 3), mantendo a mesma curadoria por tema.`;
}

function userContentEntrada(entrada: Entrada, maxRepertorio: number, shortlist: Shortlist): string {
  const linhaTema = entrada.tema
    ? `TEMA DA REDAÇÃO: ${entrada.tema}`
    : "TEMA DA REDAÇÃO: não informado — infira o tema a partir do texto e marque temaDetectado=true.";
  const extra = linhaRepertorio(maxRepertorio);
  const blocoShortlist = renderizarShortlistParaPrompt(shortlist);

  if (entrada.imagemBase64) {
    return `${linhaTema}${extra}\n\nA redação está na imagem anexada (manuscrita). Transcreva-a fielmente no campo "transcricao" e depois corrija seguindo o método.\n\n${blocoShortlist}`;
  }

  return `${linhaTema}${extra}\n\nREDAÇÃO DO ALUNO:\n"""\n${entrada.texto}\n"""\n\n${blocoShortlist}`;
}

/** Remove possíveis cercas de código (```json ... ```) antes de JSON.parse. */
function extrairJson(bruto: string): unknown {
  const limpo = bruto
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(limpo);
}

function arredondar40(n: number): number {
  const v = Math.round(n / 40) * 40;
  return Math.max(0, Math.min(200, v));
}

/** Ajusta pequenas imperfeições da saída do modelo e aplica as regras duras do spec §12. */
export function normalizarCorrecao(bruto: CorrecaoModelo, maxRepertorio = 3): unknown {
  const competencias = Object.fromEntries(
    (["c1", "c2", "c3", "c4", "c5"] as const).map((c) => [
      c,
      {
        nota: arredondar40(bruto.competencias[c].nota),
        justificativa: bruto.competencias[c].justificativa.trim(),
      },
    ]),
  ) as Correcao["competencias"];

  const soma = (Object.values(competencias) as { nota: number }[]).reduce((a, c) => a + c.nota, 0);

  // Repertório: só ids do acervo curado, sem duplicatas, no máximo `maxRepertorio` (spec §8.6/§12).
  const vistos = new Set<string>();
  const repertorioSugestoes = bruto.repertorioSugestoes
    .filter((s) => {
      const id = s.id.trim();
      if (vistos.has(id) || !repertorioPorId(id)) return false;
      vistos.add(id);
      return true;
    })
    .slice(0, maxRepertorio)
    .map((s) => ({ id: s.id.trim(), porqueCombina: s.porqueCombina.trim() }));

  return {
    tema: bruto.tema.trim(),
    temaDetectado: bruto.temaDetectado,
    transcricao: bruto.transcricao?.trim() || null,
    completa: bruto.completa,
    competencias,
    notaTotal: bruto.completa ? soma : null,
    paragrafos: bruto.paragrafos.map((p) => {
      const reescrita = p.reescrita?.trim() || null;
      return {
        tipo: p.tipo,
        textoOriginal: p.textoOriginal.trim(),
        status: p.status,
        apontamentos: p.apontamentos
          .filter((a) => a.trecho.trim() && a.problema.trim() && a.motivo.trim())
          .map((a) => ({
            trecho: a.trecho.trim(),
            problema: a.problema.trim(),
            motivo: a.motivo.trim(),
            competencia: a.competencia,
          })),
        reescrita,
        // Sem reescrita, qualquer repertorioUsadoId do modelo não faz sentido.
        repertorioUsadoId: reescrita ? p.repertorioUsadoId?.trim() || null : null,
        reescritaIndisponivel: false,
        checklistModelo: p.checklistModelo.map((i) => ({
          item: i.item.trim(),
          ok: i.ok,
          ...(i.observacao?.trim() ? { observacao: i.observacao.trim() } : {}),
        })),
      };
    }),
    repertorioSugestoes,
    resumoProfessor: bruto.resumoProfessor.trim(),
  };
}

/** Chama o provedor e tenta interpretar a resposta como `CorrecaoModelo`; null se inválida. */
async function chamarProvider(
  systemPrompt: string,
  userContent: string,
  entrada: Entrada,
): Promise<CorrecaoModelo | null> {
  const provider = await obterProvider();
  let bruto: string;
  try {
    bruto = await provider.corrigirRedacao({
      systemPrompt,
      userContent,
      imageBase64: entrada.imagemBase64,
      imageMime: entrada.imagemMime,
    });
  } catch (e) {
    throw traduzirErroProvider(e, Boolean(entrada.imagemBase64));
  }

  let json: unknown;
  try {
    json = extrairJson(bruto);
  } catch {
    return null;
  }
  const analisado = CorrecaoModeloSchema.safeParse(json);
  return analisado.success ? analisado.data : null;
}

/**
 * Corrige a redação: chama o provedor de IA, normaliza, valida com Zod.
 * Se a saída não passar no schema estrito, faz 1 tentativa de reparo; senão lança 502.
 *
 * `maxRepertorio`: 3 no grátis, 5 no Plano Fundador (spec §18.4, demo em `/api/fundador`).
 */
export async function corrigirRedacao(entrada: Entrada, maxRepertorio = 3): Promise<Correcao> {
  const systemPrompt = systemPromptCompleto();
  // Shortlist de candidatos para a reescrita (sem placeholder): ranqueada pelo tema quando há um;
  // senão pelo próprio texto da redação (mais simples que uma chamada extra só para detectar o
  // tema antes). Numa foto sem tema declarado não há corpus ainda — cai no fallback por ordem do
  // acervo dentro de `montarShortlist`.
  const shortlist = montarShortlist(entrada.tema ?? entrada.texto ?? "");
  const userContentOriginal = userContentEntrada(entrada, maxRepertorio, shortlist);

  let bruto = await chamarProvider(systemPrompt, userContentOriginal, entrada);
  let validado = bruto ? CorrecaoSchema.safeParse(normalizarCorrecao(bruto, maxRepertorio)) : null;

  if (!validado?.success) {
    // Reparo (1 vez): devolve o JSON anterior + problemas e pede a versão corrigida.
    const problemas = validado
      ? validado.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      : "resposta vazia ou JSON inválido";
    const anterior = bruto ? JSON.stringify(bruto) : "(a resposta anterior não era um JSON válido)";
    const userContentReparo = `${userContentOriginal}\n\n---\nSUA TENTATIVA ANTERIOR NÃO FOI ACEITA.\nResposta anterior: ${anterior}\nProblemas: ${problemas}\nReenvie a correção completa, válida no schema, mantendo o conteúdo.`;

    bruto = await chamarProvider(systemPrompt, userContentReparo, entrada);
    validado = bruto ? CorrecaoSchema.safeParse(normalizarCorrecao(bruto, maxRepertorio)) : null;
  }

  if (!validado?.success) {
    throw new ErroCorretor("saida_invalida", "A correção veio fora do formato esperado.");
  }
  return revisarReescritas(validado.data, shortlist);
}

/** Colchetes, "Inserir", "ex.:", reticências, "[...]" ou "XXX" — sinais de que sobrou um placeholder. */
const PADRAO_PLACEHOLDER = /[[\]]|\bInserir\b|\bex\.\s*:|\.{3}|…|\bXXX\b/i;

function reescritaValida(
  reescrita: string,
  repertorioUsadoId: string | null,
  idsValidos: Set<string>,
): boolean {
  if (PADRAO_PLACEHOLDER.test(reescrita)) return false;
  if (repertorioUsadoId !== null && !idsValidos.has(repertorioUsadoId)) return false;
  return true;
}

/**
 * 1 retry focado por parágrafo cuja reescrita saiu com placeholder ou com um repertório fora da
 * shortlist (spec: nunca mostrar placeholder ao aluno). Ainda inválida depois do retry → a
 * reescrita é descartada (`reescritaIndisponivel: true`) em vez de exibida.
 */
async function revisarReescritas(correcao: Correcao, shortlist: Shortlist): Promise<Correcao> {
  const idsValidos = idsDaShortlist(shortlist);
  const precisamDeRetry = correcao.paragrafos.some(
    (p) => p.reescrita && !reescritaValida(p.reescrita, p.repertorioUsadoId, idsValidos),
  );
  if (!precisamDeRetry) return correcao;

  const provider = await obterProvider();
  const blocoCandidatos = renderizarShortlistParaPrompt(shortlist);

  const paragrafos = await Promise.all(
    correcao.paragrafos.map(async (p) => {
      if (!p.reescrita || reescritaValida(p.reescrita, p.repertorioUsadoId, idsValidos)) return p;
      const corrigido = await tentarCorrigirReescrita(provider, p, blocoCandidatos, idsValidos);
      return (
        corrigido ?? { ...p, reescrita: null, repertorioUsadoId: null, reescritaIndisponivel: true }
      );
    }),
  );

  return { ...correcao, paragrafos };
}

/** Uma tentativa de reparo; null se a chamada falhar ou a resposta ainda vier inválida. */
async function tentarCorrigirReescrita(
  provider: AiProvider,
  paragrafo: Paragrafo,
  blocoCandidatos: string,
  idsValidos: Set<string>,
): Promise<Paragrafo | null> {
  const apontamentos = paragrafo.apontamentos.map((a) => a.problema).join("; ") || "nenhum";
  const userContent = `Tipo de parágrafo: ${ROTULO_PARAGRAFO[paragrafo.tipo]}\n\nTexto original do aluno:\n"""\n${paragrafo.textoOriginal}\n"""\n\nProblemas já identificados: ${apontamentos}\n\n${blocoCandidatos}\n\nReescreva este parágrafo seguindo as regras.`;

  let bruto: string;
  try {
    bruto = await provider.reescreverParagrafo({
      systemPrompt: PROMPT_REESCRITA_UNICA,
      userContent,
    });
  } catch {
    return null;
  }

  let json: unknown;
  try {
    json = extrairJson(bruto);
  } catch {
    return null;
  }
  const analisado = ReescritaUnicaModeloSchema.safeParse(json);
  if (!analisado.success) return null;

  const reescrita = analisado.data.reescrita.trim();
  const repertorioUsadoId = analisado.data.repertorioUsadoId?.trim() || null;
  if (!reescrita || !reescritaValida(reescrita, repertorioUsadoId, idsValidos)) return null;

  return { ...paragrafo, reescrita, repertorioUsadoId, reescritaIndisponivel: false };
}

/**
 * Transcreve a foto para texto puro (spec Step 2: 1º passo do fluxo em duas etapas).
 * Não consome a cota mensal de correções — só `corrigirRedacao` consome (ver route.ts).
 */
export async function transcreverFoto(imagemBase64: string, imagemMime: string): Promise<string> {
  const provider = await obterProvider();
  let bruto: string;
  try {
    bruto = await provider.transcreverImagem({ imageBase64: imagemBase64, imageMime: imagemMime });
  } catch (e) {
    throw traduzirErroProvider(e, true);
  }

  const texto = bruto.trim();
  if (texto.length < TRANSCRICAO_MINIMA) {
    throw new ErroCorretor("imagem_ilegivel", "Não conseguimos ler o conteúdo da foto.");
  }
  return texto;
}

function traduzirErroProvider(e: unknown, temImagem: boolean): ErroCorretor {
  if (e instanceof ErroProvider) {
    switch (e.codigo) {
      case "configuracao":
        return new ErroCorretor("configuracao", e.message);
      case "limite_taxa":
        // Limite momentâneo do provedor (ex.: cota da camada gratuita) — distinto do
        // limite_mensal do plano gratuito do NotaCerta (spec §9.1/§13).
        return new ErroCorretor(
          "limite_provedor",
          "Muitas correções ao mesmo tempo. Aguarde alguns instantes e tente de novo.",
        );
      case "timeout":
        return new ErroCorretor("tempo_esgotado", e.message);
      case "recusado":
        // Bloqueio de segurança / corte de tokens / "ILEGIVEL": com imagem, é quase sempre a
        // foto que não deu para ler — não o provedor fora do ar (spec Step 1.4/Step 3).
        return temImagem
          ? new ErroCorretor("imagem_ilegivel", "Não conseguimos ler o conteúdo da foto.")
          : new ErroCorretor("saida_invalida", e.message);
      case "indisponivel":
      default:
        return new ErroCorretor("api_indisponivel", e.message);
    }
  }
  if (e instanceof ErroCorretor) return e;
  return new ErroCorretor("api_indisponivel", "Falha inesperada ao corrigir.");
}
