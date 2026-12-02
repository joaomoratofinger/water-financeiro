"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Clock, Download, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { FolhaPonto } from "@/components/folha-ponto"
import { cn } from "@/lib/utils"
import {
  SETOR_LABELS,
  exportarResumoCsv,
  formatHoras,
  formatPeriodo,
  setorDe,
  type PontoResumo,
  type PontoSetor,
} from "@/lib/ponto"
import {
  addDays,
  addMonths,
  addWeeks,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  format,
  parseISO,
} from "date-fns"

type Periodo = "dia" | "semana" | "mes"

type Colaborador = {
  id: number
  full_name: string
  email: string
  sector?: string | null
  active?: boolean
}

type Filtros = {
  inicio: string
  fim: string
  setor: PontoSetor | null
  colaboradores: number[]
}

const PERIODO_LABELS: Record<Periodo, string> = { dia: "Dia", semana: "Semana", mes: "Mês" }
const SETORES = Object.keys(SETOR_LABELS) as PontoSetor[]

function rangeFor(periodo: Periodo, referencia: Date): { inicio: string; fim: string } {
  if (periodo === "dia") {
    const dia = format(referencia, "yyyy-MM-dd")
    return { inicio: dia, fim: dia }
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
  /** null = datas escolhidas manualmente. */
  const [periodo, setPeriodo] = useState<Periodo | null>("mes")
  /** Valores nos campos; só valem para os dados depois de aplicados. */
  const [filtros, setFiltros] = useState<Filtros>(() => ({
    ...rangeFor("mes", new Date()),
    setor: null,
    colaboradores: [],
  }))
  const [aplicados, setAplicados] = useState({ ...filtros, versao: 0 })

  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [buscaColaborador, setBuscaColaborador] = useState("")
  const [colaboradorAberto, setColaboradorAberto] = useState<number | null>(null)

  const [data, setData] = useState<PontoResumo | null>(null)
  const [loading, setLoading] = useState(true)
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

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ inicio: aplicados.inicio, fim: aplicados.fim })
        if (aplicados.setor) params.set("setor", aplicados.setor)
        if (aplicados.colaboradores.length > 0) params.set("colaboradores", aplicados.colaboradores.join(","))

        const res = await fetch(`/api/financeiro/relatorios/ponto?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const body = await res.json()
        if (!res.ok) throw new Error(body?.message ?? "Erro ao carregar dados de ponto")
        if (!controller.signal.aborted) setData(body)
      } catch (e) {
        if (controller.signal.aborted) return
        // Não deixa na tela horas de um filtro diferente do selecionado.
        setData(null)
        setError(e instanceof Error ? e.message : "Erro desconhecido")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [aplicados])

  const periodoInvalido = !filtros.inicio || !filtros.fim || filtros.inicio > filtros.fim

  const aplicar = (mudancas: Partial<Filtros> = {}) => {
    const novos = { ...filtros, ...mudancas }
    setFiltros(novos)
    if (!novos.inicio || !novos.fim || novos.inicio > novos.fim) return
    setAplicados((prev) => ({ ...novos, versao: prev.versao + 1 }))
  }

  const selecionarPeriodo = (novoPeriodo: Periodo) => {
    setPeriodo(novoPeriodo)
    aplicar(rangeFor(novoPeriodo, new Date()))
  }

  const moverPeriodo = (direcao: 1 | -1) => {
    if (!periodo) return
    const mover = periodo === "dia" ? addDays : periodo === "semana" ? addWeeks : addMonths
    aplicar(rangeFor(periodo, mover(parseISO(filtros.inicio), direcao)))
  }

  const alterarData = (campo: "inicio" | "fim", valor: string) => {
    setPeriodo(null)
    setFiltros((prev) => ({ ...prev, [campo]: valor }))
  }

  const selecionarSetor = (setor: PontoSetor | null) => {
    setColaboradorAberto(null)
    const idsDoSetor = new Set(
      colaboradores.filter((c) => !setor || setorDe(c.sector) === setor).map((c) => c.id),
    )
    aplicar({ setor, colaboradores: filtros.colaboradores.filter((id) => idsDoSetor.has(id)) })
  }

  const toggleColaborador = (id: number) => {
    setFiltros((prev) => ({
      ...prev,
      colaboradores: prev.colaboradores.includes(id)
        ? prev.colaboradores.filter((c) => c !== id)
        : [...prev.colaboradores, id],
    }))
  }

  const colaboradoresFiltrados = useMemo(() => {
    const termo = buscaColaborador.trim().toLowerCase()
    return colaboradores.filter(
      (c) =>
        (!filtros.setor || setorDe(c.sector) === filtros.setor) &&
        (!termo || c.full_name.toLowerCase().includes(termo)),
    )
  }, [colaboradores, buscaColaborador, filtros.setor])

  /** Nomes repetidos são cadastros diferentes: mostra o e-mail para não confundir. */
  const nomesRepetidos = useMemo(() => {
    const vistos = new Set<string>()
    const repetidos = new Set<string>()
    for (const { full_name } of colaboradores) {
      if (vistos.has(full_name)) repetidos.add(full_name)
      vistos.add(full_name)
    }
    return repetidos
  }, [colaboradores])

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <Clock className="h-6 w-6 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Folha de Ponto</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Horas registradas em Meu Ponto, para apoiar o cálculo dos salários. Clique em um colaborador para ver as
          batidas de cada dia e o acumulado.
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label="Período anterior"
                  disabled={!periodo}
                  onClick={() => moverPeriodo(-1)}
                >
                  <ChevronLeft />
                </Button>
                {(Object.keys(PERIODO_LABELS) as Periodo[]).map((opcao) => (
                  <Button
                    key={opcao}
                    type="button"
                    size="sm"
                    variant={periodo === opcao ? "default" : "outline"}
                    onClick={() => selecionarPeriodo(opcao)}
                  >
                    {PERIODO_LABELS[opcao]}
                  </Button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label="Próximo período"
                  disabled={!periodo}
                  onClick={() => moverPeriodo(1)}
                >
                  <ChevronRight />
                </Button>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inicio">Início</Label>
                <Input
                  id="inicio"
                  type="date"
                  value={filtros.inicio}
                  onChange={(e) => alterarData("inicio", e.target.value)}
                  className="w-40"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fim">Fim</Label>
                <Input
                  id="fim"
                  type="date"
                  value={filtros.fim}
                  onChange={(e) => alterarData("fim", e.target.value)}
                  className="w-40"
                />
              </div>
              <Button onClick={() => aplicar()} disabled={loading || periodoInvalido}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Filtrar"}
              </Button>
            </div>
            {periodoInvalido && (
              <p className="text-sm text-destructive">Informe um período válido, com o fim igual ou posterior ao início.</p>
            )}

            {colaboradorAberto == null && (
              <>
                <div className="space-y-2">
                  <Label>Setor</Label>
                  <div className="flex flex-wrap gap-1">
                    {[null, ...SETORES].map((setor) => (
                      <Button
                        key={setor ?? "todos"}
                        type="button"
                        size="sm"
                        variant={filtros.setor === setor ? "default" : "outline"}
                        onClick={() => selecionarSetor(setor)}
                      >
                        {setor ? SETOR_LABELS[setor] : "Todos"}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Colaboradores</Label>
                  <p className="text-xs text-muted-foreground">
                    Nenhum selecionado = todos os ativos{filtros.setor ? ` de ${SETOR_LABELS[filtros.setor]}` : ""},
                    mais os inativos com ponto no período. Marque e clique em Filtrar.
                  </p>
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
                            checked={filtros.colaboradores.includes(c.id)}
                            onCheckedChange={() => toggleColaborador(c.id)}
                          />
                          <span className="min-w-0">
                            {c.full_name}
                            {nomesRepetidos.has(c.full_name) && (
                              <span className="block truncate text-xs text-muted-foreground">{c.email}</span>
                            )}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                  {filtros.colaboradores.length > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => aplicar({ colaboradores: [] })}>
                      Limpar seleção ({filtros.colaboradores.length})
                    </Button>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {colaboradorAberto != null ? (
          <FolhaPonto
            colaboradorId={colaboradorAberto}
            inicio={aplicados.inicio}
            fim={aplicados.fim}
            versao={aplicados.versao}
            onVoltar={() => setColaboradorAberto(null)}
          />
        ) : error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        ) : loading || !data ? (
          <div className="flex items-center gap-2 justify-center py-8 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : (
          <ResumoPonto data={data} nomesRepetidos={nomesRepetidos} onAbrir={setColaboradorAberto} />
        )}
      </div>
    </div>
  )
}

function ResumoPonto({
  data,
  nomesRepetidos,
  onAbrir,
}: {
  data: PontoResumo
  nomesRepetidos: Set<string>
  onAbrir: (id: number) => void
}) {
  const { kpis } = data

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Total de Horas</CardTitle></CardHeader>
          <CardContent><p className="text-xl font-bold">{formatHoras(kpis.totalMs)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Com ponto no período</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xl font-bold">
              {kpis.activeCollaboratorCount}
              <span className="text-sm font-normal text-muted-foreground"> de {kpis.collaboratorCount}</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Média por Colaborador</CardTitle></CardHeader>
          <CardContent><p className="text-xl font-bold">{formatHoras(kpis.avgMsPerCollaborator)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Horas a Conferir</CardTitle></CardHeader>
          <CardContent>
            <p className={cn("text-xl font-bold", kpis.reviewMs > 0 && "text-amber-600")}>{formatHoras(kpis.reviewMs)}</p>
            <p className="text-xs text-muted-foreground">
              Já incluídas no total. {kpis.issueDays} {kpis.issueDays === 1 ? "dia" : "dias"} com pendência.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Sessões em Aberto</CardTitle></CardHeader>
          <CardContent>
            <p className={cn("text-xl font-bold", kpis.openSessionsCount > 0 && "text-amber-600")}>
              {kpis.openSessionsCount}
            </p>
            <p className="text-xs text-muted-foreground">Iniciadas no período; não somam no total.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="text-base">Horas por Colaborador</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">{formatPeriodo(data.period)}</p>
          </div>
          {data.byCollaborator.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => exportarResumoCsv(data)}>
              <Download /> CSV
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {data.byCollaborator.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Nenhum colaborador encontrado para os filtros selecionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Colaborador</th>
                    <th className="py-2 pr-4 font-medium">Setor</th>
                    <th className="py-2 pr-4 font-medium text-right">Dias Trabalhados</th>
                    <th className="py-2 pr-4 font-medium text-right">Total de Horas</th>
                    <th className="py-2 pr-4 font-medium text-right">Sáb./Dom.</th>
                    <th className="py-2 pr-4 font-medium text-right">Dias Úteis sem Registro</th>
                    <th className="py-2 pr-4 font-medium text-right">Pendências</th>
                    <th className="py-2 pr-4 font-medium text-right">Em Aberto</th>
                    <th className="w-6" />
                  </tr>
                </thead>
                <tbody>
                  {data.byCollaborator.map((c) => (
                    <tr
                      key={c.userId}
                      className="border-b last:border-0 cursor-pointer hover:bg-muted/50"
                      onClick={() => onAbrir(c.userId)}
                    >
                      <td className="py-2 pr-4">
                        {/* Botão real para abrir pelo teclado; o clique sobe para a linha. */}
                        <button type="button" className="text-left font-medium hover:underline">
                          {c.name}
                        </button>
                        {!c.active && <Badge variant="outline" className="ml-2">Inativo</Badge>}
                        {nomesRepetidos.has(c.name) && (
                          <span className="block text-xs text-muted-foreground">{c.email}</span>
                        )}
                      </td>
                      <td className="py-2 pr-4 whitespace-nowrap">{SETOR_LABELS[c.sector]}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{c.daysWorked}</td>
                      <td className="py-2 pr-4 text-right tabular-nums whitespace-nowrap font-medium">{formatHoras(c.totalMs)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums whitespace-nowrap">
                        {c.weekendMs > 0 ? formatHoras(c.weekendMs) : "—"}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">{c.missingWeekdays}</td>
                      <td className={cn("py-2 pr-4 text-right tabular-nums", c.issueDays > 0 && "text-amber-600 font-medium")}>
                        {c.issueDays}
                      </td>
                      <td className={cn("py-2 pr-4 text-right tabular-nums", c.openSessionsCount > 0 && "text-amber-600 font-medium")}>
                        {c.openSessionsCount}
                      </td>
                      <td><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}
