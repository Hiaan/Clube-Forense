// Onde o convidado escolhe a senha do painel. Fora do grupo (painel), como o
// login: abre sem sessão. Quem confere o convite é o servidor, aqui e de novo
// na ação.

import { conviteUsado, lerConvite } from "../../lib/adminUsuarios";
import FormConvite from "./FormConvite";

export const dynamic = "force-dynamic";

export default async function ConvitePage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t = "" } = await searchParams;
  const convite = lerConvite(t);
  const usado = convite ? await conviteUsado(convite.nonce).catch(() => false) : false;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-gray-500">
          Clube Forense
        </p>
        <h1 className="mt-1 text-xl font-bold text-gray-900">Convite para o painel</h1>
        {!convite || usado ? (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {usado
              ? "Este convite já foi usado. Entre pelo login ou peça um novo."
              : "Este convite é inválido ou já venceu. Peça um novo."}
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-gray-600">
              Crie a sua senha para entrar com <strong>{convite.email}</strong>.
            </p>
            <FormConvite token={t} />
          </>
        )}
      </div>
    </div>
  );
}
