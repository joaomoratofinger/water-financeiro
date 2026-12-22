"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import { AlertTriangle, CheckCircle2, Loader2, RefreshCcw, Undo2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, formatDate } from "@/lib/utils"
import { mensagemErro, omieFetch, type OmieConfig } from "@/lib/omie"
import { useToast } from "@/hooks/use-toast"

type Conta = {
  id: number
  empresa: string
  fornecedor_nome: string | null
  numero_documento: string | null
  numero_parcela: string | null
  categoria_nome: string | null
  data_vencimento: string
  data_previsao: string
  valor_a_pagar: number | string
  status_omie: string
  aberta: boolean
  forma_pagamento: string | null
  dados_pagamento: string | null
  observacao: string | null
  liberacao_invalidada?: { valor: number | string; liberado_por_nome: string } | null
}

type Liberacao = {
  id: number
  conta: Conta
  data_pagamento: string
  valor: number | string
  observacao: string | null
  liberado_por_nome: string
  liberado_em: string
}

type Painel = { aLiberar: Conta[]; liberadas: Liberacao[] }
type ResultadoSync = { nome: string; erro?: string | null }

const DEZ_MINUTOS = 10 * 60_000
const FORMA_LABEL: Record<string, string> = { BOL: "Boleto", PIX: "PIX", TRA: "Transferência" }

const hoje = () => format(new Date(), "yyyy-MM-dd")
const dataHora = (valor: string) => format(new Date(valor), "dd/MM 'às' HH:mm")
const somar = (valores: (number | string)[]) =>
  valores.reduce<number>((total, v) => total + Math.round(Number(v) * 100), 0) / 100

export function OmieLiberacoes({
  config,
  recarregarConfig,
}: {
  config: OmieConfig
  recarregarConfig: () => Promise<void>
}) {
  const { toast } = useToast()
  const [data, setData] = useState(hoje())
  const [ate, setAte] = useState(hoje())
  const [empresa, setEmpresa] = useState("")
  const [painel, setPainel] = useState<Painel | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [sincronizando, setSincronizando] = useState(false)
  const [selecionadas, setSelecionadas] = useState<Set<number>>(new Set())
  const [confirmar, setConfirmar] = useState(false)
  /** Contas da confirmação aberta: as marcadas ou só a da linha clicada. */
  const [aConfirmar, setAConfirmar] = useState<Conta[]>([])
  const [dataPagamento, setDataPagamento] = useState(hoje())
  const [observacao, setObservacao] = useState("")
  const [liberando, setLiberando] = useState(false)
  const [desfazendo, setDesfazendo] = useState<number | null>(null)
  const pedido = useRef(0)

  const nomeEmpresa = (id: string) => config.empresas.find((e) => e.id === id)?.nome ?? id

  const carregar = useCallback(async () => {
    if (!data || !ate) return
    // Só vale a resposta do último pedido: trocar a data rápido não pode mostrar o dia errado.
    const atual = ++pedido.current
    setCarregando(true)
    try {
      const dados = await omieFetch<Painel>(`contas-pagar/painel?${new URLSearchParams({ data, ate })}`)
      if (atual !== pedido.current) return
      setPainel(dados)
      setErro(null)
    } catch (e) {
      if (atual !== pedido.current) return
      setPainel(null)
      setErro(mensagemErro(e))
    } finally {
      if (atual === pedido.current) setCarregando(false)
    }
  }, [data, ate])

  useEffect(() => {
    setSelecionadas(new Set())
    carregar()
  }, [carregar])

  // A leitura do Omie demora; ao terminar, recarrega a data que estiver na tela naquele momento.
  const carregarAtual = useRef(carregar)
  useEffect(() => {
    carregarAtual.current = carregar
  }, [carregar])

  const sincronizar = async () => {
    setSincronizando(true)
    try {
      const resultado = await omieFetch<ResultadoSync[]>("contas-pagar/sincronizar", "POST")
      const falhas = resultado.filter((r) => r.erro)
      if (falhas.length > 0) {
        toast({
          title: "Não foi possível ler todas as contas do Omie",
          description: falhas.map((f) => `${f.nome}: ${f.erro}`).join(" · "),
          variant: "destructive",
        })
      }
    } catch (e) {
      toast({
        title: "Erro ao sincronizar com o Omie",
        description: mensagemErro(e),
        variant: "destructive",
      })
    } finally {
      await Promise.all([recarregarConfig(), carregarAtual.current()])
      setSincronizando(false)
    }
  }

  const verificouAtualizacao = useRef(false)
  useEffect(() => {
    if (verificouAtualizacao.current) return
    verificouAtualizacao.current = true
    const desatualizada = config.empresas.some(
      (e) =>
        !e.ultima_sincronizacao ||
        Date.now() - new Date(e.ultima_sincronizacao).getTime() > DEZ_MINUTOS,
    )
    if (desatualizada) sincronizar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const contas = useMemo(
    () => (painel?.aLiberar ?? []).filter((c) => !empresa || c.empresa === empresa),
    [painel, empresa],
  )
  const liberadas = useMemo(
    () => (painel?.liberadas ?? []).filter((l) => !empresa || l.conta.empresa === empresa),
    [painel, empresa],
  )
  const escolhidas = contas.filter((c) => selecionadas.has(c.id))
  const totalEscolhido = somar(escolhidas.map((c) => c.valor_a_pagar))
  const todasMarcadas = contas.length > 0 && escolhidas.length === contas.length

  const alternar = (id: number) =>
    setSelecionadas((atual) => {
      const nova = new Set(atual)
      if (!nova.delete(id)) nova.add(id)
      return nova
    })

  const alternarTodas = () => setSelecionadas(todasMarcadas ? new Set() : new Set(contas.map((c) => c.id)))

  const totalAConfirmar = somar(aConfirmar.map((c) => c.valor_a_pagar))

  const abrirConfirmacao = (contasALiberar: Conta[]) => {
    setAConfirmar(contasALiberar)
    setDataPagamento(data > hoje() ? data : hoje())
    setObservacao("")
    setConfirmar(true)
  }

  const liberar = async () => {
    setLiberando(true)
    try {
      await omieFetch("liberacoes", "POST", {
        contas: aConfirmar.map((c) => ({ id: c.id, valor: Number(c.valor_a_pagar) })),
        data_pagamento: dataPagamento,
        observacao: observacao.trim() || undefined,
      })
      toast({
        title: aConfirmar.length > 1 ? `${aConfirmar.length} pagamentos liberados` : "Pagamento liberado",
        description: `${formatCurrency(totalAConfirmar)} para ${formatDate(dataPagamento)}`,
      })
      // Mantém marcadas as que não fizeram parte desta liberação
      const liberadasAgora = new Set(aConfirmar.map((c) => c.id))
      setSelecionadas((atual) => new Set([...atual].filter((id) => !liberadasAgora.has(id))))
    } catch (e) {
      toast({
        title: "Nenhum pagamento foi liberado",
        description: mensagemErro(e),
        variant: "destructive",
      })
    } finally {
      setConfirmar(false)
      setLiberando(false)
      carregar()
    }
  }

  const desfazer = async (l: Liberacao) => {
    const motivo = window.prompt(
      `Desfazer a liberação de ${l.conta.fornecedor_nome ?? "conta"}? Motivo (opcional):`,
    )
    if (motivo === null) return
    setDesfazendo(l.id)
    try {
      await omieFetch(`liberacoes/${l.id}/cancelar`, "POST", { motivo })
      toast({ title: "Liberação desfeita" })
    } catch (e) {
      toast({
        title: "Erro ao desfazer a liberação",
        description: mensagemErro(e),
        variant: "destructive",
      })
    } finally {
      setDesfazendo(null)
      carregar()
    }
  }

  const descricaoConta = (c: Conta) => (
    <>
      <div className="font-medium">{c.fornecedor_nome ?? "Fornecedor não identificado"}</div>
      <div className="text-xs text-muted-foreground">
        {[
          config.empresas.length > 1 ? nomeEmpresa(c.empresa) : null,
          c.numero_documento ? `Doc. ${c.numero_documento}` : null,
          c.numero_parcela ? `Parcela ${c.numero_parcela}` : null,
          c.categoria_nome,
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
      {c.observacao && (
        <div className="text-xs text-muted-foreground max-w-md truncate" title={c.observacao}>
          {c.observacao}
        </div>
      )}
    </>
  )

  const avisoInvalidada = (c: Conta) =>
    c.liberacao_invalidada && (
      <p className="mt-1 flex items-start gap-1 text-xs text-amber-700">
        <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
        <span>
          Já tinha sido liberada por {c.liberacao_invalidada.liberado_por_nome} (
          {formatCurrency(c.liberacao_invalidada.valor)}), mas o valor, o fornecedor ou
          os dados de pagamento mudaram no Omie. Confira e libere de novo.
        </span>
      </p>
    )

  const botaoLiberar = (c: Conta) => (
    <Button
      size="sm"
      variant="outline"
      aria-label={`Liberar ${c.fornecedor_nome ?? "conta"}, ${formatCurrency(c.valor_a_pagar)}`}
      onClick={() => abrirConfirmacao([c])}
      disabled={carregando}
    >
      <CheckCircle2 className="h-3 w-3 mr-1" />
      Liberar
    </Button>
  )

  const botaoDesfazer = (l: Liberacao) =>
    l.conta.aberta && (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => desfazer(l)}
        disabled={desfazendo === l.id}
      >
        {desfazendo === l.id ? (
          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
        ) : (
          <Undo2 className="h-3 w-3 mr-1" />
        )}
        Desfazer
      </Button>
    )

  const destino = (c: Conta) => (
    <>
      <div>{c.forma_pagamento ? FORMA_LABEL[c.forma_pagamento] ?? c.forma_pagamento : "-"}</div>
      {c.dados_pagamento && (
        <div className="text-xs text-muted-foreground max-w-[220px] break-all">{c.dados_pagamento}</div>
      )}
    </>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="omie-data">Dia do pagamento</Label>
          <Input
            id="omie-data"
            type="date"
            className="w-full px-2 sm:w-40 sm:px-3"
            value={data}
            onChange={(e) => {
              setData(e.target.value)
              setAte(e.target.value)
            }}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="omie-ate">Contas previstas até</Label>
          <Input
            id="omie-ate"
            type="date"
            className="w-full px-2 sm:w-40 sm:px-3"
            value={ate}
            onChange={(e) => setAte(e.target.value)}
          />
        </div>
        {config.empresas.length > 1 && (
          <div className="space-y-1">
            <Label htmlFor="omie-empresa">Empresa</Label>
            <NativeSelect
              id="omie-empresa"
              className="w-44"
              value={empresa}
              onChange={(e) => setEmpresa(e.target.value)}
            >
              <option value="">Todas</option>
              {config.empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <Button variant="outline" className="col-span-2" onClick={sincronizar} disabled={sincronizando}>
          {sincronizando ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <RefreshCcw className="h-4 w-4 mr-2" />
          )}
          {sincronizando ? "Lendo o Omie…" : "Atualizar do Omie"}
        </Button>
      </div>

      <div className="text-xs text-muted-foreground space-y-0.5">
        {config.empresas.map((e) => (
          <p key={e.id} className={e.erro_sincronizacao ? "text-destructive" : ""}>
            {e.nome}:{" "}
            {e.ultima_sincronizacao
              ? `atualizado em ${dataHora(e.ultima_sincronizacao)}`
              : "ainda não sincronizado"}
            {e.erro_sincronizacao && ` — a última leitura falhou: ${e.erro_sincronizacao}`}
          </p>
        ))}
      </div>

      {erro && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
          <p className="text-sm text-destructive">{erro}</p>
        </div>
      )}

      {!painel && carregando && (
        <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando…
        </div>
      )}

      {painel && (
        <>
          <Card className={carregando ? "opacity-60" : ""}>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-4 space-y-0">
              <CardTitle className="text-base">
                Aguardando liberação: {contas.length} (
                {formatCurrency(somar(contas.map((c) => c.valor_a_pagar)))})
              </CardTitle>
              <Button onClick={() => abrirConfirmacao(escolhidas)} disabled={escolhidas.length === 0 || carregando}>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                {escolhidas.length > 0
                  ? `Liberar ${escolhidas.length} (${formatCurrency(totalEscolhido)})`
                  : "Liberar"}
              </Button>
            </CardHeader>
            <CardContent>
              {/* Celular e tablet: a tabela não cabe e esconderia o valor e o botão */}
              <div className="lg:hidden">
                {contas.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma conta aguardando liberação até {formatDate(ate)}
                  </p>
                ) : (
                  <>
                    <label className="flex items-center gap-3 border-b pb-3 text-sm text-muted-foreground">
                      <Checkbox checked={todasMarcadas} onCheckedChange={alternarTodas} />
                      Selecionar todas
                    </label>
                    <ul className="divide-y text-sm">
                      {contas.map((c) => (
                        <li key={c.id} className="flex gap-3 py-4">
                          <Checkbox
                            className="mt-0.5 shrink-0"
                            aria-label={`Selecionar ${c.fornecedor_nome ?? "conta"}`}
                            checked={selecionadas.has(c.id)}
                            onCheckedChange={() => alternar(c.id)}
                          />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="break-words">
                              {descricaoConta(c)}
                              {avisoInvalidada(c)}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              <span>Vence {formatDate(c.data_vencimento)}</span>
                              {c.data_vencimento < hoje() && <Badge variant="destructive">Vencida</Badge>}
                              {c.data_previsao !== c.data_vencimento && (
                                <span>Previsão {formatDate(c.data_previsao)}</span>
                              )}
                            </div>
                            {(c.forma_pagamento || c.dados_pagamento) && <div className="text-xs">{destino(c)}</div>}
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-base font-semibold text-red-600 whitespace-nowrap">
                                {formatCurrency(c.valor_a_pagar)}
                              </span>
                              {botaoLiberar(c)}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground text-left">
                      <th className="pb-2 pr-4 w-8">
                        <Checkbox
                          aria-label="Selecionar todas"
                          checked={todasMarcadas}
                          disabled={contas.length === 0}
                          onCheckedChange={alternarTodas}
                        />
                      </th>
                      <th className="pb-2 pr-4 font-medium">Fornecedor</th>
                      <th className="pb-2 pr-4 font-medium">Vencimento</th>
                      <th className="pb-2 pr-4 font-medium">Previsão</th>
                      <th className="pb-2 pr-4 font-medium">Pagamento</th>
                      <th className="pb-2 pr-4 font-medium text-right">Valor</th>
                      <th className="pb-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {contas.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          Nenhuma conta aguardando liberação até {formatDate(ate)}
                        </td>
                      </tr>
                    ) : (
                      contas.map((c) => (
                        <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30 align-top">
                          <td className="py-3 pr-4">
                            <Checkbox
                              aria-label={`Selecionar ${c.fornecedor_nome ?? "conta"}`}
                              checked={selecionadas.has(c.id)}
                              onCheckedChange={() => alternar(c.id)}
                            />
                          </td>
                          <td className="py-3 pr-4">
                            {descricaoConta(c)}
                            {avisoInvalidada(c)}
                          </td>
                          <td className="py-3 pr-4">
                            {formatDate(c.data_vencimento)}
                            {c.data_vencimento < hoje() && (
                              <Badge variant="destructive" className="ml-2">
                                Vencida
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-muted-foreground">{formatDate(c.data_previsao)}</td>
                          <td className="py-3 pr-4">{destino(c)}</td>
                          <td className="py-3 pr-4 text-right font-medium text-red-600 whitespace-nowrap">
                            {formatCurrency(c.valor_a_pagar)}
                          </td>
                          <td className="py-2 text-right">
                            {botaoLiberar(c)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className={carregando ? "opacity-60" : ""}>
            <CardHeader>
              <CardTitle className="text-base">
                Liberadas para {formatDate(data)}: {liberadas.length} (
                {formatCurrency(somar(liberadas.map((l) => l.valor)))})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="lg:hidden">
                {liberadas.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhum pagamento liberado para este dia
                  </p>
                ) : (
                  <ul className="divide-y text-sm">
                    {liberadas.map((l) => (
                      <li key={l.id} className="space-y-2 py-4 first:pt-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 break-words">{descricaoConta(l.conta)}</div>
                          <Badge className="shrink-0" variant={l.conta.aberta ? "outline" : "secondary"}>
                            {l.conta.status_omie}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          <div>
                            Pagar em {formatDate(l.data_pagamento)}
                            {l.conta.aberta && l.data_pagamento < hoje() && (
                              <span className="text-destructive"> · Ainda não baixada no Omie</span>
                            )}
                          </div>
                          <div>
                            Liberado por {l.liberado_por_nome}, {dataHora(l.liberado_em)}
                          </div>
                          {l.observacao && <div className="break-words">{l.observacao}</div>}
                        </div>
                        {(l.conta.forma_pagamento || l.conta.dados_pagamento) && (
                          <div className="text-xs">{destino(l.conta)}</div>
                        )}
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-base font-semibold whitespace-nowrap">{formatCurrency(l.valor)}</span>
                          {botaoDesfazer(l)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground text-left">
                      <th className="pb-2 pr-4 font-medium">Fornecedor</th>
                      <th className="pb-2 pr-4 font-medium">Pagar em</th>
                      <th className="pb-2 pr-4 font-medium">Pagamento</th>
                      <th className="pb-2 pr-4 font-medium">Liberado por</th>
                      <th className="pb-2 pr-4 font-medium">No Omie</th>
                      <th className="pb-2 pr-4 font-medium text-right">Valor</th>
                      <th className="pb-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {liberadas.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          Nenhum pagamento liberado para este dia
                        </td>
                      </tr>
                    ) : (
                      liberadas.map((l) => (
                        <tr key={l.id} className="border-b last:border-0 hover:bg-muted/30 align-top">
                          <td className="py-3 pr-4">{descricaoConta(l.conta)}</td>
                          <td className="py-3 pr-4">
                            {formatDate(l.data_pagamento)}
                            {l.conta.aberta && l.data_pagamento < hoje() && (
                              <div className="text-xs text-destructive">Ainda não baixada no Omie</div>
                            )}
                          </td>
                          <td className="py-3 pr-4">{destino(l.conta)}</td>
                          <td className="py-3 pr-4">
                            {l.liberado_por_nome}
                            <div className="text-xs text-muted-foreground">{dataHora(l.liberado_em)}</div>
                            {l.observacao && (
                              <div className="text-xs text-muted-foreground">{l.observacao}</div>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={l.conta.aberta ? "outline" : "secondary"}>
                              {l.conta.status_omie}
                            </Badge>
                          </td>
                          <td className="py-3 pr-4 text-right font-medium whitespace-nowrap">
                            {formatCurrency(l.valor)}
                          </td>
                          <td className="py-3 text-right">
                            {botaoDesfazer(l)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={confirmar} onOpenChange={(aberto) => !liberando && setConfirmar(aberto)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Liberar {aConfirmar.length} pagamento{aConfirmar.length !== 1 ? "s" : ""} —{" "}
              {formatCurrency(totalAConfirmar)}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {aConfirmar.length === 1 && (
              <div className="rounded-md border px-3 py-2 text-sm">
                {descricaoConta(aConfirmar[0])}
                <div className="text-xs text-muted-foreground">
                  Vencimento {formatDate(aConfirmar[0].data_vencimento)}
                </div>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              A liberação fica registrada em seu nome neste sistema. O pagamento e a baixa continuam sendo
              feitos no Omie.
            </p>
            <div className="space-y-1">
              <Label htmlFor="omie-pagamento">Pagar em *</Label>
              <Input
                id="omie-pagamento"
                type="date"
                min={hoje()}
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="omie-observacao">Observação</Label>
              <Textarea
                id="omie-observacao"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(false)} disabled={liberando}>
              Cancelar
            </Button>
            <Button onClick={liberar} disabled={liberando || !dataPagamento || aConfirmar.length === 0}>
              {liberando && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Confirmar liberação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
