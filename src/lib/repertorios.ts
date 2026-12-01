/** Categorias do acervo (spec §8.6). */
export const CATEGORIAS = [
  "filme",
  "conto-fabula",
  "obra-br",
  "obra-estrangeira",
  "fato-historico",
  "filosofia",
  "sociologia",
  "dado",
  "conceito",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  filme: "Filme",
  "conto-fabula": "Conto / fábula",
  "obra-br": "Obra brasileira",
  "obra-estrangeira": "Obra estrangeira",
  "fato-historico": "Fato histórico",
  filosofia: "Filosofia",
  sociologia: "Sociologia",
  dado: "Fonte de dados",
  conceito: "Conceito",
};

export type UsoRepertorio = "introducao" | "d1" | "d2";
export const ROTULO_USO: Record<UsoRepertorio, string> = {
  introducao: "Introdução",
  d1: "D1",
  d2: "D2",
};
export const DESCRICAO_USO: Record<UsoRepertorio, string> = {
  introducao: "Contextualização na introdução",
  d1: "Citação científica, dado ou fato (D1)",
  d2: "Citação filosófica, sociológica ou literária (D2)",
};

/** Rótulo do balão de exemplo em /repertorios (recurso do Plano Fundador). */
export const ROTULO_EXEMPLO: Record<UsoRepertorio, string> = {
  introducao: "Exemplo em introdução",
  d1: "Exemplo em Desenvolvimento 1",
  d2: "Exemplo em Desenvolvimento 2",
};

/**
 * Parágrafo-modelo que cita o repertório (acervo v2). `destaque` é um trecho
 * exato de `texto` — a frase em que o repertório entra. `rascunho` marca o que
 * ainda não passou pela revisão do professor.
 */
export type ExemploDeUso = {
  tipo: UsoRepertorio;
  tema: string;
  texto: string;
  destaque: string;
  rascunho?: boolean;
};

export type Repertorio = {
  id: string;
  titulo: string;
  autor?: string;
  categoria: Categoria;
  resumo: string;
  comoUsar: string;
  temas: string[];
  uso: UsoRepertorio[];
  /** Ausente em itens ainda sem parágrafo-exemplo: o balão simplesmente não aparece. */
  exemploDeUso?: ExemploDeUso;
};

/**
 * Item como ele vai para o navegador: sem o parágrafo-exemplo, que é do Plano
 * Fundador e só sai por /api/repertorios/exemplos, com o cookie conferido. Só
 * `temExemplo` viaja, para a UI saber se existe balão para aquele item.
 */
export type RepertorioPublico = Omit<Repertorio, "exemploDeUso"> & { temExemplo: boolean };

/** O que o CartaoRepertorio precisa — serve tanto para o item completo quanto para o público. */
export type ItemCartao = Omit<Repertorio, "exemploDeUso">;

/** Minúsculas, sem acento — usado no filtro do /repertorios e na shortlist do corretor. */
export function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Filtro de busca usado na página /repertorios (cliente). */
export function filtrarRepertorios<T extends ItemCartao>(
  itens: T[],
  { busca, categoria, tema }: { busca?: string; categoria?: Categoria | ""; tema?: string },
): T[] {
  const q = busca ? normalizar(busca.trim()) : "";
  return itens.filter((r) => {
    if (categoria && r.categoria !== categoria) return false;
    if (tema && !r.temas.includes(tema)) return false;
    if (!q) return true;
    const alvo = normalizar(
      [r.titulo, r.autor ?? "", r.resumo, r.comoUsar, r.temas.join(" ")].join(" "),
    );
    return alvo.includes(q);
  });
}
