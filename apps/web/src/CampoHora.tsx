import type { InputHTMLAttributes } from 'react'
import { CampoFormatado } from './CampoFormatado'
import { hhmm, lerHoras } from './formato'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: number
  min?: number
  max?: number
  onChange: (valor: number) => void
}

function formatarHora(valor: number): string {
  return hhmm(Number.isFinite(valor) ? valor : 0)
}

function lerHoraInput(texto: string): number | undefined {
  const t = texto.trim().replace(/\s*h$/i, '')
  if (t === '') return 0
  const lido = lerHoras(t)
  if (lido !== null && lido !== undefined) return lido
  const hm = /^(\d{1,4}):([0-5]\d)$/.exec(t)
  if (hm) return Number(hm[1]) + Number(hm[2]) / 60
  if (/^\d{1,4}([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'))
  return undefined
}

/** Campo de horas com sufixo h e formatação hh:mm (ex.: 44:00 h). */
export function CampoHora(props: Props) {
  return (
    <CampoFormatado
      {...props}
      unidade="h"
      posicaoUnidade="fim"
      formatar={formatarHora}
      ler={lerHoraInput}
    />
  )
}
