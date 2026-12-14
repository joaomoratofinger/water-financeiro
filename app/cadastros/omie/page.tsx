"use client"

import { useEffect, useState } from "react"
import { Link2, Loader2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { NativeSelect } from "@/components/ui/native-select"
import { useFinanceiroCadastros, type CadastroOption } from "@/hooks/use-financeiro-cadastros"
import { useOmieConfig } from "@/hooks/use-omie-config"
import { useToast } from "@/hooks/use-toast"
import { mensagemErro, omieFetch, type OmieConfig, type OmieEmpresa } from "@/lib/omie"

type Opcao = { codigo: string; descricao: string }
type Opcoes = { categorias: Opcao[]; contas: Opcao[] }
type Tipo = "categoria" | "conta"

function EmpresaMapeamento({
  empresa,
  config,
  onConfig,
  categorias,
  contas,
}: {
  empresa: OmieEmpresa
  config: OmieConfig
  onConfig: (config: OmieConfig) => void
  categorias: CadastroOption[]
  contas: CadastroOption[]
}) {
  const { toast } = useToast()
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    omieFetch<Opcoes>(`opcoes/${empresa.id}`).then(setOpcoes, (e) => setErro(mensagemErro(e)))
  }, [empresa.id])

  const salvar = async (tipo: Tipo, localId: number, opcao?: Opcao) => {
    setSalvando(true)
    try {
      onConfig(
        await omieFetch<OmieConfig>("mapeamentos", "PUT", {
          empresa: empresa.id,
          tipo,
          local_id: localId,
          codigo: opcao?.codigo ?? null,
          descricao: opcao?.descricao ?? null,
        }),
      )
    } catch (e) {
      toast({ title: "Erro ao salvar", description: mensagemErro(e), variant: "destructive" })
    } finally {
      setSalvando(false)
    }
  }

  const bloco = (tipo: Tipo, titulo: string, locais: CadastroOption[], lista: Opcao[], vazio: string) => (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{titulo}</h3>
      {[{ id: 0, nome: "Padrão (quando não houver correspondência)" }, ...locais].map((local) => {
        const atual = config.mapeamentos.find(
          (m) => m.empresa === empresa.id && m.tipo === tipo && m.local_id === local.id,
        )
        return (
          <div key={local.id} className="grid sm:grid-cols-2 gap-1 sm:gap-4 items-center">
            <span className="text-sm text-muted-foreground">{local.nome}</span>
            <NativeSelect
              aria-label={`${local.nome} no Omie`}
              value={atual?.codigo ?? ""}
              disabled={salvando}
              onChange={(e) => salvar(tipo, local.id, lista.find((o) => o.codigo === e.target.value))}
            >
              <option value="">{local.id === 0 ? "Sem padrão" : vazio}</option>
              {atual && !lista.some((o) => o.codigo === atual.codigo) && (
                <option value={atual.codigo}>{atual.descricao ?? atual.codigo} (não encontrada no Omie)</option>
              )}
              {lista.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.descricao}
                </option>
              ))}
            </NativeSelect>
          </div>
        )
      })}
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{empresa.nome}</CardTitle>
        <CardDescription>Cada alteração é salva na hora.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {erro ? (
          <p className="text-sm text-destructive">{erro}</p>
        ) : !opcoes ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Lendo categorias e contas do Omie…
          </div>
        ) : (
          <>
            {bloco("conta", "Contas bancárias", contas, opcoes.contas, "Usar padrão")}
            {bloco("categoria", "Categorias de receita", categorias, opcoes.categorias, "Usar padrão")}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export default function CadastroOmiePage() {
  const { config, setConfig, erro } = useOmieConfig()
  const { categorias, contasBancarias } = useFinanceiroCadastros()

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <Link2 className="h-6 w-6 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Integração Omie</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Correspondência entre os cadastros daqui e os do Omie, usada no envio das contas a receber.
        </p>
      </div>

      <div className="page-detail-content">
        {erro ? (
          <p className="text-sm text-destructive">{erro}</p>
        ) : !config ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : config.empresas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            O Omie ainda não está configurado. As chaves (app_key e app_secret) precisam ser cadastradas no
            servidor da API.
          </p>
        ) : (
          <div className="space-y-4">
            {config.empresas.map((empresa) => (
              <EmpresaMapeamento
                key={empresa.id}
                empresa={empresa}
                config={config}
                onConfig={setConfig}
                categorias={categorias.filter((c) => c.tipo === "receita")}
                contas={contasBancarias}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
