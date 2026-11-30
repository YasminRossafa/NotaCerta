"use client";

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useTema } from "@/lib/tema";

type Familia = "menu" | "completa";
type Variante = "clara" | "escura";

/**
 * Logo do projeto (arquivos em /public, fundo transparente).
 *
 * NOTA: `logo-menu-claro.png` não foi entregue — a variante clara de "menu" usa
 * `logo-completa-claro.png` (mesma arte, proporção quase idêntica) como substituta
 * até o arquivo correto chegar.
 */
const ARQUIVOS: Record<Familia, Record<Variante, { src: string; w: number; h: number }>> = {
  menu: {
    clara: { src: "/logo-completa-claro.png", w: 2376, h: 654 },
    escura: { src: "/logo-menu-escuro.png", w: 3168, h: 888 },
  },
  completa: {
    clara: { src: "/logo-completa-claro.png", w: 2376, h: 654 },
    escura: { src: "/logo-completa-escuro.png", w: 2376, h: 666 },
  },
};

export function Logo({
  className,
  familia = "menu",
  variante,
}: {
  className?: string;
  /** "menu" (cabeçalho, acompanha o tema) ou "completa" (rodapé, sempre sobre fundo escuro). */
  familia?: Familia;
  /** Sem valor, segue o tema do site. */
  variante?: Variante;
}) {
  const tema = useTema();
  const efetiva: Variante = variante ?? (tema === "escuro" ? "escura" : "clara");
  const arquivo = ARQUIVOS[familia][efetiva];

  return (
    <Link
      href="/"
      className={cn("inline-flex shrink-0 items-center", className)}
      aria-label="NotaCerta — página inicial"
    >
      <Image
        src={arquivo.src}
        alt="NotaCerta"
        width={arquivo.w}
        height={arquivo.h}
        priority
        sizes="280px"
        className={cn(
          "w-auto",
          familia === "menu" ? "h-8 md:h-10 lg:h-11" : "h-9",
        )}
      />
    </Link>
  );
}
