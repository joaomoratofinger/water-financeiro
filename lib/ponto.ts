import { format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"

export type PontoSetor = "architecture" | "engineering" | "other"

export const SETOR_LABELS: Record<PontoSetor, string> = {
  architecture: "Arquitetura",
  engineering: "Engenharia",
  other: "Outros setores",
}

/** Mesma classificação usada pela API (cargos "Padrão" do RH não têm setor). */
export function setorDe(sector?: string | null): PontoSetor {
  if (sector === "architecture") return "architecture"
  if (sector === "engineering" || sector === "engenharia") return "engineering"
  return "other"
}

export type PontoPessoa = {
  userId: number
  name: string
  email: string
  position: string | null
  sector: PontoSetor
  active: boolean
}

export type PontoTotais = {
  totalMs: number
  daysWorked: number
  weekendMs: number
  reviewMs: number
  issueDays: number
  missingWeekdays: number
  openSessionsCount: number
}

export type PontoColaborador = PontoPessoa & PontoTotais

export type PontoResumo = {
  period: { from: string; to: string }
  kpis: {
    totalMs: number
    collaboratorCount: number
    activeCollaboratorCount: number
    openSessionsCount: number
    avgMsPerCollaborator: number
    reviewMs: number
    issueDays: number
  }
  byCollaborator: PontoColaborador[]
}

export type PontoPendencia = "missing_exit" | "auto_closed" | "overnight" | "overlap"

export type PontoBatida = {
  sessionId: number
  startLabel: string
  endLabel: string | null
  durationMs: number
  status: "closed" | "running" | "missing_exit" | "auto_closed" | "overnight"
}

export type PontoDia = {
  date: string
  isWeekend: boolean
  isFuture: boolean
  isMissing: boolean
  punches: PontoBatida[]
  workedMs: number
  breakMs: number
  accumulatedMs: number
  issues: PontoPendencia[]
}

export type PontoFolha = {
  period: { from: string; to: string }
  collaborator: PontoPessoa
  days: PontoDia[]
  totals: PontoTotais
}

export const PENDENCIA_LABELS: Record<PontoPendencia, string> = {
  missing_exit: "Saída não registrada",
  auto_closed: "Encerrado automaticamente",
  overnight: "Atravessa a meia-noite",
  overlap: "Batidas sobrepostas",
}

export function formatHoras(ms: number): string {
  const totalMinutos = Math.round(ms / 60000)
  const horas = Math.floor(totalMinutos / 60)
  const minutos = totalMinutos % 60
  return `${horas}h ${minutos.toString().padStart(2, "0")}m`
}

export function formatDia(data: string, formato = "dd/MM/yyyy"): string {
  return format(parseISO(data), formato, { locale: ptBR })
}

export function formatPeriodo({ from, to }: { from: string; to: string }): string {
  return from === to ? formatDia(from) : `${formatDia(from)} a ${formatDia(to)}`
}

export function formatBatida(batida: PontoBatida): string {
  return `${batida.startLabel} – ${batida.endLabel ?? (batida.status === "running" ? "em andamento" : "sem saída")}`
}

/** Situação do dia em texto (tela, impressão e CSV usam o mesmo). */
export function situacoesDoDia(dia: PontoDia): string[] {
  if (dia.issues.length > 0) return dia.issues.map((issue) => PENDENCIA_LABELS[issue])
  if (dia.punches.some((p) => p.status === "running")) return ["Em andamento"]
  if (dia.isMissing) return ["Sem registro"]
  if (dia.isWeekend) return ["Fim de semana"]
  return []
}

// ---------- CSV ----------

/** Horas decimais com vírgula (8h30 = 8,50), prontas para multiplicar pelo valor da hora na planilha. */
function horasDecimais(ms: number): string {
  return (ms / 3_600_000).toFixed(2).replace(".", ",")
}

function celulaCsv(valor: string | number): string {
  // Prefixo evita que a planilha interprete o texto como fórmula.
  const texto = String(valor).replace(/^[=+\-@\t\r]/, "'$&")
  return `"${texto.replace(/"/g, '""')}"`
}

function baixarCsv(nome: string, linhas: (string | number)[][]) {
  // BOM + ";" para o Excel em português abrir com acentos e colunas corretas.
  const conteudo = "﻿" + linhas.map((linha) => linha.map(celulaCsv).join(";")).join("\r\n")
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = nome
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportarResumoCsv(resumo: PontoResumo) {
  baixarCsv(`ponto-resumo_${resumo.period.from}_${resumo.period.to}.csv`, [
    [
      "Colaborador",
      "E-mail",
      "Setor",
      "Dias trabalhados",
      "Total de horas",
      "Total (decimal)",
      "Sáb./dom. (decimal)",
      "Horas a conferir (decimal)",
      "Dias úteis sem registro",
      "Dias com pendência",
      "Sessões em aberto",
    ],
    ...resumo.byCollaborator.map((c) => [
      c.name,
      c.email,
      SETOR_LABELS[c.sector],
      c.daysWorked,
      formatHoras(c.totalMs),
      horasDecimais(c.totalMs),
      horasDecimais(c.weekendMs),
      horasDecimais(c.reviewMs),
      c.missingWeekdays,
      c.issueDays,
      c.openSessionsCount,
    ]),
  ])
}

export function exportarFolhaCsv(folha: PontoFolha) {
  const nome = folha.collaborator.name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toLowerCase()

  baixarCsv(`folha-ponto_${nome}_${folha.period.from}_${folha.period.to}.csv`, [
    ["Colaborador", folha.collaborator.name],
    ["Período", formatPeriodo(folha.period)],
    [],
    ["Data", "Dia", "Batidas", "Intervalo", "Total do dia", "Total (decimal)", "Acumulado", "Situação"],
    ...folha.days.map((dia) => [
      formatDia(dia.date),
      formatDia(dia.date, "EEEE"),
      dia.punches.map(formatBatida).join(" | "),
      formatHoras(dia.breakMs),
      formatHoras(dia.workedMs),
      horasDecimais(dia.workedMs),
      formatHoras(dia.accumulatedMs),
      situacoesDoDia(dia).join(", "),
    ]),
    [],
    ["Total do período", formatHoras(folha.totals.totalMs), horasDecimais(folha.totals.totalMs)],
  ])
}

// ---------- Impressão ----------

function escapeHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Imprime (ou salva em PDF) a folha com espaço para assinaturas, sem o layout do sistema. */
export function imprimirFolha(folha: PontoFolha) {
  const { collaborator, totals } = folha
  const linhas = folha.days
    .map(
      (dia) => `<tr class="${dia.isWeekend ? "fds" : ""}">
        <td>${formatDia(dia.date, "dd/MM")} ${formatDia(dia.date, "EEEEEE")}</td>
        <td>${escapeHtml(dia.punches.map(formatBatida).join("  |  ")) || "—"}</td>
        <td class="n">${dia.breakMs > 0 ? formatHoras(dia.breakMs) : "—"}</td>
        <td class="n">${dia.workedMs > 0 ? formatHoras(dia.workedMs) : "—"}</td>
        <td class="n">${dia.isFuture ? "—" : formatHoras(dia.accumulatedMs)}</td>
        <td>${escapeHtml(situacoesDoDia(dia).join(", "))}</td>
      </tr>`,
    )
    .join("")

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    <title>${escapeHtml(`Folha de ponto - ${collaborator.name}`)}</title>
    <style>
      @page { size: A4; margin: 12mm; }
      body { font: 10px Arial, sans-serif; color: #111; margin: 0; }
      h1 { font-size: 15px; margin: 0 0 6px; }
      p { margin: 2px 0; }
      table { width: 100%; border-collapse: collapse; margin: 10px 0; }
      th, td { border: 1px solid #bbb; padding: 2px 5px; text-align: left; }
      tr { break-inside: avoid; }
      .n { text-align: right; white-space: nowrap; }
      .fds { background: #f3f3f3; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .assinaturas { display: flex; gap: 40px; margin-top: 45px; break-inside: avoid; }
      .assinaturas div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
    </style></head><body>
    <h1>Folha de Ponto</h1>
    <p><b>Colaborador:</b> ${escapeHtml(collaborator.name)} (${escapeHtml(collaborator.email)})</p>
    <p><b>Setor:</b> ${SETOR_LABELS[collaborator.sector]}${collaborator.position ? ` &nbsp; <b>Cargo:</b> ${escapeHtml(collaborator.position)}` : ""}</p>
    <p><b>Período:</b> ${formatPeriodo(folha.period)}</p>
    <table><thead><tr><th>Dia</th><th>Batidas</th><th>Intervalo</th><th>Total</th><th>Acumulado</th><th>Situação</th></tr></thead>
    <tbody>${linhas}</tbody></table>
    <p><b>Total do período:</b> ${formatHoras(totals.totalMs)} &nbsp; <b>Dias trabalhados:</b> ${totals.daysWorked}
      &nbsp; <b>Sáb./dom.:</b> ${formatHoras(totals.weekendMs)} &nbsp; <b>Horas a conferir:</b> ${formatHoras(totals.reviewMs)}</p>
    <p>Os totais consideram os segundos de cada batida; sessões sem saída não são somadas. Feriados não são identificados.</p>
    <div class="assinaturas"><div>${escapeHtml(collaborator.name)}</div><div>Responsável</div></div>
    </body></html>`

  const iframe = document.createElement("iframe")
  iframe.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden"
  iframe.onload = () => {
    const janela = iframe.contentWindow
    if (!janela) return
    janela.onafterprint = () => setTimeout(() => iframe.remove(), 0)
    janela.focus()
    janela.print()
  }
  iframe.srcdoc = html
  document.body.appendChild(iframe)
}
