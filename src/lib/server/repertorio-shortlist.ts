import "server-only";

import { REPERTORIOS } from "@/lib/acervo";
import { normalizar, type Repertorio, type UsoRepertorio } from "@/lib/repertorios";

/**
 * Shortlist de repertórios candidatos por tipo de parágrafo (spec da reescrita sem placeholder):
 * dá ao modelo itens de verdade do nosso acervo para citar quando a redação não trouxe repertório,
 * em vez de inventar ou deixar uma lacuna. Fica do lado do servidor — `exemploDeUso` nunca pode
 * ir para o cliente (ver `lib/acervo.ts`).
 */

const USOS: UsoRepertorio[] = ["introducao", "d1", "d2"];
const TAMANHO_MINIMO = 4;
const TAMANHO_MAXIMO = 6;

export type CandidatoRepertorio = {
  id: string;
  titulo: string;
  autor?: string;
  resumo: string;
  comoUsar: string;
  exemploTexto: string | null;
};

function paraCandidato(r: Repertorio): CandidatoRepertorio {
  return {
    id: r.id,
    titulo: r.titulo,
    ...(r.autor ? { autor: r.autor } : {}),
    resumo: r.resumo,
    comoUsar: r.comoUsar,
    exemploTexto: r.exemploDeUso?.texto ?? null,
  };
}

/** Pontos = quantos dos "temas" do item aparecem no corpus normalizado (substring simples). */
function pontuar(corpusNormalizado: string, temas: string[]): number {
  if (!corpusNormalizado) return 0;
  let pontos = 0;
  for (const tema of temas) if (corpusNormalizado.includes(normalizar(tema))) pontos++;
  return pontos;
}

export type Shortlist = Record<UsoRepertorio, CandidatoRepertorio[]>;

/**
 * Monta a shortlist a partir de um corpus (tema informado, ou o próprio texto da redação quando
 * o tema ainda vai ser inferido pelo modelo — mais simples que fazer uma chamada extra só para
 * detectar o tema antes). Sem corpus (ex.: foto sem tema declarado), cai nos primeiros itens de
 * cada uso, na ordem do arquivo — ainda uma shortlist válida, só não ranqueada.
 */
export function montarShortlist(corpus: string): Shortlist {
  const normalizado = normalizar(corpus);
  const resultado = {} as Shortlist;

  for (const uso of USOS) {
    const doUso = REPERTORIOS.filter((r) => r.uso.includes(uso));
    const pontuados = doUso
      .map((r) => ({ r, pontos: pontuar(normalizado, r.temas) }))
      .sort((a, b) => b.pontos - a.pontos);

    const comMatch = pontuados.filter((p) => p.pontos > 0);
    const base = comMatch.length >= TAMANHO_MINIMO ? comMatch : pontuados;
    resultado[uso] = base.slice(0, TAMANHO_MAXIMO).map((p) => paraCandidato(p.r));
  }

  return resultado;
}

const ROTULO_BLOCO: Record<UsoRepertorio, string> = {
  introducao: "Introdução",
  d1: "D1 (científico, dado ou fato)",
  d2: "D2 (filosófico, sociológico ou literário)",
};

function linhaCandidato(c: CandidatoRepertorio): string {
  const autor = c.autor ? ` (${c.autor})` : "";
  const exemplo = c.exemploTexto ? ` | Exemplo de citação: "${c.exemploTexto}"` : "";
  return `- id: ${c.id} | "${c.titulo}"${autor} — ${c.resumo} | Como usar: ${c.comoUsar}${exemplo}`;
}

/** Texto para o turno do usuário (varia por requisição, não pode entrar no bloco cacheado). */
export function renderizarShortlistParaPrompt(shortlist: Shortlist): string {
  const blocos = USOS.map(
    (uso) => `${ROTULO_BLOCO[uso]}:\n${shortlist[uso].map(linhaCandidato).join("\n")}`,
  );
  return [
    "REPERTÓRIOS CANDIDATOS PARA A REESCRITA DESTA REDAÇÃO (use somente estes ids quando a reescrita precisar inserir um repertório; cite título e autor/origem):",
    ...blocos,
  ].join("\n\n");
}

/** União dos ids de todas as listas — usada para validar `repertorioUsadoId` na saída do modelo. */
export function idsDaShortlist(shortlist: Shortlist): Set<string> {
  return new Set(USOS.flatMap((uso) => shortlist[uso].map((c) => c.id)));
}
