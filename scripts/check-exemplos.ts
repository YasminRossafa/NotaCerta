/**
 * Conferência do acervo (data/repertorios.json): para cada item com
 * `exemploDeUso`, verifica que `destaque` é um trecho exato de `texto` e que
 * `tipo` está entre os `uso` do item. Lista também os itens sem exemplo.
 *
 * Rodar da raiz do repositório: npm run check:exemplos
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type Item = {
  id: string;
  uso: string[];
  exemploDeUso?: { tipo: string; tema: string; texto: string; destaque: string };
};

const caminho = resolve(process.cwd(), "data/repertorios.json");
const { itens } = JSON.parse(readFileSync(caminho, "utf8")) as { itens: Item[] };

const problemas: string[] = [];
const semExemplo: string[] = [];

for (const item of itens) {
  const ex = item.exemploDeUso;
  if (!ex) {
    semExemplo.push(item.id);
    continue;
  }
  if (!ex.texto.includes(ex.destaque)) {
    problemas.push(`${item.id}: "destaque" não é um trecho exato de "texto"`);
  }
  if (!item.uso.includes(ex.tipo)) {
    problemas.push(`${item.id}: tipo "${ex.tipo}" não está em uso [${item.uso.join(", ")}]`);
  }
  if (!ex.tema.trim()) problemas.push(`${item.id}: "tema" vazio`);
}

console.log(
  `${itens.length} itens no acervo, ${itens.length - semExemplo.length} com exemploDeUso.`,
);

if (semExemplo.length > 0) {
  console.log(`\nSem exemploDeUso (${semExemplo.length}): ${semExemplo.join(", ")}`);
}

if (problemas.length > 0) {
  console.error(`\n${problemas.length} problema(s):`);
  for (const p of problemas) console.error(`  - ${p}`);
  process.exitCode = 1;
} else {
  console.log("\nNenhum problema encontrado.");
}
