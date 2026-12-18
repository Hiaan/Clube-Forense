// A ficha do concurso da PC-TO, no lugar da faixa de editais do preparatório
// geral, com os dados do edital (banca, remuneração, inscrições, prova,
// etapas e cidades).

import { reaisComCentavos } from "../black/oferta";
import { DADOS_TO } from "./dados";

const NUMEROS = [
  { valor: reaisComCentavos(DADOS_TO.subsidio), rotulo: "remuneração inicial do perito oficial" },
  { valor: DADOS_TO.inscricoes, rotulo: `inscrições no ${DADOS_TO.banca} · taxa ${DADOS_TO.taxa}` },
  { valor: DADOS_TO.provaEm, rotulo: "provas objetivas e discursiva" },
];

export default function SecaoConcursoTO() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {NUMEROS.map((n) => (
          <div key={n.rotulo} className="card-white p-5 text-center">
            <p className="text-2xl font-black tracking-tight text-gray-900 sm:text-3xl">
              {n.valor}
            </p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
              {n.rotulo}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card-white p-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#b38f00]">
            as etapas do edital
          </p>
          <ol className="mt-4 space-y-2.5">
            {DADOS_TO.etapas.map((e, i) => (
              <li key={e} className="flex items-center gap-3 text-sm text-gray-800">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-900 text-xs font-black text-[#ffcd07]">
                  {i + 1}
                </span>
                {e}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-gray-500">
            As provas objetivas e a discursiva são aplicadas em {DADOS_TO.cidadesPrimeiraEtapa};
            as demais fases, em Palmas. O último concurso com vagas de médico legista
            na PC-TO foi em {DADOS_TO.ultimoConcurso}.
          </p>
        </div>

        <div className="card-white p-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#b38f00]">
            o estilo da banca
          </p>
          <p className="mt-3 text-lg font-black leading-snug text-gray-900">
            Medicina Legal decide a prova
          </p>
          <p className="mt-3 text-sm leading-relaxed text-gray-600">
            São 80 questões de múltipla escolha, sem desconto por erro, e 50
            delas são de Medicina Legal, assim como as duas questões da
            discursiva: mais de 70% da nota da primeira etapa. É o domínio do
            conteúdo, treinado em questões no estilo Cebraspe, que separa os
            aprovados.
          </p>
        </div>
      </div>

    </div>
  );
}
