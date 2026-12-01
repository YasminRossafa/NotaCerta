"use client";

import type { ReactNode } from "react";
import { Botao } from "@/components/ui/Botao";
import { IconeCadeado } from "@/components/ui/Icones";
import { cn } from "@/lib/cn";
import { PRECO_FUNDADOR_FORMATADO } from "@/lib/freemium";

/**
 * Envolve conteúdo do plano pago: mostra borrado, sem seleção, com cadeado e CTA (spec §13).
 */
export function Bloqueado({
  children,
  rotulo,
  aoPedirUpgrade,
  className,
}: {
  children: ReactNode;
  rotulo: string;
  aoPedirUpgrade: () => void;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-xl", className)}>
      <div className="nc-borrado" aria-hidden="true">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-superficie/70 p-4 text-center">
        <span className="text-azul-escuro flex h-10 w-10 items-center justify-center rounded-full bg-superficie shadow">
          <IconeCadeado />
        </span>
        <p className="text-navy max-w-xs text-sm font-medium">{rotulo}</p>
        <Botao tamanho="sm" onClick={aoPedirUpgrade}>
          Desbloqueie com o Plano Fundador por {PRECO_FUNDADOR_FORMATADO}
        </Botao>
      </div>
    </div>
  );
}
