import { format } from "date-fns"

export function gerarParcelas(
  valorTotal: number,
  numParcelas: number,
  primeiraData: string,
  intervaloDias: number,
) {
  if (!valorTotal || !numParcelas || !primeiraData) return []
  const valorParcela = Math.floor(Math.round(valorTotal * 100) / numParcelas) / 100
  const linhas: { valor: string; data_vencimento: string }[] = []
  let acumulado = 0
  const base = new Date(`${primeiraData}T00:00:00`)
  for (let i = 0; i < numParcelas; i++) {
    const isLast = i === numParcelas - 1
    const valor = isLast ? Number((valorTotal - acumulado).toFixed(2)) : valorParcela
    acumulado += valorParcela
    const data = new Date(base)
    data.setDate(data.getDate() + intervaloDias * i)
    linhas.push({ valor: valor.toFixed(2), data_vencimento: format(data, "yyyy-MM-dd") })
  }
  return linhas
}
