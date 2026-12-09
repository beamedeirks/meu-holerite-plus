const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export const moeda = (v: number) => brl.format(v)
export const horas = (v: number) => `${num.format(v)} h`
/** "2026-07-06" → "06/07". */
export const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2 })
export const percentual = (v: number) => pct.format(v)

/** Horas decimais → partes inteiras de horas e minutos (90,3333 → { horas: 90, minutos: 20 }). */
export const horasMinutos = (h: number) => {
  const total = Math.round(h * 60)
  return { horas: Math.floor(total / 60), minutos: total % 60 }
}

/** Horas decimais → "hh:mm" do holerite (90,3333 → "90:20"). */
export const hhmm = (h: number) => {
  const { horas: hr, minutos: min } = horasMinutos(h)
  return `${hr}:${String(min).padStart(2, '0')}`
}

/**
 * Lê horas como vêm no holerite ("90:20") ou decimais ("95,5", "95.5", "95").
 * Vazio = null (não lançado). Texto inválido = undefined.
 */
export function lerHoras(texto: string): number | null | undefined {
  const t = texto.trim()
  if (t === '') return null
  const hm = /^(\d{1,3}):([0-5]\d)$/.exec(t)
  if (hm) return Number(hm[1]) + Number(hm[2]) / 60
  if (/^\d{1,3}([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'))
  return undefined
}
