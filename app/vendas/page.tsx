"use client"

import { useCallback, useEffect, useState } from "react"
import { format } from "date-fns"
import { CheckCircle, Loader2, ShoppingBag } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { OmieClienteCampos } from "@/components/omie-cliente-campos"
import { useFinanceiroCadastros } from "@/hooks/use-financeiro-cadastros"
import { useOmieConfig } from "@/hooks/use-omie-config"
import { useToast } from "@/hooks/use-toast"
import { documentoValido, erroOmie } from "@/lib/omie"
import { gerarParcelas } from "@/lib/parcelas"

const formInicial = () => ({
  cliente_documento: "",
  cliente_email: "",
  omie_empresa: "",
  conta_bancaria_id: "",
  categoria_id: "",
  num_parcelas: "1",
  primeiro_vencimento: format(new Date(), "yyyy-MM-dd"),
  intervalo_dias: "30",
})

function toDate(timestamp: any): Date | null {
  const seconds = timestamp?._seconds ?? timestamp?.seconds
  return typeof seconds === "number" ? new Date(seconds * 1000) : null
}

function proposalTitle(v: any): string {
  if (!v.order_number) return "Proposta sem número"
  return `Proposta #${v.order_number}${v.revision_number ? ` - REV ${v.revision_number}` : ""}`
}

export default function VendasPage() {
  const { toast } = useToast()
  const [vendas, setVendas] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [alvo, setAlvo] = useState<any | null>(null)
  const [form, setForm] = useState(formInicial())
  const { categorias, contasBancarias } = useFinanceiroCadastros()
  const { empresas } = useOmieConfig()

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/financeiro/vendas/aprovadas", { cache: "no-store" })
      if (!res.ok) throw new Error("Erro ao carregar vendas")
      setVendas(await res.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro desconhecido")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const abrirImportacao = (venda: any) => {
    const cliente = venda.client_data?.client
    setForm({
      ...formInicial(),
      cliente_documento: String(cliente?.document ?? ""),
      cliente_email: String(cliente?.email ?? ""),
    })
    setAlvo(venda)
  }

  const valorAlvo = Number(alvo?.paymentInfo?.total_value || 0)
  const parcelas = gerarParcelas(
    valorAlvo,
    Math.min(Math.max(Math.trunc(Number(form.num_parcelas)) || 0, 0), 120),
    form.primeiro_vencimento,
    Number(form.intervalo_dias) || 0,
  )

  const importar = async (venda: any) => {
    if (!documentoValido(form.cliente_documento)) {
      toast({ title: "CPF/CNPJ inválido", description: "Informe 11 ou 14 dígitos.", variant: "destructive" })
      return
    }
    setImporting(venda.id)
    try {
      const valorTotal = Number(venda.paymentInfo?.total_value || 0)
      const clienteNome = venda.client_data?.client?.full_name ?? ""
      const aprovadoEm = toDate(venda.approved_at)
      const res = await fetch("/api/financeiro/vendas/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem_ref: venda.id,
          tipo_venda: "servico",
          cliente_firebase_id: venda.client_data?.client?.id ?? "",
          cliente_nome: clienteNome,
          descricao: `${proposalTitle(venda)}${clienteNome ? ` — ${clienteNome}` : ""}`,
          valor_total: valorTotal,
          data_competencia: (aprovadoEm ?? new Date()).toISOString().slice(0, 10),
          cliente_documento: form.cliente_documento || undefined,
          cliente_email: form.cliente_email || undefined,
          omie_empresa: form.omie_empresa || undefined,
          conta_bancaria_id: form.conta_bancaria_id ? Number(form.conta_bancaria_id) : undefined,
          categoria_id: form.categoria_id ? Number(form.categoria_id) : undefined,
          parcelas: parcelas.map((p) => ({ valor: Number(p.valor), data_vencimento: p.data_vencimento })),
        }),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.message ?? "Erro ao importar")
      }
      const falhaOmie = erroOmie(await res.json())
      toast(
        falhaOmie
          ? {
              title: "Venda importada, mas não foi para o Omie",
              description: `${falhaOmie} Corrija em Contas a Receber.`,
              variant: "destructive",
            }
          : { title: "Venda importada com sucesso!" },
      )
      setAlvo(null)
      load()
    } catch (e) {
      toast({
        title: "Erro ao importar venda",
        description: e instanceof Error ? e.message : "Erro desconhecido",
        variant: "destructive",
      })
    } finally {
      setImporting(null)
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-6 w-6 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Importar Vendas Aprovadas</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Orçamentos aprovados no Comercial ainda não lançados como contas a receber
        </p>
      </div>

      <div className="page-detail-content">
        {error && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
            Carregando vendas aprovadas…
          </div>
        ) : vendas.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
            <CheckCircle className="h-10 w-10 text-emerald-500" />
            <p className="text-sm">Todas as vendas aprovadas já foram importadas.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vendas.map((v) => (
              <Card key={v.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold leading-tight">
                    {proposalTitle(v)}
                  </CardTitle>
                  <CardDescription>
                    {v.client_data?.client?.full_name ?? "Cliente não informado"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-emerald-600">
                      {formatCurrency(v.paymentInfo?.total_value ?? 0)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Aprovado em {toDate(v.approved_at) ? formatDate(toDate(v.approved_at)!) : "-"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => abrirImportacao(v)}
                    disabled={importing === v.id}
                  >
                    {importing === v.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Importar"
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!alvo} onOpenChange={(open) => !open && !importing && setAlvo(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Importar {alvo ? proposalTitle(alvo) : ""} — {formatCurrency(valorAlvo)}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {alvo?.client_data?.client?.full_name ?? "Cliente não informado"}
            </p>
            <OmieClienteCampos
              valor={form}
              onChange={(mudanca) => setForm((f) => ({ ...f, ...mudanca }))}
              empresas={empresas}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="conta_bancaria">Conta bancária</Label>
                <NativeSelect
                  id="conta_bancaria"
                  value={form.conta_bancaria_id}
                  onChange={(e) => setForm((f) => ({ ...f, conta_bancaria_id: e.target.value }))}
                >
                  <option value="">Não definida</option>
                  {contasBancarias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="categoria">Categoria</Label>
                <NativeSelect
                  id="categoria"
                  value={form.categoria_id}
                  onChange={(e) => setForm((f) => ({ ...f, categoria_id: e.target.value }))}
                >
                  <option value="">Não definida</option>
                  {categorias
                    .filter((c) => c.tipo === "receita")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </NativeSelect>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label htmlFor="num_parcelas">Parcelas</Label>
                <Input
                  id="num_parcelas"
                  type="number"
                  min={1}
                  max={120}
                  value={form.num_parcelas}
                  onChange={(e) => setForm((f) => ({ ...f, num_parcelas: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="primeiro_vencimento">1º vencimento</Label>
                <Input
                  id="primeiro_vencimento"
                  type="date"
                  value={form.primeiro_vencimento}
                  onChange={(e) => setForm((f) => ({ ...f, primeiro_vencimento: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="intervalo_dias">Intervalo (dias)</Label>
                <Input
                  id="intervalo_dias"
                  type="number"
                  min={0}
                  value={form.intervalo_dias}
                  onChange={(e) => setForm((f) => ({ ...f, intervalo_dias: e.target.value }))}
                />
              </div>
            </div>
            <ul className="text-xs text-muted-foreground space-y-0.5">
              {parcelas.map((p, i) => (
                <li key={i}>
                  {i + 1}ª: {formatCurrency(p.valor)} em {formatDate(p.data_vencimento)}
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAlvo(null)} disabled={!!importing}>
              Cancelar
            </Button>
            <Button onClick={() => importar(alvo)} disabled={!!importing || parcelas.length === 0}>
              {importing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Importar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
