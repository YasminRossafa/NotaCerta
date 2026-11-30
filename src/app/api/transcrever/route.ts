import { NextResponse, type NextRequest } from "next/server";
import { EntradaImagemSchema, type ErroApi } from "@/lib/schema";
import { ErroCorretor, transcreverFoto } from "@/lib/server/corretor";
import { chaveConfigurada } from "@/lib/ai/provider";
import { COOKIE_DISPOSITIVO, cookieDispositivo, gerarIdDispositivo } from "@/lib/server/rate-limit";

/**
 * POST /api/transcrever — spec Step 2: 1º passo do fluxo de foto (lê a letra do aluno e
 * devolve texto puro para revisão). NÃO consome a cota mensal de correções — só
 * /api/corrigir consome (spec: "a transcrição não deve contar como uma das 2 correções").
 * Mesmo ponto de contato único com a IA (via lib/server/corretor.ts); não loga o conteúdo
 * da imagem/transcrição (spec §14).
 */

export const maxDuration = 60;

const STATUS_POR_ERRO: Record<ErroCorretor["codigo"], number> = {
  configuracao: 500,
  api_indisponivel: 503,
  saida_invalida: 502,
  entrada_invalida: 400,
  imagem_ilegivel: 422,
  tempo_esgotado: 504,
  limite_provedor: 429,
};

function responderErro(corpo: ErroApi, status: number, cookie?: string): NextResponse<ErroApi> {
  const res = NextResponse.json(corpo, { status });
  if (cookie) res.headers.set("Set-Cookie", cookie);
  return res;
}

export async function POST(request: NextRequest) {
  let idDispositivo = request.cookies.get(COOKIE_DISPOSITIVO)?.value;
  let cookieNovo: string | undefined;
  if (!idDispositivo || !/^[0-9a-f-]{36}$/i.test(idDispositivo)) {
    idDispositivo = gerarIdDispositivo();
    cookieNovo = cookieDispositivo(idDispositivo);
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return responderErro(
      { erro: "entrada_invalida", mensagem: "Corpo da requisição inválido (JSON esperado)." },
      400,
      cookieNovo,
    );
  }

  const entrada = EntradaImagemSchema.safeParse(json);
  if (!entrada.success) {
    return responderErro(
      {
        erro: "entrada_invalida",
        mensagem: entrada.error.issues[0]?.message ?? "Dados inválidos.",
      },
      400,
      cookieNovo,
    );
  }

  if (!chaveConfigurada()) {
    return responderErro(
      { erro: "configuracao", mensagem: "Servidor sem chave da API configurada." },
      500,
      cookieNovo,
    );
  }

  try {
    const texto = await transcreverFoto(entrada.data.imagemBase64, entrada.data.imagemMime);
    const res = NextResponse.json({ texto }, { status: 200 });
    if (cookieNovo) res.headers.set("Set-Cookie", cookieNovo);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    const erro =
      e instanceof ErroCorretor
        ? e
        : new ErroCorretor("api_indisponivel", "Falha inesperada ao transcrever.");
    console.error(`[api/transcrever] ${erro.codigo}: ${erro.message}`);
    return responderErro(
      { erro: erro.codigo, mensagem: erro.message },
      STATUS_POR_ERRO[erro.codigo],
      cookieNovo,
    );
  }
}
