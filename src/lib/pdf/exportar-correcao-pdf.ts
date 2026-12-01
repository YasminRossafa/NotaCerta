import { pdf } from "@react-pdf/renderer";
import { construirDocumentoCorrecao, nomeArquivoPdf } from "@/lib/pdf/documento-correcao";
import type { Gating } from "@/lib/gating";
import type { Correcao } from "@/lib/schema";

/**
 * Gera o PDF da correção e dispara o download no navegador. Só é chamado via `import()`
 * dinâmico (no clique de "Exportar PDF") — `@react-pdf/renderer` e o acervo completo (para
 * resolver título dos repertórios) ficam fora do bundle principal de /resultado.
 */
export async function exportarCorrecaoPdf({
  correcao,
  gating,
  geradoEm,
}: {
  correcao: Correcao;
  gating: Gating;
  geradoEm: Date;
}): Promise<void> {
  const blob = await pdf(construirDocumentoCorrecao({ correcao, gating, geradoEm })).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivoPdf(correcao.tema, geradoEm);
  document.body.appendChild(a);
  a.click();
  a.remove();
  // O clique dispara o download de forma assíncrona no navegador; revogar a URL cedo demais
  // (ex.: no mesmo tick) pode invalidar o blob antes do download realmente começar.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
