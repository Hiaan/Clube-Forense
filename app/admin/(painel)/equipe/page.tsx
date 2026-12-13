// Quem entra no painel além da senha mestra, e o botão de convidar.

import { alternarUsuarioAcao } from "../../acoes";
import { convitesConfigurados, listarUsuarios } from "../../../lib/adminUsuarios";
import FormConvidar from "./FormConvidar";

export const dynamic = "force-dynamic";

export default async function EquipePage() {
  const usuarios = await listarUsuarios();
  const ligado = convitesConfigurados();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-black tracking-tight text-gray-900">Equipe do painel</h1>
      <p className="mt-1 text-sm text-gray-500">
        Convide por e-mail: a pessoa recebe um link, cria a própria senha e entra com o
        próprio e-mail. O link vale 7 dias e serve uma vez só.
      </p>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6">
        {ligado ? (
          <FormConvidar />
        ) : (
          <p className="text-sm text-red-700">
            Convites desligados: falta a variável ADMIN_CONVITE_SEGREDO na Vercel.
          </p>
        )}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500">
            <tr>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Desde</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {usuarios.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-gray-400">
                  Ninguém convidado ainda. A senha mestra (ADMIN_EMAIL) continua valendo.
                </td>
              </tr>
            )}
            {usuarios.map((u) => (
              <tr key={u.email} className={u.ativo ? "" : "opacity-50"}>
                <td className="px-4 py-3 font-medium text-gray-900">{u.email}</td>
                <td className="px-4 py-3 text-gray-500">
                  {u.criadoEm ? new Date(u.criadoEm).toLocaleDateString("pt-BR") : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <form action={alternarUsuarioAcao}>
                    <input type="hidden" name="email" value={u.email} />
                    <input type="hidden" name="ativo" value={u.ativo ? "0" : "1"} />
                    <button className="text-xs font-bold text-gray-600 hover:text-gray-900">
                      {u.ativo ? "Bloquear" : "Reativar"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
