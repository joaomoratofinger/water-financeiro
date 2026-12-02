"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, ArrowLeft, Download, Loader2, Printer } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import {
  SETOR_LABELS,
  exportarFolhaCsv,
  formatBatida,
  formatDia,
  formatHoras,
  formatPeriodo,
  imprimirFolha,
  situacoesDoDia,
  type PontoDia,
  type PontoFolha,
} from "@/lib/ponto"

type Props = {
  colaboradorId: number
  inicio: string
  fim: string
  /** Muda a cada "Filtrar", para recarregar mesmo sem alteração no período. */
  versao: number
  onVoltar: () => void
}

export function FolhaPonto({ colaboradorId, inicio, fim, versao, onVoltar }: Props) {
  const [folha, setFolha] = useState<PontoFolha | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      setFolha(null)
      setError(null)
      try {
        const params = new URLSearchParams({ inicio, fim })
        const res = await fetch(`/api/financeiro/relatorios/ponto/${colaboradorId}?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const body = await res.json()
        if (!res.ok) throw new Error(body?.message ?? "Erro ao carregar folha de ponto")
        if (!controller.signal.aborted) setFolha(body)
      } catch (e) {
        if (controller.signal.aborted) return
        setError(e instanceof Error ? e.message : "Erro desconhecido")
      }
    }
    load()
    return () => controller.abort()
  }, [colaboradorId, inicio, fim, versao])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onVoltar}>
          <ArrowLeft /> Todos os colaboradores
        </Button>
        {folha && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => exportarFolhaCsv(folha)}>
              <Download /> CSV
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => imprimirFolha(folha)}>
              <Printer /> Imprimir / PDF
            </Button>
          </div>
        )}
      </div>

      {error ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      ) : !folha ? (
        <div className="flex items-center gap-2 justify-center py-8 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando folha de ponto…
        </div>
      ) : (
        <FolhaConteudo folha={folha} />
      )}
    </div>
  )
}

function FolhaConteudo({ folha }: { folha: PontoFolha }) {
  const { collaborator, totals } = folha
  const mediaPorDia = totals.daysWorked > 0 ? totals.totalMs / totals.daysWorked : 0

  const indicadores: { label: string; valor: string | number; alerta?: boolean }[] = [
    { label: "Total do período", valor: formatHoras(totals.totalMs) },
    { label: "Dias trabalhados", valor: totals.daysWorked },
    { label: "Média por dia", valor: formatHoras(mediaPorDia) },
    { label: "Sábados e domingos", valor: formatHoras(totals.weekendMs) },
    { label: "Dias úteis sem registro", valor: totals.missingWeekdays },
    { label: "Dias com pendência", valor: totals.issueDays, alerta: totals.issueDays > 0 },
  ]

  return (
    <>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{collaborator.name}</h2>
          <Badge variant="secondary">{SETOR_LABELS[collaborator.sector]}</Badge>
          {!collaborator.active && <Badge variant="outline">Inativo</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {[collaborator.position, collaborator.email, formatPeriodo(folha.period)].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {indicadores.map(({ label, valor, alerta }) => (
          <Card key={label}>
            <CardHeader className="pb-1"><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
            <CardContent>
              <p className={cn("text-xl font-bold", alerta && "text-amber-600")}>{valor}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {totals.issueDays > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Confira os dias sinalizados antes de fechar o pagamento. Sessões sem saída não entram no total.
            {totals.reviewMs > 0 && (
              <>
                {" "}O total inclui <strong>{formatHoras(totals.reviewMs)}</strong> de batidas encerradas
                automaticamente ou que atravessam a meia-noite.
              </>
            )}{" "}
            As correções de batidas encerradas são feitas em Meu Ponto, por quem tem permissão para editar.
          </p>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Ponto diário</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 px-2 font-medium">Dia</th>
                  <th className="py-2 px-2 font-medium">Batidas (entrada – saída)</th>
                  <th className="py-2 px-2 font-medium text-right">Intervalo</th>
                  <th className="py-2 px-2 font-medium text-right">Total do dia</th>
                  <th className="py-2 px-2 font-medium text-right">Acumulado</th>
                  <th className="py-2 px-2 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {folha.days.map((dia) => <LinhaDia key={dia.date} dia={dia} />)}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="py-2 px-2" colSpan={3}>Total do período</td>
                  <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap">{formatHoras(totals.totalMs)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Horários de Brasília. Os totais consideram os segundos de cada batida, então podem diferir em alguns
            minutos da soma dos valores exibidos. Feriados e ausências justificadas aparecem como “Sem registro”.
          </p>
        </CardContent>
      </Card>
    </>
  )
}

function LinhaDia({ dia }: { dia: PontoDia }) {
  const comPendencia = dia.issues.length > 0

  return (
    <tr
      className={cn(
        "border-b last:border-0",
        dia.isWeekend && "bg-muted/50",
        dia.isFuture && "text-muted-foreground",
        comPendencia && "bg-amber-50 text-amber-950",
      )}
    >
      <td className="py-2 px-2 whitespace-nowrap">
        <span className="font-medium">{formatDia(dia.date, "dd/MM")}</span>{" "}
        <span className="text-muted-foreground">{formatDia(dia.date, "EEEEEE")}</span>
      </td>
      <td className="py-2 px-2">
        {dia.punches.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {dia.punches.map((batida) => (
              <span
                key={batida.sessionId}
                className={cn(
                  "rounded border bg-background px-2 py-0.5 tabular-nums whitespace-nowrap text-foreground",
                  batida.status === "running" && "border-emerald-400 text-emerald-700",
                  batida.status !== "running" && batida.status !== "closed" && "border-amber-500 text-amber-700",
                )}
              >
                {formatBatida(batida)}
              </span>
            ))}
          </div>
        )}
      </td>
      <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap">
        {dia.breakMs > 0 ? formatHoras(dia.breakMs) : "—"}
      </td>
      <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap font-medium">
        {dia.workedMs > 0 ? formatHoras(dia.workedMs) : "—"}
      </td>
      <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap">
        {dia.isFuture ? "—" : formatHoras(dia.accumulatedMs)}
      </td>
      <td className={cn("py-2 px-2", comPendencia ? "font-medium text-amber-700" : "text-muted-foreground")}>
        {situacoesDoDia(dia).join(", ")}
      </td>
    </tr>
  )
}
