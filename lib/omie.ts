export type OmieEmpresa = {
  id: string
  nome: string
  ultima_sincronizacao: string | null
  erro_sincronizacao: string | null
}

export type OmieMapeamento = {
  empresa: string
  tipo: "categoria" | "conta"
  local_id: number
  codigo: string
  descricao: string | null
}

export type OmieConfig = { empresas: OmieEmpresa[]; mapeamentos: OmieMapeamento[] }

/** Chama /api/financeiro/omie/* e transforma a resposta de erro em exceção com a mensagem da API. */
export async function omieFetch<T>(
  path: string,
  method: "GET" | "POST" | "PUT" = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api/financeiro/omie/${path}`, {
    method,
    cache: "no-store",
    ...(method === "GET"
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.message ?? "Erro na integração com o Omie")
  return data as T
}

export const mensagemErro = (e: unknown) => (e instanceof Error ? e.message : "Erro desconhecido")

/** Vazio é aceito (o título é criado e fica pendente no Omie); preenchido precisa ter 11 ou 14 dígitos. */
export function documentoValido(valor: string) {
  const digitos = valor.replace(/\D/g, "").length
  return digitos === 0 || digitos === 11 || digitos === 14
}

/** Primeiro erro do Omie nas parcelas devolvidas pela API, se houver. */
export function erroOmie(titulo: { parcelas?: { omie_erro?: string | null }[] } | null): string | null {
  return titulo?.parcelas?.find((p) => p.omie_erro)?.omie_erro ?? null
}
