import Link from "next/link";
import type { Empresa } from "@/lib/painel/auth";
import { consulta, umaLinha } from "@/lib/painel/db";
import { dataHora } from "@/lib/painel/formato";
import { leadsDeHojePorNumero, numeroLegivel, numerosDe, numerosDoCliente, ponteConfigurada, rotasDaEmpresa } from "@/lib/painel/whatsapp";
import { adicionarRota, excluirRota, salvarDivisao, salvarWhatsapp, testarWhatsapp } from "../acoes-whatsapp";
import FormComEstado from "../_ui/FormComEstado";
import { BotaoEnviar } from "../_ui/Botoes";

/** Para quais números do cliente vai cada lead novo de formulário, pelo WhatsApp da T9. */
export default async function SecaoWhatsapp({ empresa }: { empresa: Empresa }) {
  const numeros = numerosDe(empresa.whatsapp_leads);
  const [rotas, campanhas] = await Promise.all([
    rotasDaEmpresa(empresa.id),
    consulta<{ campanha: string }>(
      `select campanha from (select campanha from metricas where empresa_id = $1 and data > now() - interval '120 days'
                              union select campanha from leads where empresa_id = $1 and recebido_em > now() - interval '120 days') x
        where campanha is not null and campanha <> '' group by campanha order by campanha limit 100`,
      [empresa.id],
    ),
  ]);
  const ligado = numeros.length > 0 || rotas.length > 0;
  const todos = numerosDoCliente(empresa.whatsapp_leads, rotas);
  const hoje = empresa.whatsapp_dividir && todos.length > 1 ? await leadsDeHojePorNumero(empresa.id) : null;
  const ultimo = numeros.length
    ? await umaLinha<{ criado_em: string; ok: boolean; erro: string | null }>(
        "select criado_em, ok, erro from whatsapp_envios where empresa_id = $1 order by criado_em desc limit 1",
        [empresa.id],
      )
    : null;

  return (
    <section className="painel-cartao mt-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Leads no WhatsApp do cliente</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ligado ? "bg-emerald-400/15 text-emerald-300" : "bg-white/8 text-white/55"}`}>
          {ligado ? "Ligado" : "Desligado"}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        Cada lead novo dos formulários dos anúncios chega na hora no WhatsApp do cliente, enviado pelo número da T9, com nome, contato, respostas e um
        botão para chamar a pessoa. Ao ligar, os leads que já estão no painel não são reenviados.
      </p>
      {!ponteConfigurada() && (
        <p className="mt-3 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          O WhatsApp da T9 ainda não está configurado. Veja em <Link href="/painel/admin/whatsapp" className="underline">WhatsApp</Link>.
        </p>
      )}

      <FormComEstado acao={salvarWhatsapp} className="mt-4">
        <input type="hidden" name="empresa" value={empresa.id} />
        <label className="block max-w-xl">
          <span className="painel-rotulo">WhatsApp que recebe os leads (padrão; separe vários por vírgula)</span>
          <span className="mb-1.5 block text-xs text-white/45">Fora do Brasil, comece com + e o código do país: +1 407 555-1234.</span>
          <input
            name="numeros"
            defaultValue={numeros.map(numeroLegivel).join(", ")}
            placeholder="(83) 99999-9999 ou +1 407 555-1234"
            inputMode="tel"
            autoComplete="off"
            className="painel-campo"
          />
        </label>
        <BotaoEnviar enviando="Salvando..." className="botao-painel mt-4">
          Salvar
        </BotaoEnviar>
      </FormComEstado>

      {todos.length > 1 && (
        <div className="mt-6 border-t border-white/6 pt-5">
          <h3 className="font-display text-base font-extrabold">Dividir os leads entre os números</h3>
          <p className="mt-1 text-sm leading-relaxed text-white/55">
            Ligado, cada lead vai para um número só, qualquer que seja a campanha ou o formulário: sempre para quem recebeu menos leads hoje. No empate,
            vai para o principal ({numeroLegivel(todos[0])}), que termina o dia com o mesmo tanto ou um lead a mais. Entram no rodízio o número padrão e os
            das regras abaixo; com o rodízio ligado, as regras por campanha não decidem mais o destino.
          </p>
          <FormComEstado acao={salvarDivisao} className="mt-3 flex flex-wrap items-center gap-4">
            <input type="hidden" name="empresa" value={empresa.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="dividir" defaultChecked={empresa.whatsapp_dividir} className="h-4 w-4 accent-emerald-400" />
              Dividir os leads em rodízio
            </label>
            <BotaoEnviar enviando="Salvando..." className="botao-painel-sec">
              Salvar
            </BotaoEnviar>
          </FormComEstado>
          {hoje && (
            <p className="mt-3 text-sm text-white/55">
              Hoje: {todos.map((n) => `${numeroLegivel(n)} → ${hoje.get(n) ?? 0} lead${(hoje.get(n) ?? 0) === 1 ? "" : "s"}`).join(" · ")}
            </p>
          )}
        </div>
      )}

      <div className="mt-6 border-t border-white/6 pt-5">
        <h3 className="font-display text-base font-extrabold">Direcionar por campanha</h3>
        <p className="mt-1 text-sm leading-relaxed text-white/55">
          Cada lead vai só para o número da regra cuja campanha bate com a dele (vale o nome inteiro ou um trecho, como &ldquo;Loja Centro&rdquo;).
          Lead de campanha sem regra vai para o número padrão acima.
        </p>
        {rotas.length > 0 && (
          <ul className="mt-3 divide-y divide-white/6 rounded-xl border border-white/8 text-sm">
            {rotas.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                <span>
                  Campanha com <strong>&ldquo;{r.campanha}&rdquo;</strong> → {numerosDe(r.numeros).map(numeroLegivel).join(", ")}
                </span>
                <form action={excluirRota}>
                  <input type="hidden" name="empresa" value={empresa.id} />
                  <input type="hidden" name="rota" value={r.id} />
                  <BotaoEnviar className="text-white/45 hover:text-[#ff6b72]" confirmar={`Apagar a regra de "${r.campanha}"?`}>
                    Apagar
                  </BotaoEnviar>
                </form>
              </li>
            ))}
          </ul>
        )}
        <FormComEstado acao={adicionarRota} limparAoSalvar className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="empresa" value={empresa.id} />
          <label>
            <span className="painel-rotulo">Campanha (nome ou trecho)</span>
            <input name="campanha" list={`campanhas-${empresa.id}`} required className="painel-campo" placeholder="Ex.: Loja Centro" autoComplete="off" />
            <datalist id={`campanhas-${empresa.id}`}>
              {campanhas.map((c) => (
                <option key={c.campanha} value={c.campanha} />
              ))}
            </datalist>
          </label>
          <label>
            <span className="painel-rotulo">Vai para o WhatsApp</span>
            <input name="numeros" required inputMode="tel" autoComplete="off" className="painel-campo" placeholder="(83) 99999-9999" />
          </label>
          <BotaoEnviar enviando="Salvando..." className="botao-painel">
            Adicionar regra
          </BotaoEnviar>
        </FormComEstado>
      </div>

      {ligado && (
        <div className="mt-5 flex flex-wrap items-start justify-between gap-3 border-t border-white/6 pt-4 text-sm text-white/55">
          <p>
            {ultimo
              ? `Último envio em ${dataHora(ultimo.criado_em, "pt")}${ultimo.ok ? "" : ` (falhou: ${ultimo.erro})`}`
              : "Nenhuma mensagem enviada ainda."}
          </p>
          <FormComEstado acao={testarWhatsapp}>
            <input type="hidden" name="empresa" value={empresa.id} />
            <BotaoEnviar enviando="Enviando..." className="botao-painel-sec">
              Enviar mensagem de teste
            </BotaoEnviar>
          </FormComEstado>
        </div>
      )}
    </section>
  );
}
