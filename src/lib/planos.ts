/**
 * Fonte única dos planos (nome, preço, benefícios): usada em "/" e em "/precos" para que as
 * duas seções nunca divirjam (spec §18.4).
 */

import { PRECO_FUNDADOR_FORMATADO } from "@/lib/freemium";

export const PLANO_GRATIS_NOME = "Grátis";
export const PLANO_GRATIS_PRECO = "R$ 0";
export const PLANO_GRATIS_BENEFICIOS = [
  "2 correções completas por mês",
  "Nota estimada e 5 competências",
  "Apontamentos com motivo em todos os parágrafos",
  "1 reescrita (parágrafo mais crítico)",
  "Resumo do professor",
] as const;

export const PLANO_FUNDADOR_NOME = "Plano Fundador";
export const PLANO_FUNDADOR_PRECO = PRECO_FUNDADOR_FORMATADO;
export const PLANO_FUNDADOR_BENEFICIOS = [
  "Correções ilimitadas",
  "Todas as reescritas, parágrafo por parágrafo",
  "Repertório completo para cada tema",
  "Veja como citar cada repertório em um parágrafo de exemplo",
  "Histórico e progresso entre correções",
  "Exportar a correção em PDF",
] as const;
