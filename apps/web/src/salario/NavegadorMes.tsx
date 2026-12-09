import { MESES } from '../formato'

interface Props {
  mes: number // 1..12
  ano: number
  aoMudar: (mes: number) => void
  /** Meses com férias: aparecem marcados na lista. */
  comFerias?: Set<number>
}

/** ‹ mar/2026 › — troca o mês de competência sem abrir a lista. */
export function NavegadorMes({ mes, ano, aoMudar, comFerias }: Props) {
  return (
    <div className="navegador-mes" role="group" aria-label="Mês de competência">
      <button type="button" className="nav-seta" aria-label="Mês anterior" disabled={mes <= 1} onClick={() => aoMudar(mes - 1)}>‹</button>
      <select aria-label="Escolher o mês de competência" value={mes} onChange={(e) => aoMudar(Number(e.target.value))}>
        {MESES.map((nome, i) => <option key={nome} value={i + 1}>{nome}/{ano}{comFerias?.has(i + 1) ? ' · férias' : ''}</option>)}
      </select>
      <button type="button" className="nav-seta" aria-label="Próximo mês" disabled={mes >= 12} onClick={() => aoMudar(mes + 1)}>›</button>
    </div>
  )
}
