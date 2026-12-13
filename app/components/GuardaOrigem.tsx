"use client";

// Em toda página: guarda de onde a pessoa veio (ver rastro.ts).

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { guardarOrigem } from "./rastro";

export default function GuardaOrigem() {
  const rota = usePathname();
  useEffect(() => {
    guardarOrigem();
  }, [rota]);
  return null;
}
