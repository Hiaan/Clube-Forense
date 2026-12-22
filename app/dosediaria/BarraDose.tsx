"use client";

// A barra de compra do rodapé, nas cores do grupo. Entra quando a capa sai de
// vista e some quando a oferta aparece, para não repetir o botão da tela.

import { useEffect, useState } from "react";

import BotaoWhatsApp from "../black/BotaoWhatsApp";
import { reaisComCentavos } from "../black/oferta";
import { useEscolha } from "./Escolha";
import { DESCONTO } from "./oferta";

export default function BarraDose() {
  const { opcao } = useEscolha();
  const linha = opcao
    ? `${opcao.titulo}: ${opcao.preco.parcelas}x de ${reaisComCentavos(opcao.preco.parcela)}`
    : `${DESCONTO} para o grupo: escolha o seu estado ou só Medicina Legal`;
  const [vistos, setVistos] = useState<Record<string, boolean>>({ capa: true });

  useEffect(() => {
    const obs = new IntersectionObserver((entradas) =>
      setVistos((v) => ({
        ...v,
        ...Object.fromEntries(
          entradas.map((e) => [e.target.id, e.isIntersecting]),
        ),
      })),
    );
    for (const id of ["capa", "oferta"]) {
      const alvo = document.getElementById(id);
      if (alvo) obs.observe(alvo);
    }
    return () => obs.disconnect();
  }, []);

  const visivel = !vistos.capa && !vistos.oferta;

  return (
    <>
      <BotaoWhatsApp
        elevado={visivel}
        mensagem="Olá! Vim do grupo Dose Diária e quero saber mais sobre os cursos."
      />
      <div
        data-barra
        inert={!visivel}
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-[#c4e6ee]/20 bg-[#062733] transition-transform duration-300 ${
          visivel ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-white">
            {linha}
          </p>
          <a
            href="#oferta"
            className="shrink-0 rounded-xl bg-[#c4203a] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#d92f49]"
          >
            Ver a oferta
          </a>
        </div>
      </div>
    </>
  );
}
