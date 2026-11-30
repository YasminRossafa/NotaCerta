import { NextResponse, type NextRequest } from "next/server";
import { exemplosDeUso } from "@/lib/acervo";
import { COOKIE_FUNDADOR, verificarCookie } from "@/lib/server/fundador";

/**
 * /api/repertorios/exemplos — parágrafos-exemplo do acervo (spec §13), recurso do Plano
 * Fundador. O gate é aqui, no servidor: a página /repertorios é estática e manda ao
 * navegador só o acervo sem exemplos, então quem não tem o cookie assinado nunca recebe
 * o texto — nem no HTML, nem no DOM.
 */
export async function GET(request: NextRequest) {
  let fundador = false;
  try {
    fundador = verificarCookie(request.cookies.get(COOKIE_FUNDADOR)?.value);
  } catch {
    fundador = false;
  }

  if (!fundador) {
    const negado = NextResponse.json({ erro: "Recurso do Plano Fundador." }, { status: 403 });
    negado.headers.set("Cache-Control", "no-store");
    return negado;
  }

  const res = NextResponse.json({ exemplos: exemplosDeUso() });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
