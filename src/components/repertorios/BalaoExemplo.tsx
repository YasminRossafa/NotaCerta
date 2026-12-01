"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Botao } from "@/components/ui/Botao";
import { IconeCadeado } from "@/components/ui/Icones";
import { cn } from "@/lib/cn";
import { useFundador } from "@/lib/fundador-context";
import { PRECO_FUNDADOR_FORMATADO } from "@/lib/freemium";
import { ROTULO_EXEMPLO, type ExemploDeUso, type RepertorioPublico } from "@/lib/repertorios";

const LARGURA = 400;
/** Respiro mínimo entre o balão e a borda da janela. */
const GUTTER = 16;
/** O cabeçalho é uma pílula fixa: o balão não pode subir atrás dele. */
const TOPO_SEGURO = 84;
/** Distância entre o cartão e o balão (onde cabe o rabo). */
const FOLGA = 10;
/** Abaixo disso não há espaço lateral confortável: o balão abre embaixo do cartão. */
const LARGURA_MOBILE = 768;
/** Precisa casar com a duração da transição de saída do painel. */
const SAIDA_MS = 150;
const ATRASO_FECHAR_MS = 120;
const SELETOR_FOCAVEL = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Balão com o parágrafo-exemplo de um repertório: aparece no hover, no foco e
 * no toque do cartão em /repertorios. É recurso do Plano Fundador (spec §13) —
 * quem não é Fundador vê só a prévia bloqueada, e o texto nem chega ao
 * navegador. Item sem exemplo não ganha balão nem foco extra.
 */
export function BalaoExemplo({ item, children }: { item: RepertorioPublico; children: ReactNode }) {
  if (!item.temExemplo) return <>{children}</>;
  return (
    <AncoraBalao id={item.id} titulo={item.titulo}>
      {children}
    </AncoraBalao>
  );
}

function focaveis(raiz: HTMLElement | null): HTMLElement[] {
  return raiz ? [...raiz.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)] : [];
}

let cacheExemplos: Record<string, ExemploDeUso> | null = null;
let buscaEmVoo: Promise<Record<string, ExemploDeUso>> | null = null;

/** Uma requisição por carregamento de página, compartilhada por todos os cartões. */
function buscarExemplos(): Promise<Record<string, ExemploDeUso>> {
  if (cacheExemplos) return Promise.resolve(cacheExemplos);
  const busca =
    buscaEmVoo ??
    (buscaEmVoo = (async () => {
      try {
        const resp = await fetch("/api/repertorios/exemplos");
        const dados = resp.ok
          ? ((await resp.json()) as { exemplos?: Record<string, ExemploDeUso> })
          : {};
        cacheExemplos = dados.exemplos ?? {};
        return cacheExemplos;
      } catch {
        // Deixa uma próxima abertura tentar de novo.
        buscaEmVoo = null;
        return {};
      }
    })());
  return busca;
}

function useExemplo(id: string, ativo: boolean): ExemploDeUso | null {
  const [exemplo, setExemplo] = useState<ExemploDeUso | null>(() => cacheExemplos?.[id] ?? null);

  useEffect(() => {
    if (!ativo || exemplo) return;
    let vivo = true;
    void buscarExemplos().then((mapa) => {
      if (vivo) setExemplo(mapa[id] ?? null);
    });
    return () => {
      vivo = false;
    };
  }, [ativo, exemplo, id]);

  return exemplo;
}

function AncoraBalao({
  id,
  titulo,
  children,
}: {
  id: string;
  titulo: string;
  children: ReactNode;
}) {
  const { fundador, carregando } = useFundador();
  const exemplo = useExemplo(id, fundador);
  const [aberto, setAberto] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [toque, setToque] = useState(false);
  // A âncora fica em estado, não em ref: o balão só pode montar depois que o
  // elemento existe, e isso precisa disparar uma renderização.
  const [ancora, setAncora] = useState<HTMLDivElement | null>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const atrasoRef = useRef<number | null>(null);
  const saidaRef = useRef<number | null>(null);
  const balaoId = useId();

  const montado = aberto || saindo;

  const cancelarAtraso = useCallback(() => {
    if (atrasoRef.current !== null) {
      clearTimeout(atrasoRef.current);
      atrasoRef.current = null;
    }
  }, []);

  const fechar = useCallback(() => {
    cancelarAtraso();
    if (!aberto) return;
    setAberto(false);
    setSaindo(true);
    if (saidaRef.current !== null) clearTimeout(saidaRef.current);
    saidaRef.current = window.setTimeout(() => setSaindo(false), SAIDA_MS);
  }, [aberto, cancelarAtraso]);

  /** Atraso curto para o mouse conseguir atravessar a folga até o balão. */
  const fecharComAtraso = useCallback(() => {
    cancelarAtraso();
    atrasoRef.current = window.setTimeout(fechar, ATRASO_FECHAR_MS);
  }, [cancelarAtraso, fechar]);

  const abrir = useCallback(() => {
    cancelarAtraso();
    if (!carregando) setAberto(true);
  }, [cancelarAtraso, carregando]);

  useEffect(
    () => () => {
      if (atrasoRef.current !== null) clearTimeout(atrasoRef.current);
      if (saidaRef.current !== null) clearTimeout(saidaRef.current);
    },
    [],
  );

  // Esc e toque fora fecham, venham de onde vierem.
  useEffect(() => {
    if (!aberto) return;
    const dentro = (alvo: Node | null) =>
      Boolean(alvo && (ancora?.contains(alvo) || painelRef.current?.contains(alvo)));
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    const aoApontar = (e: globalThis.PointerEvent) => {
      if (!dentro(e.target as Node)) fechar();
    };
    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("pointerdown", aoApontar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("pointerdown", aoApontar);
    };
  }, [aberto, ancora, fechar]);

  const aoApontarBaixo = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") return;
    // Toque em botão/link continua sendo do cartão (copiar, "Como usar", filtros).
    if ((e.target as HTMLElement).closest("a, button, input, select, textarea")) return;
    setToque(true);
    cancelarAtraso();
    if (aberto) fechar();
    else abrir();
  };

  const aoDesfocar = (e: ReactFocusEvent<HTMLDivElement>) => {
    const prox = e.relatedTarget as Node | null;
    if (prox && (ancora?.contains(prox) || painelRef.current?.contains(prox))) return;
    fechar();
  };

  /** Tab a partir do último foco do cartão entra no balão, que vive num portal. */
  const aoTeclarNaAncora = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (!aberto) return;
      fechar();
      ancora?.focus();
      return;
    }
    if (e.key !== "Tab" || e.shiftKey || !aberto || !ancora) return;
    const ordem = [ancora, ...focaveis(ancora)];
    if (ordem.indexOf(document.activeElement as HTMLElement) !== ordem.length - 1) return;
    const destino = focaveis(painelRef.current)[0];
    if (!destino) return;
    e.preventDefault();
    destino.focus();
  };

  /** Sair do balão com Tab devolve o foco para a ordem natural do cartão. */
  const aoTeclarNoPainel = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      fechar();
      ancora?.focus();
      return;
    }
    if (e.key !== "Tab" || !ancora) return;
    const ordem = [ancora, ...focaveis(ancora)];
    fechar();
    (e.shiftKey ? ordem[0] : (ordem.at(-1) ?? ancora)).focus();
  };

  return (
    <div
      ref={setAncora}
      tabIndex={0}
      aria-describedby={montado ? balaoId : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        setToque(false);
        abrir();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") fecharComAtraso();
      }}
      onPointerDown={aoApontarBaixo}
      /* Sem mexer em `toque`: o toque também foca o cartão, e o modo já foi
         decidido em onPointerDown / onPointerEnter. */
      onFocus={abrir}
      onBlur={aoDesfocar}
      onKeyDown={aoTeclarNaAncora}
      className="h-full rounded-[var(--radius-card)]"
    >
      {children}
      {montado && ancora && (
        <Balao
          id={balaoId}
          ancora={ancora}
          painelRef={painelRef}
          visivel={aberto}
          papel={toque ? "dialog" : "tooltip"}
          rotulo={toque ? `Exemplo de uso: ${titulo}` : undefined}
          /* Só a prévia bloqueada precisa receber clique (tem CTA); o balão do
             Fundador é informativo e nunca intercepta clique do cartão. */
          interativo={!fundador}
          aoEntrar={abrir}
          aoSair={fecharComAtraso}
          aoTeclar={aoTeclarNoPainel}
        >
          {!fundador ? (
            <ConteudoBloqueado />
          ) : exemplo ? (
            <ConteudoExemplo exemplo={exemplo} />
          ) : (
            <ConteudoCarregando />
          )}
        </Balao>
      )}
    </div>
  );
}

function Balao({
  id,
  ancora,
  painelRef,
  visivel,
  papel,
  rotulo,
  interativo,
  aoEntrar,
  aoSair,
  aoTeclar,
  children,
}: {
  id: string;
  ancora: HTMLElement;
  painelRef: RefObject<HTMLDivElement | null>;
  visivel: boolean;
  papel: "tooltip" | "dialog";
  rotulo?: string;
  interativo: boolean;
  aoEntrar: () => void;
  aoSair: () => void;
  aoTeclar: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  const [entrou, setEntrou] = useState(false);

  /**
   * Posição escrita direto no elemento (não em estado): o balão é `fixed` e
   * fica preso às bordas da janela. Prefere abrir ao LADO do cartão (direita,
   * ou esquerda se não couber); só cai para embaixo em telas estreitas
   * (< 768px) ou se nenhum dos lados tiver espaço. Reposicionar no scroll sem
   * re-renderizar mantém o acervo inteiro fluido.
   */
  useLayoutEffect(() => {
    const painel = painelRef.current;
    if (!painel) return;

    const posicionar = () => {
      const r = ancora.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = painel;
      const { innerWidth: vw, innerHeight: vh } = window;

      const mobile = vw < LARGURA_MOBILE;
      const espacoDireita = vw - r.right - FOLGA - GUTTER;
      const espacoEsquerda = r.left - FOLGA - GUTTER;

      let lado: "direita" | "esquerda" | "cima" | "baixo";
      if (!mobile && espacoDireita >= w) lado = "direita";
      else if (!mobile && espacoEsquerda >= w) lado = "esquerda";
      else {
        const espacoAbaixo = vh - r.bottom - FOLGA - GUTTER;
        const espacoAcima = r.top - FOLGA - TOPO_SEGURO;
        lado = espacoAbaixo < h && espacoAcima > espacoAbaixo ? "cima" : "baixo";
      }

      let top: number;
      let left: number;
      let cauda: number;

      if (lado === "direita" || lado === "esquerda") {
        top = Math.min(Math.max(r.top, TOPO_SEGURO), Math.max(TOPO_SEGURO, vh - h - GUTTER));
        left = lado === "direita" ? r.right + FOLGA : r.left - FOLGA - w;
        cauda = Math.min(Math.max(r.top + r.height / 2 - top, 20), Math.max(20, h - 20));
      } else {
        left = Math.min(
          Math.max(r.left + r.width / 2 - w / 2, GUTTER),
          Math.max(GUTTER, vw - w - GUTTER),
        );
        top =
          lado === "cima"
            ? Math.max(TOPO_SEGURO, r.top - h - FOLGA)
            : Math.min(r.bottom + FOLGA, Math.max(TOPO_SEGURO, vh - h - GUTTER));
        cauda = Math.min(Math.max(r.left + r.width / 2 - left, 20), Math.max(20, w - 20));
      }

      painel.style.top = `${Math.round(top)}px`;
      painel.style.left = `${Math.round(left)}px`;
      painel.style.setProperty("--cauda", `${Math.round(cauda)}px`);
      painel.setAttribute("data-lado", lado);
    };

    posicionar();
    const quadro = requestAnimationFrame(() => setEntrou(true));
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", posicionar, true);
      window.removeEventListener("resize", posicionar);
    };
  }, [ancora, painelRef]);

  const mostrando = entrou && visivel;

  return createPortal(
    <div
      ref={painelRef}
      id={id}
      role={papel}
      aria-label={rotulo}
      onPointerEnter={aoEntrar}
      onPointerLeave={aoSair}
      onKeyDown={aoTeclar}
      style={{
        width: `min(${LARGURA}px, calc(100vw - ${GUTTER * 2}px))`,
        borderRadius: "30px",
      }}
      className={cn(
        "card group fixed top-0 left-0 z-40 p-4 shadow-[var(--shadow-2)]",
        "origin-top transition-[opacity,transform] duration-150 ease-out",
        "data-[lado=cima]:origin-bottom data-[lado=direita]:origin-left data-[lado=esquerda]:origin-right",
        "motion-reduce:transition-none",
        interativo && mostrando ? "pointer-events-auto" : "pointer-events-none",
        mostrando ? "scale-100 opacity-100" : "scale-[0.97] opacity-0",
      )}
    >
      {children}
      {/* Rabo em formato de balão de pensamento: duas bolhas, não uma flecha. */}
      <span
        aria-hidden="true"
        className={cn(
          "bg-superficie border-borda absolute h-3.5 w-3.5 rounded-full border",
          "group-data-[lado=direita]:top-[var(--cauda,50%)] group-data-[lado=direita]:-left-2 group-data-[lado=direita]:-translate-y-1/2",
          "group-data-[lado=esquerda]:top-[var(--cauda,50%)] group-data-[lado=esquerda]:-right-2 group-data-[lado=esquerda]:-translate-y-1/2",
          "group-data-[lado=baixo]:left-[var(--cauda,50%)] group-data-[lado=baixo]:-top-2 group-data-[lado=baixo]:-translate-x-1/2",
          "group-data-[lado=cima]:left-[var(--cauda,50%)] group-data-[lado=cima]:-bottom-2 group-data-[lado=cima]:-translate-x-1/2",
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "bg-superficie border-borda absolute h-2 w-2 rounded-full border",
          "group-data-[lado=direita]:-left-5 group-data-[lado=direita]:top-[var(--cauda,50%)] group-data-[lado=direita]:translate-y-[calc(-50%+10px)]",
          "group-data-[lado=esquerda]:-right-5 group-data-[lado=esquerda]:top-[var(--cauda,50%)] group-data-[lado=esquerda]:translate-y-[calc(-50%+10px)]",
          "group-data-[lado=baixo]:-top-5 group-data-[lado=baixo]:left-[var(--cauda,50%)] group-data-[lado=baixo]:translate-x-[calc(-50%-10px)]",
          "group-data-[lado=cima]:-bottom-5 group-data-[lado=cima]:left-[var(--cauda,50%)] group-data-[lado=cima]:translate-x-[calc(-50%-10px)]",
        )}
      />
    </div>,
    document.body,
  );
}

function ConteudoExemplo({ exemplo }: { exemplo: ExemploDeUso }) {
  const corte = exemplo.texto.indexOf(exemplo.destaque);
  const antes = corte < 0 ? exemplo.texto : exemplo.texto.slice(0, corte);
  const depois = corte < 0 ? "" : exemplo.texto.slice(corte + exemplo.destaque.length);

  return (
    <>
      <p className="text-azul text-[11px] font-extrabold tracking-wide uppercase">
        {ROTULO_EXEMPLO[exemplo.tipo]}
      </p>
      <p className="text-slate mt-1 text-xs">
        <span className="text-navy font-bold">Tema:</span> {exemplo.tema}
      </p>
      <p className="text-navy mt-2.5 text-sm leading-relaxed">
        {antes}
        {corte >= 0 && <span className="text-azul font-semibold">{exemplo.destaque}</span>}
        {depois}
      </p>
      <p className="text-slate border-borda mt-3 border-t pt-2 text-[11px] leading-snug">
        Modelo para estudo: adapte ao seu tema, não copie.
      </p>
    </>
  );
}

/** Larguras das barras que fazem as vezes do parágrafo (prévia e carregamento). */
const BARRAS = ["100%", "92%", "97%", "64%"];

function ConteudoCarregando() {
  return (
    <div className="space-y-2" role="status">
      <span className="sr-only">Carregando o exemplo…</span>
      {BARRAS.map((largura) => (
        <div key={largura} style={{ width: largura }} className="nc-esqueleto h-2.5" />
      ))}
    </div>
  );
}

/** Prévia bloqueada: barras borradas no lugar do parágrafo — nada do texto real. */
function ConteudoBloqueado() {
  return (
    <>
      <div className="nc-borrado space-y-2" aria-hidden="true">
        {BARRAS.map((largura) => (
          <div
            key={largura}
            style={{ width: largura }}
            className="bg-slate/35 h-2.5 rounded-full"
          />
        ))}
      </div>
      <div className="mt-3.5 flex flex-col items-center gap-2 text-center">
        <span className="bg-ambar-claro text-ambar-texto flex h-9 w-9 items-center justify-center rounded-full">
          <IconeCadeado width={18} height={18} />
        </span>
        <p className="text-navy text-sm font-bold">Exclusivo do Plano Fundador</p>
        <p className="text-slate text-xs leading-snug">
          Veja como citar este repertório em um parágrafo de exemplo, com a frase da citação
          destacada.
        </p>
        <Botao href="/precos#plano-fundador" tamanho="sm" className="mt-1">
          Desbloqueie com o Plano Fundador por {PRECO_FUNDADOR_FORMATADO}
        </Botao>
      </div>
    </>
  );
}
