import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, NaoAutenticado, type Colaborador, type LancamentoHolerite, type PeriodoFerias, type SimulacaoCLT, type ValoresPagosHolerite } from './api'
import { CampoHora } from './CampoHora'
import { CampoHoras } from './CampoHoras'
import { CampoMoeda } from './CampoMoeda'
import { CampoNumero } from './CampoNumero'
import { ConferenciaHolerite } from './ConferenciaHolerite'
import { diasDeFeriasPorMes, errosFerias, FeriasDoAno } from './FeriasDoAno'
import { MESES, moeda } from './formato'

interface Props {
  colaborador: Colaborador
  aoSalvar: (atualizado: Colaborador) => void
  aoCancelar: () => void
  aoExpirar: () => void
  /** Abre a Simulação no mês pedido. */
  aoVerSalario?: (mes: number) => void
}

const VAZIO: LancamentoHolerite = { horasSobreaviso: null, horasBancoNormal: null, horasBanco100: null }

/**
 * Tudo o que muda de um mês para o outro, numa tabela só: salário (reajustes), horas
 * trabalhadas, escala de sobreaviso e o que veio no holerite (substitui a estimativa).
 */
export function MesAMes({ colaborador: c, aoSalvar, aoCancelar, aoExpirar, aoVerSalario }: Props) {
  const clt = c.regime === 'CLT'
  const banco = clt && c.clt?.tratamentoHorasExtras === 'banco'
  const adicional = Math.round((c.clt?.adicionalHoraExtra ?? 0.5) * 100)
  const ano = new Date().getFullYear()

  const [salarios, setSalarios] = useState(() => Array.from({ length: 12 }, (_, i) => c.salarioPorMes?.[i] ?? c.salario))
  const [horas, setHoras] = useState(() => [...c.horasMediasSemanaisPorMes])
  const [dias, setDias] = useState(() => [...c.diasSobreavisoPorMes])
  const [ppr, setPpr] = useState(() => Array.from({ length: 12 }, (_, i) => c.pprPorMes?.[i] ?? 0))
  const [abono, setAbono] = useState(() => Array.from({ length: 12 }, (_, i) => c.abonoPorMes?.[i] ?? 0))
  const [lanc, setLanc] = useState<LancamentoHolerite[]>(() =>
    Array.from({ length: 12 }, (_, i) => ({ ...VAZIO, ...c.lancamentosPorMes?.[i] })),
  )
  const [fechamentos, setFechamentos] = useState<Map<number, string>>(new Map())
  const [pagamentos, setPagamentos] = useState<Map<number, { adiantamento: string | null; saldo: string }>>(new Map())
  const [ferias, setFerias] = useState<PeriodoFerias[]>(() =>
    (c.feriasProgramadas ?? []).filter((f) => f.inicio.startsWith(`${ano}-`)).map((f) => ({ ...f })),
  )
  const [recibos, setRecibos] = useState<Map<string, SimulacaoCLT['feriasProgramadas'][number]>>(new Map())
  const [pagos, setPagos] = useState<ValoresPagosHolerite[]>(() =>
    Array.from({ length: 12 }, (_, i) => ({ sobreaviso: null, bancoNormal: null, banco100: null, dsr: null, ...c.valoresPagosPorMes?.[i] })),
  )
  const [conferencia, setConferencia] = useState<SimulacaoCLT['conferenciaHolerite'] | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dicaPos, setDicaPos] = useState<{ top: number; left: number } | null>(null)
  const tabelaRef = useRef<HTMLDivElement>(null)

  const mostrarDica = (el: HTMLElement) => {
    const cont = tabelaRef.current
    if (!cont) return
    const r = el.getBoundingClientRect()
    const cRect = cont.getBoundingClientRect()
    setDicaPos({ top: r.bottom - cRect.top + 6, left: Math.max(0, r.left - cRect.left) })
  }
  const esconderDica = () => setDicaPos(null)

  // Datas de pagamento e fechamentos do banco, só para sinalizar na tabela (quem calcula é a API).
  useEffect(() => {
    if (!clt) return
    api.simulacaoInicial().then(({ resultado }) => {
      if (resultado.regime !== 'CLT') return
      setPagamentos(new Map(resultado.pagamentosDoAno.map((pg) => [pg.mes, pg])))
      setRecibos(new Map(resultado.feriasProgramadas.map((x) => [x.inicio, x])))
      setConferencia(resultado.conferenciaHolerite)
      if (resultado.bancoDeHoras.fechamento)
        setFechamentos(new Map(resultado.bancoDeHoras.fechamento.ciclos.map((ci) => [ci.mesFechamento, ci.fim])))
    }, () => {})
  }, [clt])

  /** Reajuste: o mês alterado e os seguintes passam a ter o novo salário. */
  const mudarSalario = (mes: number, valor: number) =>
    setSalarios((s) => s.map((v, i) => (i >= mes ? valor : v)))
  const mudarLanc = (mes: number, campo: keyof LancamentoHolerite, valor: number | null) =>
    setLanc((l) => l.map((x, i) => (i === mes ? { ...x, [campo]: valor } : x)))
  const mudar = (set: typeof setHoras, mes: number, valor: number) => set((a) => a.map((v, i) => (i === mes ? valor : v)))

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    if (clt && errosFerias(ferias, ano).length > 0) {
      setErro('Confira os períodos de férias antes de salvar.')
      return
    }
    setSalvando(true)
    try {
      aoSalvar(
        await api.atualizarPerfil({
          // Igual ao salário atual = sem histórico (acompanha o salário de "Meus dados").
          salarioPorMes: salarios.map((s) => (s === c.salario ? null : s)),
          horasMediasSemanaisPorMes: horas,
          ...(clt && { diasSobreavisoPorMes: dias, pprPorMes: ppr, abonoPorMes: abono, lancamentosPorMes: lanc, feriasProgramadas: ferias, valoresPagosPorMes: pagos }),
        }),
      )
    } catch (err) {
      if (err instanceof NaoAutenticado) return aoExpirar()
      setErro('Não foi possível salvar. Confira os valores (horas até 100 por semana, lançamentos até 744 h no mês).')
    } finally {
      setSalvando(false)
    }
  }

  const temReajuste = salarios.some((s) => s !== c.salario)
  const diasFerias = diasDeFeriasPorMes(ferias, ano)

  return (
    <form className="secao-pagina" onSubmit={salvar}>
      <section className="cartao largo">
        <div className="cartao-titulo">
          <h2>Mês a mês · {ano}</h2>
          <p className="secundario">O que muda de um mês para o outro. A simulação de cada mês usa esta tabela.</p>
        </div>
        <div className="tabela-com-dica" ref={tabelaRef}>
          <div className="tabela-rolagem">
            <table className="mes-a-mes">
              <thead>
                <tr className="grupos">
                  <th scope="col" />
                  <th scope="colgroup" colSpan={clt ? 5 : 2}>Seu mês</th>
                  {clt && <th scope="colgroup" colSpan={banco ? 3 : 1} className="grupo-holerite">Lançado do holerite (opcional)</th>}
                </tr>
                <tr>
                  <th
                    scope="col"
                    className="alvo-dica"
                    tabIndex={0}
                    onMouseEnter={(e) => mostrarDica(e.currentTarget)}
                    onMouseLeave={esconderDica}
                    onFocus={(e) => mostrarDica(e.currentTarget)}
                    onBlur={esconderDica}
                  >
                    <span className="texto-dica">Referência</span>
                  </th>
                <th scope="col">{clt ? 'Salário' : 'Valor da nota'}</th>
                <th scope="col">Horas/semana</th>
                {clt && <th scope="col">Dias de sobreaviso</th>}
                {clt && <th scope="col">PPR</th>}
                {clt && <th scope="col">Abono indeniz.</th>}
                {clt && <th scope="col" className="grupo-holerite">Sobreaviso</th>}
                {banco && <th scope="col" className="grupo-holerite">Banco {adicional}%</th>}
                {banco && <th scope="col" className="grupo-holerite">Banco 100%</th>}
              </tr>
            </thead>
            <tbody>
              {MESES.map((nome, i) => {
                const fecha = fechamentos.get(i + 1)
                const pg = pagamentos.get(i + 1)
                const l = lanc[i]
                const lancado = l.horasSobreaviso !== null || l.horasBancoNormal !== null || l.horasBanco100 !== null
                return (
                  <tr key={nome} className={lancado ? 'lancado' : undefined}>
                    <th
                      scope="row"
                      className="alvo-dica"
                      tabIndex={0}
                      onMouseEnter={(e) => mostrarDica(e.currentTarget)}
                      onMouseLeave={esconderDica}
                      onFocus={(e) => mostrarDica(e.currentTarget)}
                      onBlur={esconderDica}
                    >
                      <span className="mes-nome texto-dica">{nome}</span>
                      {fecha && <span className="etiqueta">fecha banco {ddmm(fecha)}</span>}
                      {diasFerias[i] > 0 && <span className="etiqueta origem-ferias">férias {diasFerias[i]} d</span>}
                      {lancado && <span className="etiqueta holerite">holerite</span>}
                      {pg && (
                        <span className="pago-em">
                          {pg.adiantamento ? `pago em ${ddmm(pg.adiantamento)} e ${ddmm(pg.saldo)}` : `pago em ${ddmm(pg.saldo)}`}
                          {pg.saldo.slice(0, 4) !== String(ano) && `/${pg.saldo.slice(0, 4)}`}
                        </span>
                      )}
                    </th>
                    <td>
                      <CampoMoeda aria-label={`Salário em ${nome}`} min={0} value={salarios[i]}
                        onChange={(v) => mudarSalario(i, v)} className={salarios[i] !== c.salario ? 'diferente' : undefined} />
                    </td>
                    <td>
                      <CampoHora aria-label={`Horas semanais em ${nome}`} min={0} max={100} value={horas[i]}
                        onChange={(v) => mudar(setHoras, i, v)} />
                    </td>
                    {clt && (
                      <td>
                        <CampoNumero aria-label={`Dias de sobreaviso em ${nome}`} min={0} max={31} step={1} value={dias[i]}
                          onChange={(v) => mudar(setDias, i, Math.max(0, Math.round(v)))}
                          className={l.horasSobreaviso !== null ? 'substituido' : undefined} />
                      </td>
                    )}
                    {clt && (
                      <td>
                        <CampoMoeda aria-label={`PPR em ${nome}`} min={0} value={ppr[i]}
                          onChange={(v) => mudar(setPpr, i, Math.max(0, v))} className={ppr[i] > 0 ? 'diferente' : undefined} />
                      </td>
                    )}
                    {clt && (
                      <td>
                        <CampoMoeda aria-label={`Abono indenizatório em ${nome}`} min={0} value={abono[i]}
                          onChange={(v) => mudar(setAbono, i, Math.max(0, v))} className={abono[i] > 0 ? 'diferente' : undefined} />
                      </td>
                    )}
                    {clt && (
                      <td className="grupo-holerite">
                        <CampoHoras aria-label={`Horas de sobreaviso no holerite de ${nome}`} value={l.horasSobreaviso}
                          onChange={(h) => mudarLanc(i, 'horasSobreaviso', h)} />
                      </td>
                    )}
                    {banco && (
                      <td className="grupo-holerite">
                        <CampoHoras aria-label={`Banco de horas ${adicional}% no holerite de ${nome}`} value={l.horasBancoNormal}
                          onChange={(h) => mudarLanc(i, 'horasBancoNormal', h)} />
                      </td>
                    )}
                    {banco && (
                      <td className="grupo-holerite">
                        <CampoHoras aria-label={`Banco de horas 100% no holerite de ${nome}`} value={l.horasBanco100}
                          onChange={(h) => mudarLanc(i, 'horasBanco100', h)} />
                      </td>
                    )}
                  </tr>
                )
              })}
              </tbody>
            </table>
          </div>
          {dicaPos && (
            <div
              className="dica-html dica-referencia"
              role="tooltip"
              style={{ top: dicaPos.top, left: dicaPos.left }}
            >
              <strong>Cada linha é o mês de referência do holerite, não o mês em que o dinheiro cai na conta.</strong>
            </div>
          )}
        </div>

        <div className="notas-mes">
          <p className="nota">
            <strong>Salário:</strong> mudou num mês, os seguintes acompanham (reajuste). Salário atual em "Meus dados":{' '}
            {moeda(c.salario)}.{temReajuste && ' Os meses destacados usam outro salário: valor-hora, sobreaviso e banco daquele mês seguem esse valor.'}
          </p>
          {clt && (
            <p className="nota">
              <strong>PPR/PLR:</strong> o valor bruto, na linha do mês de referência do holerite em que foi pago. Se a empresa
              paga em duas parcelas (antecipação e final), preencha as duas. O IR do PPR usa uma tabela própria sobre o total
              do ano (isento até R$ 8.214,40), sem INSS e sem FGTS, e não se mistura com o salário.
            </p>
          )}
          {clt && (
            <p className="nota">
              <strong>Abono indenizatório:</strong> valores da convenção coletiva pagos à parte (ex.: diferenças pagas depois),
              na linha do mês de referência de cada parcela. Não tem INSS nem FGTS, mas soma na base do IR do mês.
            </p>
          )}
          {clt && (
            <p className="nota">
              <strong>Lançado do holerite:</strong> copie as horas como aparecem no holerite (ex.: 90:20). Preenchido, vale no
              lugar da estimativa daquele mês: o sobreaviso substitui dias × {c.clt?.horasPorDiaSobreaviso ?? 24} h
              {banco && `, e o banco substitui o saldo estimado do ciclo (${adicional}% com o adicional do contrato, 100% em domingos e feriados)`}.
              Em branco, continua estimado.
            </p>
          )}
        </div>
      </section>

      {clt && (
        <ConferenciaHolerite
          lancamentos={lanc}
          pagos={pagos}
          aoMudar={(i, campo, v) => setPagos((atual) => atual.map((x, k) => (k === i ? { ...x, [campo]: v } : x)))}
          conferencia={conferencia}
          banco={banco}
          adicional={adicional}
        />
      )}
      {clt && (
        <FeriasDoAno ano={ano} periodos={ferias} aoMudar={setFerias} recibos={recibos} aoVerSalario={(m) => aoVerSalario?.(m)} />
      )}

      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="acoes">
        <button type="button" className="secundario-btn" onClick={aoCancelar}>Cancelar</button>
        <button type="submit" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar mês a mês'}</button>
      </div>
    </form>
  )
}

/** "2026-04-07" → "07/04". */
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
