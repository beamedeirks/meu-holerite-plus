import { useEffect, useState, type FocusEvent, type InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: number
  onChange: (valor: number) => void
}

/**
 * Campo numérico que não briga com quem digita:
 * - ao focar, seleciona o conteúdo: digitar substitui o valor (nada de "05" por causa do 0);
 * - permite apagar tudo enquanto edita (vazio vale 0 para o cálculo);
 * - ao sair vazio, volta a mostrar o valor atual.
 * Use no lugar de `<input type="number">` em todas as telas.
 */
export function CampoNumero({ value, onChange, onFocus, onBlur, ...resto }: Props) {
  const [texto, setTexto] = useState(() => String(value))

  // Valor mudou por fora (ex.: recálculo, troca de mês): reflete no campo.
  useEffect(() => {
    setTexto((atual) => (atual !== '' && Number(atual) === value ? atual : atual === '' && value === 0 ? atual : String(value)))
  }, [value])

  return (
    <input
      {...resto}
      type="number"
      inputMode="decimal"
      value={texto}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        e.target.select()
        onFocus?.(e)
      }}
      onChange={(e) => {
        const t = e.target.value
        setTexto(t)
        const n = t === '' ? 0 : Number(t)
        if (Number.isFinite(n)) onChange(n)
      }}
      onBlur={(e) => {
        if (texto === '') setTexto(String(value))
        onBlur?.(e)
      }}
    />
  )
}
