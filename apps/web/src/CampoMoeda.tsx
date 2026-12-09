import type { InputHTMLAttributes } from 'react'
import { CampoFormatado } from './CampoFormatado'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: number
  min?: number
  max?: number
  onChange: (valor: number) => void
}

const fmtInput = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function formatarValor(valor: number): string {
  return fmtInput.format(Number.isFinite(valor) ? valor : 0)
}

function lerMoeda(texto: string): number | undefined {
  const t = texto.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '')
  if (t === '') return 0
  if (t.includes(',')) {
    const norm = t.replace(/\./g, '').replace(',', '.')
    if (!/^\d+(\.\d*)?$/.test(norm)) return undefined
    const n = Number(norm)
    return Number.isFinite(n) ? n : undefined
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    const n = Number(t.replace(/\./g, ''))
    return Number.isFinite(n) ? n : undefined
  }
  if (/^\d+(\.\d*)?$/.test(t)) {
    const n = Number(t)
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}

/** Campo monetário com prefixo R$ e duas casas decimais (,00). */
export function CampoMoeda(props: Props) {
  return (
    <CampoFormatado
      {...props}
      unidade="R$"
      posicaoUnidade="inicio"
      formatar={formatarValor}
      ler={lerMoeda}
      normalizar={(n) => Math.round(n * 100) / 100}
    />
  )
}
