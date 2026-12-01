import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { repertorioPorId } from "@/lib/acervo";
import { CODIGOS_COMPETENCIA, COMPETENCIAS } from "@/lib/competencias";
import type { Gating } from "@/lib/gating";
import { ROTULO_PARAGRAFO, type Correcao, type Paragrafo } from "@/lib/schema";
import { ROTULO_STATUS } from "@/lib/status-paragrafo";

/**
 * PDF de exportação da correção (spec: documento de texto, não a página impressa). Framework-
 * agnóstico de propósito — nada aqui toca o DOM — para poder ser chamado tanto do navegador
 * (`exportar-correcao-pdf.ts`) quanto de um script Node em teste/verificação.
 */

const COR_TEXTO = "#111827";
const COR_SLATE = "#475569";
const COR_DESTAQUE = "#1e3a8a";
const COR_LINHA = "#cbd5e1";
const COR_VERDE = "#166534";
const COR_VERMELHO = "#b91c1c";

const estilos = StyleSheet.create({
  // SEM lineHeight aqui (ou em qualquer estilo que afete o texto corrido): numa combinação
  // específica desta versão do @react-pdf/renderer, lineHeight != 1 em qualquer lugar da página
  // faz o rodapé fixo com `render` (numeração de página) simplesmente não aparecer, sem erro
  // algum. O espaçamento de leitura vem de margens entre blocos, não de lineHeight.
  pagina: {
    paddingTop: "2cm",
    paddingBottom: "2.4cm",
    paddingHorizontal: "2cm",
    fontFamily: "Helvetica",
    fontSize: 11,
    color: COR_TEXTO,
  },
  tituloPrincipal: { fontSize: 16, fontFamily: "Helvetica-Bold", color: COR_DESTAQUE },
  meta: { fontSize: 10, color: COR_SLATE, marginTop: 2 },
  hr: { borderBottomWidth: 1, borderBottomColor: COR_LINHA, marginTop: 10, marginBottom: 10 },
  hrFraco: { borderBottomWidth: 0.5, borderBottomColor: COR_LINHA, marginVertical: 6 },
  h2: { fontSize: 13, fontFamily: "Helvetica-Bold", color: COR_DESTAQUE, marginBottom: 6 },
  h3: { fontSize: 12, fontFamily: "Helvetica-Bold", color: COR_TEXTO },
  rotuloCampo: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 2 },
  texto: { fontSize: 11, color: COR_TEXTO },
  textoSlate: { fontSize: 10.5, color: COR_SLATE },
  linhaTabela: { flexDirection: "row", paddingVertical: 4, gap: 8 },
  linhaTabelaCabecalho: {
    flexDirection: "row",
    paddingBottom: 4,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: COR_LINHA,
  },
  celulaComp: { width: "16%", fontFamily: "Helvetica-Bold", fontSize: 10.5 },
  celulaNota: { width: "12%", fontSize: 10.5 },
  celulaComentario: { width: "72%", fontSize: 10.5 },
  itemApontamento: { marginTop: 6 },
  itemChecklist: { flexDirection: "row", gap: 4, marginTop: 2 },
  rodape: {
    position: "absolute",
    bottom: "1cm",
    left: "2cm",
    right: "2cm",
    fontSize: 9,
    color: COR_SLATE,
    textAlign: "center",
  },
});

const FORMATADOR_DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

function Rodape() {
  return (
    <Text
      style={estilos.rodape}
      fixed
      render={({ pageNumber, totalPages }) => `NotaCerta · página ${pageNumber} de ${totalPages}`}
    />
  );
}

function Cabecalho({ correcao, geradoEm }: { correcao: Correcao; geradoEm: Date }) {
  return (
    <View wrap={false}>
      <Text style={estilos.tituloPrincipal}>NotaCerta — Correção de redação</Text>
      <Text style={estilos.meta}>{FORMATADOR_DATA.format(geradoEm)}</Text>
      <Text style={estilos.meta}>
        Tema: {correcao.tema}
        {correcao.temaDetectado ? " (identificado automaticamente)" : ""}
      </Text>
      <View style={estilos.hr} />
    </View>
  );
}

function TabelaCompetencias({ correcao }: { correcao: Correcao }) {
  return (
    <View wrap={false}>
      <Text style={estilos.h2}>
        Nota total:{" "}
        {correcao.completa ? `${correcao.notaTotal}/1000` : "não estimada (redação incompleta)"}
      </Text>
      <View style={estilos.linhaTabelaCabecalho}>
        <Text style={estilos.celulaComp}>Competência</Text>
        <Text style={estilos.celulaNota}>Nota</Text>
        <Text style={estilos.celulaComentario}>Comentário</Text>
      </View>
      {CODIGOS_COMPETENCIA.map((c) => {
        const comp = correcao.competencias[c];
        return (
          <View key={c} style={estilos.linhaTabela} wrap={false}>
            <Text style={estilos.celulaComp}>
              {COMPETENCIAS[c].sigla} — {COMPETENCIAS[c].nome}
            </Text>
            <Text style={estilos.celulaNota}>{comp.nota}/200</Text>
            <Text style={estilos.celulaComentario}>{comp.justificativa}</Text>
          </View>
        );
      })}
      <View style={estilos.hr} />
    </View>
  );
}

function BlocoParagrafo({
  paragrafo,
  indice,
  gating,
}: {
  paragrafo: Paragrafo;
  indice: number;
  gating: Gating;
}) {
  const mostrarReescrita = gating.reescritaLiberada(indice);
  const repertorioUsado = paragrafo.repertorioUsadoId
    ? repertorioPorId(paragrafo.repertorioUsadoId)
    : undefined;

  return (
    <View>
      <View wrap={false}>
        <Text style={estilos.h2}>{ROTULO_PARAGRAFO[paragrafo.tipo]}</Text>
        <Text style={estilos.textoSlate}>Status: {ROTULO_STATUS[paragrafo.status]}</Text>
        <Text style={estilos.rotuloCampo}>Texto original</Text>
        <Text style={estilos.texto}>
          {paragrafo.textoOriginal || "Parágrafo não encontrado na redação."}
        </Text>
      </View>

      {paragrafo.apontamentos.length > 0 && (
        <View>
          <Text style={estilos.rotuloCampo}>Apontamentos</Text>
          {paragrafo.apontamentos.map((a, i) => (
            <View key={i} style={estilos.itemApontamento} wrap={false}>
              <Text style={estilos.texto}>
                {`${i + 1}. "${a.trecho}" — ${a.problema} (${a.competencia.toUpperCase()})`}
              </Text>
              <Text style={estilos.textoSlate}>{a.motivo}</Text>
            </View>
          ))}
        </View>
      )}

      {mostrarReescrita && paragrafo.reescrita && (
        <View>
          <Text style={estilos.rotuloCampo}>Versão seguindo o método</Text>
          <Text style={estilos.texto}>{paragrafo.reescrita}</Text>
          {repertorioUsado && (
            <Text style={[estilos.textoSlate, { marginTop: 2 }]}>
              Repertório usado: {repertorioUsado.titulo}
            </Text>
          )}
        </View>
      )}
      {mostrarReescrita && !paragrafo.reescrita && paragrafo.reescritaIndisponivel && (
        <View>
          <Text style={estilos.rotuloCampo}>Versão seguindo o método</Text>
          <Text style={estilos.textoSlate}>Reescrita indisponível para este parágrafo.</Text>
        </View>
      )}

      <View wrap={false}>
        <Text style={estilos.rotuloCampo}>Checklist do modelo</Text>
        {paragrafo.checklistModelo.map((item, i) => (
          <View key={i} style={estilos.itemChecklist}>
            <Text style={{ color: item.ok ? COR_VERDE : COR_VERMELHO, fontSize: 10.5 }}>
              {item.ok ? "✓" : "✗"}
            </Text>
            <Text style={estilos.textoSlate}>
              {item.item}
              {!item.ok && item.observacao ? ` — ${item.observacao}` : ""}
            </Text>
          </View>
        ))}
      </View>
      <View style={estilos.hrFraco} />
    </View>
  );
}

function SecaoRepertorios({ correcao, gating }: { correcao: Correcao; gating: Gating }) {
  const itens = correcao.repertorioSugestoes
    .map((s, i) => ({
      sugestao: s,
      item: repertorioPorId(s.id),
      liberado: gating.repertorioLiberado(i),
    }))
    .filter((r) => r.item && r.liberado);

  return (
    <View>
      <Text style={estilos.h2}>Repertórios sugeridos</Text>
      {itens.length === 0 ? (
        <Text style={estilos.textoSlate}>Nenhum repertório do acervo sugerido para este tema.</Text>
      ) : (
        itens.map(({ sugestao, item }, i) => (
          <View key={sugestao.id} style={{ marginTop: i === 0 ? 0 : 4 }} wrap={false}>
            <Text style={estilos.texto}>
              <Text style={{ fontFamily: "Helvetica-Bold" }}>{item!.titulo}</Text>
              {item!.autor ? ` (${item!.autor})` : ""} — {sugestao.porqueCombina}
            </Text>
          </View>
        ))
      )}
      <View style={estilos.hr} />
    </View>
  );
}

export function construirDocumentoCorrecao({
  correcao,
  gating,
  geradoEm,
}: {
  correcao: Correcao;
  gating: Gating;
  geradoEm: Date;
}) {
  return (
    <Document>
      <Page size="A4" style={estilos.pagina}>
        <Cabecalho correcao={correcao} geradoEm={geradoEm} />
        <TabelaCompetencias correcao={correcao} />
        {correcao.paragrafos.map((p, i) => (
          <BlocoParagrafo key={`${p.tipo}-${i}`} paragrafo={p} indice={i} gating={gating} />
        ))}
        <SecaoRepertorios correcao={correcao} gating={gating} />
        <View wrap={false}>
          <Text style={estilos.h2}>Resumo</Text>
          <Text style={estilos.texto}>{correcao.resumoProfessor}</Text>
        </View>
        <View style={estilos.hr} />
        <Text style={estilos.textoSlate}>
          Correção automática baseada no método da apostila do CEC. Use como guia de estudo.
        </Text>
        <Rodape />
      </Page>
    </Document>
  );
}

/** Remove acento/pontuação e corta — formato do nome de arquivo pedido no spec. */
export function nomeArquivoPdf(tema: string, data: Date): string {
  const semAcento = tema
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  const temaCurto = (semAcento || "redacao").slice(0, 40).trim();
  const dataStr = data.toISOString().slice(0, 10);
  return `NotaCerta - Correcao - ${temaCurto} - ${dataStr}.pdf`;
}
