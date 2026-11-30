import acervoBruto from "../../data/repertorios.json";
import type { ExemploDeUso, ItemCartao, Repertorio, RepertorioPublico } from "@/lib/repertorios";

/**
 * Carregamento do acervo curado (data/repertorios.json).
 *
 * Mora separado de `@/lib/repertorios` (tipos e rótulos) de propósito: o JSON
 * inteiro entra no bundle de quem importa este módulo, e os parágrafos-exemplo
 * são do Plano Fundador. Componentes cliente importam os rótulos de
 * `@/lib/repertorios`; o acervo em si fica do lado do servidor, que decide o
 * que mandar — `acervoPublico()` para todo mundo, `exemplosDeUso()` só com o
 * cookie conferido.
 */

type AcervoArquivo = {
  versao: number;
  fonte: string;
  observacao: string;
  categorias: string[];
  itens: Repertorio[];
};

const acervo = acervoBruto as AcervoArquivo;

/** Todos os itens do acervo curado, na ordem do arquivo. */
export const REPERTORIOS: Repertorio[] = acervo.itens;
export const FONTE_ACERVO = acervo.fonte;

function semExemplo(r: Repertorio): ItemCartao {
  const copia: Repertorio = { ...r };
  delete copia.exemploDeUso;
  return copia;
}

/** Acervo sem os parágrafos-exemplo — é esta versão que a página entrega ao cliente. */
export function acervoPublico(): RepertorioPublico[] {
  return REPERTORIOS.map((r) => ({ ...semExemplo(r), temExemplo: Boolean(r.exemploDeUso) }));
}

/** Mapa id → parágrafo-exemplo, servido só a quem tem o cookie do Plano Fundador. */
export function exemplosDeUso(): Record<string, ExemploDeUso> {
  const mapa: Record<string, ExemploDeUso> = {};
  for (const r of REPERTORIOS) if (r.exemploDeUso) mapa[r.id] = r.exemploDeUso;
  return mapa;
}

const porId = new Map(REPERTORIOS.map((r) => [r.id, r]));

/** Busca um repertório pelo id. Retorna undefined se o id não existir no acervo. */
export function repertorioPorId(id: string): Repertorio | undefined {
  return porId.get(id);
}

/** Lista de temas (tags) únicos, ordenada alfabeticamente, com contagem. */
export function temasDoAcervo(): { tema: string; total: number }[] {
  const mapa = new Map<string, number>();
  for (const r of REPERTORIOS) for (const t of r.temas) mapa.set(t, (mapa.get(t) ?? 0) + 1);
  return [...mapa.entries()]
    .map(([tema, total]) => ({ tema, total }))
    .sort((a, b) => a.tema.localeCompare(b.tema, "pt-BR"));
}

/**
 * Versão condensada do acervo para o system prompt (spec §9): só id, titulo, temas e uso.
 * Ordem e formato determinísticos para o prompt caching funcionar.
 */
export function acervoCondensado(): string {
  return REPERTORIOS.map(
    (r) => `- ${r.id} | ${r.titulo} | temas: ${r.temas.join(", ")} | uso: ${r.uso.join(", ")}`,
  ).join("\n");
}
