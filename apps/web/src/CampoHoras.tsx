import { useEffect, useState, type InputHTMLAttributes } from 'react'
import { hhmm, lerHoras } from './formato'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  /** Horas decimais; null = em branco (não lançado). */
  value: number | null
  onChange: (horas: number | null) => void
}

/**
 * Campo de horas no formato do holerite: aceita "90:20" ou decimal ("95,5").
 * Em branco = não lançado. Ao sair do campo, mostra sempre como hh:mm.
 */
export function CampoHoras({ value, onChange, onBlur, ...resto }: Props) {
  const [texto, setTexto] = useState(() => (value === null ? '' : hhmm(value)))
  const [invalido, setInvalido] = useState(false)

  // Valor mudou por fora (ex.: limpar o mês): reflete no campo.
  useEffect(() => {
    setTexto((atual) => {
      const lido = lerHoras(atual)
      if (lido === value || (lido != null && value != null && Math.abs(lido - value) < 1 / 120)) return atual
      return value === null ? '' : hhmm(value)
    })
  }, [value])

  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      placeholder="hh:mm"
      value={texto}
      aria-invalid={invalido || undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value
        setTexto(t)
        const h = lerHoras(t)
        setInvalido(h === undefined)
        if (h !== undefined) onChange(h)
      }}
      onBlur={(e) => {
        const h = lerHoras(texto)
        if (h !== undefined) setTexto(h === null ? '' : hhmm(h))
        onBlur?.(e)
      }}
    />
  )
}
