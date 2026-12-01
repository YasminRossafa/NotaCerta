"use client";

import { useEffect, useState } from "react";

/**
 * Overlay exibido enquanto a correção real roda na API. As mensagens giram para
 * dar conta do tempo de espera (a API não transmite progresso); o overlay sai
 * sozinho quando a chamada termina e a navegação para /resultado acontece.
 */
const MENSAGENS = [
  "Lendo sua introdução...",
  "Conferindo a estrutura...",
  "Analisando as competências...",
  "Montando a reescrita...",
];

/** A última mensagem fica até a resposta chegar — a correção leva cerca de um minuto. */
const MS_POR_MENSAGEM = 6000;

type Props = {
  /** "transcrevendo": lendo a foto (passo 1, rápido). "corrigindo" (padrão): correção pelo método. */
  variante?: "corrigindo" | "transcrevendo";
};

export function OverlayCorrigindo({ variante = "corrigindo" }: Props) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (variante !== "corrigindo") return;
    const t = window.setInterval(
      () => setI((v) => Math.min(v + 1, MENSAGENS.length - 1)),
      MS_POR_MENSAGEM,
    );
    return () => window.clearInterval(t);
  }, [variante]);

  // Trava a rolagem do fundo enquanto o overlay está aberto.
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[99] grid place-items-center bg-[rgb(11_18_32/.72)] p-5 backdrop-blur-lg"
    >
      <div className="bg-superficie max-w-sm min-w-[300px] rounded-3xl px-8 py-9 text-center shadow-[var(--shadow-3)]">
        <div className="border-azul-claro border-t-azul mx-auto mb-5 h-[54px] w-[54px] animate-spin rounded-full border-[6px] motion-reduce:animate-none" />
        {variante === "transcrevendo" ? (
          <>
            <b className="text-navy block text-lg">Lendo sua redação...</b>
            <p className="text-slate mt-2 text-sm leading-relaxed">
              Estamos lendo sua letra com cuidado. Leva só alguns segundos.
            </p>
          </>
        ) : (
          <>
            <b className="text-navy block text-lg">{MENSAGENS[i]}</b>
            <p className="text-slate mt-2 text-sm leading-relaxed">
              Corrigindo pelo método, competência por competência. Leva cerca de um minuto.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
