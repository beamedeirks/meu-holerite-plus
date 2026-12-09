import { useState, type InputHTMLAttributes } from 'react'

export type CampoFormatadoProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: number
  min?: number
  max?: number
  unidade: string
  posicaoUnidade?: 'inicio' | 'fim'
  formatar: (valor: number) => string
  ler: (texto: string) => number | undefined
  normalizar?: (valor: number) => number
  onChange: (valor: number) => void
}

/**
 * Campo numérico formatado com unidade fixa (prefixo ou sufixo).
 * Seleciona ao focar, valida durante a digitação e formata ao sair do foco.
 */
export function CampoFormatado({
  value,
  min = 0,
  max,
  unidade,
  posicaoUnidade = 'inicio',
  formatar,
  ler,
  normalizar = (v) => v,
  onChange,
  onFocus,
  onBlur,
  className,
  ...resto
}: CampoFormatadoProps) {
  const [focado, setFocado] = useState(false)
  const [textoEditado, setTextoEditado] = useState('')
  const [invalido, setInvalido] = useState(false)

  const valorExibido = focado ? textoEditado : formatar(value)
  const tag = (
    <span className={`campo-unidade-tag ${posicaoUnidade}`} aria-hidden="true">
      {unidade}
    </span>
  )

  return (
    <div className={className ? `campo-unidade ${className}` : 'campo-unidade'} data-invalido={invalido || undefined}>
      {posicaoUnidade === 'inicio' && tag}
      <input
        {...resto}
        type="text"
        inputMode="decimal"
        value={valorExibido}
        aria-invalid={invalido || undefined}
        onFocus={(e) => {
          setTextoEditado(formatar(value))
          setFocado(true)
          e.target.select()
          onFocus?.(e)
        }}
        onChange={(e) => {
          const t = e.target.value
          setTextoEditado(t)
          const n = ler(t)
          const valido = n !== undefined && n >= min && (max === undefined || n <= max)
          setInvalido(!valido)
          if (valido) onChange(normalizar(n))
        }}
        onBlur={(e) => {
          setFocado(false)
          setInvalido(false)
          onBlur?.(e)
        }}
      />
      {posicaoUnidade === 'fim' && tag}
    </div>
  )
}
