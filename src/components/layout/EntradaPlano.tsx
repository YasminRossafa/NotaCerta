"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconeCheck, IconeChevron } from "@/components/ui/Icones";
import { cn } from "@/lib/cn";
import { useFundador } from "@/lib/fundador-context";

type Props = {
  ativo: boolean;
  variante?: "desktop" | "mobile";
  className?: string;
};

/**
 * Entrada única de "Planos" no menu (spec: nada de botão duplicado). Enquanto o aluno não é
 * Fundador, é só um link para /precos — onde fica a comparação de planos e o desbloqueio por
 * e-mail. Com o Plano Fundador ativo (useFundador), a mesma entrada vira um indicador
 * "Fundador ✓" com um menu (histórico, sair do plano).
 */
export function EntradaPlano({ ativo, variante = "desktop", className }: Props) {
  const { fundador, carregando, sair } = useFundador();
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  const classesBase =
    variante === "mobile"
      ? "flex min-h-[48px] items-center rounded-2xl px-4 font-semibold transition-colors"
      : "inline-flex min-h-[44px] items-center rounded-full px-3.5 text-sm font-semibold transition-colors";
  const classesInativo =
    variante === "mobile"
      ? "text-navy hover:bg-cinza-fundo"
      : "text-slate hover:bg-azul-claro hover:text-azul-escuro";

  if (carregando) return null;

  if (!fundador) {
    return (
      <Link
        href="/precos"
        aria-current={ativo ? "page" : undefined}
        className={cn(classesBase, ativo ? "bg-azul-claro text-azul-escuro" : classesInativo, className)}
      >
        Planos
      </Link>
    );
  }

  return (
    <div ref={ref} className={cn("relative", variante === "mobile" && "w-full", className)}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        className={cn(
          classesBase,
          "bg-azul-claro text-azul-escuro gap-1.5",
          variante === "mobile" && "w-full justify-between",
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <IconeCheck width={14} height={14} aria-hidden="true" />
          Fundador
        </span>
        <IconeChevron
          width={14}
          height={14}
          aria-hidden="true"
          className={cn("transition-transform", aberto && "rotate-180")}
        />
      </button>

      {aberto && (
        <div
          role="menu"
          aria-label="Plano Fundador"
          className={cn(
            "bg-superficie border-borda z-10 rounded-2xl border p-1.5 shadow-[var(--shadow-2)]",
            variante === "mobile" ? "mt-1 w-full" : "absolute right-0 mt-2 w-48",
          )}
        >
          <Link
            href="/evolucao"
            role="menuitem"
            onClick={() => setAberto(false)}
            className="text-navy hover:bg-cinza-fundo flex min-h-[40px] items-center rounded-xl px-3 text-sm font-medium"
          >
            Histórico — Minha evolução
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              void sair();
            }}
            className="text-slate hover:bg-cinza-fundo flex min-h-[40px] w-full items-center rounded-xl px-3 text-left text-sm font-medium"
          >
            Sair do plano
          </button>
        </div>
      )}
    </div>
  );
}
