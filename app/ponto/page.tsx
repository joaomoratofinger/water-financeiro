"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Clock, Loader2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  format,
} from "date-fns"

type Periodo = "dia" | "semana" | "mes"

type Colaborador = {
  id: number
  full_name: string
  active?: boolean
}

type PontoCollaborator = {
  userId: number
  name: string
  totalMs: number
  openSessionsCount: number
}

type PontoData = {
  period: { from: string; to: string }
  kpis: {
    totalMs: number
    collaboratorCount: number
    activeCollaboratorCount: number
    openSessionsCount: number
    avgMsPerCollaborator: number
  }
  byCollaborator: PontoCollaborator[]
}

function formatHoras(ms: number): string {
  const totalMinutos = Math.round(ms / 60000)
  const horas = Math.floor(totalMinutos / 60)
  const minutos = totalMinutos % 60
  return `${horas}h ${minutos.toString().padStart(2, "0")}m`
}

function rangeFor(periodo: Periodo, referencia: Date): { inicio: string; fim: string } {
  if (periodo === "dia") {
    return { inicio: format(startOfDay(referencia), "yyyy-MM-dd"), fim: format(endOfDay(referencia), "yyyy-MM-dd") }
  }
  if (periodo === "semana") {
    return {
      inicio: format(startOfWeek(referencia, { weekStartsOn: 1 }), "yyyy-MM-dd"),
      fim: format(endOfWeek(referencia, { weekStartsOn: 1 }), "yyyy-MM-dd"),
    }
  }
  return { inicio: format(startOfMonth(referencia), "yyyy-MM-dd"), fim: format(endOfMonth(referencia), "yyyy-MM-dd") }
}

export default function PontoPage() {
  const hoje = new Date()
  const [periodo, setPeriodo] = useState<Periodo>("mes")
  const [inicio, setInicio] = useState(rangeFor("mes", hoje).inicio)
  const [fim, setFim] = useState(rangeFor("mes", hoje).fim)

  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [colaboradoresSelecionados, setColaboradoresSelecionados] = useState<number[]>([])
  const [buscaColaborador, setBuscaColaborador] = useState("")

  const [data, setData] = useState<PontoData | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingColaboradores, setLoadingColaboradores] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadColaboradores = async () => {
      setLoadingColaboradores(true)
      try {
        const res = await fetch("/api/financeiro/colaboradores", { cache: "no-store" })
        if (!res.ok) throw new Error("Erro ao carregar colaboradores")
        const lista: Colaborador[] = await res.json()
        setColaboradores(
          lista
            .filter((c) => c.active !== false)
            .sort((a, b) => a.full_name.localeCompare(b.full_name)),
        )
      } catch {
        // Filtro de colaboradores é opcional; a tela funciona normalmente sem a lista.
      } finally {
        setLoadingColaboradores(false)
      }
    }
    loadColaboradores()
  }, [])

  const selecionarPeriodo = (novoPeriodo: Periodo) => {
    setPeriodo(novoPeriodo)
    const range = rangeFor(novoPeriodo, hoje)
    setInicio(range.inicio)
    setFim(range.fim)
  }

  const load = useCallback(async () => {
    if (!inicio || !fim) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ inicio, fim })
      if (colaboradoresSelecionados.length > 0) {
        params.set("colaboradores", colaboradoresSelecionados.join(","))
      }
      const res = await fetch(`/api/financeiro/relatorios/ponto?${params}`, { cache: "no-store" })
      if (!res.ok) throw new Error("Erro ao carregar dados de ponto")
      setData(await res.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro desconhecido")
    } finally {
      setLoading(false)
    }
  }, [inicio, fim, colaboradoresSelecionados])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const colaboradoresFiltrados = useMemo(() => {
    const termo = buscaColaborador.trim().toLowerCase()
    if (!termo) return colaboradores
    return colaboradores.filter((c) => c.full_name.toLowerCase().includes(termo))
  }, [colaboradores, buscaColaborador])

  const toggleColaborador = (id: number) => {
    setColaboradoresSelecionados((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <Clock className="h-6 w-6 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Ponto — Base para Folha de Pagamento</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Horas trabalhadas por colaborador (Meu Ponto), agrupadas por dia, semana ou mês, para apoiar o cálculo de pagamentos.
        </p>
      </div>

      <div className="page-detail-content space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Filtros</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="flex gap-1">
                {(["dia", "semana", "mes"] as Periodo[]).map((opcao) => (
                  <Button
                    key={opcao}
                    type="button"
                    size="sm"
                    variant={periodo === opcao ? "default" : "outline"}
                    onClick={() => selecionarPeriodo(opcao)}
                  >
                    {opcao === "dia" ? "Dia" : opcao === "semana" ? "Semana" : "Mês"}
                  </Button>
                ))}
              </div>
              <div className="space-y-1">
                <Label htmlFor="inicio">Início</Label>
                <Input id="inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className="w-40" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fim">Fim</Label>
                <Input id="fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="w-40" />
              </div>
              <Button onClick={load} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Filtrar"}
              </Button>
            </div>

            <div className="space-y-2">
              <Label>Colaboradores</Label>
              <p className="text-xs text-muted-foreground">Nenhum selecionado = todos os colaboradores ativos.</p>
              <Input
                placeholder="Buscar colaborador..."
                value={buscaColaborador}
                onChange={(e) => setBuscaColaborador(e.target.value)}
                className="w-full sm:w-72"
              />
              <div className="border rounded-md max-h-48 overflow-y-auto p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                {loadingColaboradores ? (
                  <div className="col-span-full flex items-center gap-2 text-sm text-muted-foreground py-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando colaboradores…
                  </div>
                ) : colaboradoresFiltrados.length === 0 ? (
                  <p className="col-span-full text-sm text-muted-foreground py-2">Nenhum colaborador encontrado.</p>
                ) : (
                  colaboradoresFiltrados.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-sm py-1 px-1 rounded hover:bg-muted/50 cursor-pointer">
                      <Checkbox
                        checked={colaboradoresSelecionados.includes(c.id)}
                        onCheckedChange={() => toggleColaborador(c.id)}
                      />
                      {c.full_name}
                    </label>
                  ))
                )}
              </div>
              {colaboradoresSelecionados.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setColaboradoresSelecionados([])}>
                  Limpar seleção ({colaboradoresSelecionados.length})
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-sm">Total de Horas</CardTitle></CardHeader>
              <CardContent><p className="text-xl font-bold">{formatHoras(data.kpis.totalMs)}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-sm">Colaboradores</CardTitle></CardHeader>
              <CardContent><p className="text-xl font-bold">{data.kpis.collaboratorCount}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-sm">Média por Colaborador</CardTitle></CardHeader>
              <CardContent><p className="text-xl font-bold">{formatHoras(data.kpis.avgMsPerCollaborator)}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-sm">Sessões em Aberto</CardTitle></CardHeader>
              <CardContent>
                <p className={cn("text-xl font-bold", data.kpis.openSessionsCount > 0 && "text-amber-600")}>
                  {data.kpis.openSessionsCount}
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">Horas por Colaborador</CardTitle></CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center gap-2 justify-center py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
              </div>
            ) : !data || data.byCollaborator.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhum registro de ponto no período selecionado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Colaborador</th>
                      <th className="py-2 pr-4 font-medium text-right">Total de Horas</th>
                      <th className="py-2 pr-4 font-medium text-right">Sessões em Aberto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCollaborator.map((c) => (
                      <tr key={c.userId} className="border-b last:border-0">
                        <td className="py-2 pr-4">{c.name}</td>
                        <td className="py-2 pr-4 text-right">{formatHoras(c.totalMs)}</td>
                        <td className={cn("py-2 pr-4 text-right", c.openSessionsCount > 0 && "text-amber-600 font-medium")}>
                          {c.openSessionsCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
