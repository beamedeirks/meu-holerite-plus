import { useEffect, useState, type FormEvent } from 'react'
import { api, NaoAutenticado, type Colaborador, type LancamentoHolerite } from './api'
import { CampoHoras } from './CampoHoras'
import { CampoNumero } from './CampoNumero'
import { MESES, moeda } from './formato'

interface Props {
  colaborador: Colaborador
  aoSalvar: (atualizado: Colaborador) => void
  aoCancelar: () => void
  aoExpirar: () => void
}

const VAZIO: LancamentoHolerite = { horasSobreaviso: null, horasBancoNormal: null, horasBanco100: null }

/**
 * Tudo o que muda de um mês para o outro, numa tabela só: salário (reajustes), horas
 * trabalhadas, escala de sobreaviso e o que veio no holerite (substitui a estimativa).
 */
export function MesAMes({ colaborador: c, aoSalvar, aoCancelar, aoExpirar }: Props) {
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
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // Datas de pagamento e fechamentos do banco, só para sinalizar na tabela (quem calcula é a API).
  useEffect(() => {
    if (!clt) return
    api.simulacaoInicial().then(({ resultado }) => {
      if (resultado.regime !== 'CLT') return
      setPagamentos(new Map(resultado.pagamentosDoAno.map((pg) => [pg.mes, pg])))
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
    setSalvando(true)
    try {
      aoSalvar(
        await api.atualizarPerfil({
          // Igual ao salário atual = sem histórico (acompanha o salário de "Meus dados").
          salarioPorMes: salarios.map((s) => (s === c.salario ? null : s)),
          horasMediasSemanaisPorMes: horas,
          ...(clt && { diasSobreavisoPorMes: dias, pprPorMes: ppr, abonoPorMes: abono, lancamentosPorMes: lanc }),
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

  return (
    <form className="pagina" onSubmit={salvar}>
      <header className="topo">
        <div>
          <h1>Mês a mês · {ano}</h1>
          <p className="secundario">O que muda de um mês para o outro. A simulação de cada mês usa esta tabela.</p>
        </div>
      </header>

      <div className="aviso-referencia" role="note">
        <strong>Cada linha é o mês de referência do holerite, não o mês em que o dinheiro cai na conta.</strong>
        <span>
          {clt
            ? `Procure no holerite o campo "referência" ou "competência" e preencha nessa linha. Exemplo: o holerite de referência março é pago em abril (5º dia útil), então seus valores vão na linha mar. Abaixo de cada mês aparece quando ele é pago.`
            : 'Preencha cada mês pelo período trabalhado a que a nota se refere.'}
        </span>
      </div>

      <section className="cartao largo">
        <div className="tabela-rolagem">
          <table className="mes-a-mes">
            <thead>
              <tr className="grupos">
                <th scope="col" />
                <th scope="colgroup" colSpan={clt ? 5 : 2}>Seu mês</th>
                {clt && <th scope="colgroup" colSpan={banco ? 3 : 1} className="grupo-holerite">Lançado do holerite (opcional)</th>}
              </tr>
              <tr>
                <th scope="col">Referência</th>
                <th scope="col">{clt ? 'Salário (R$)' : 'Valor da nota (R$)'}</th>
                <th scope="col">Horas/semana</th>
                {clt && <th scope="col">Dias de sobreaviso</th>}
                {clt && <th scope="col">PPR (R$)</th>}
                {clt && <th scope="col">Abono indeniz. (R$)</th>}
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
                    <th scope="row">
                      <span className="mes-nome">{nome}</span>
                      {fecha && <span className="etiqueta">fecha banco {ddmm(fecha)}</span>}
                      {lancado && <span className="etiqueta holerite">holerite</span>}
                      {pg && (
                        <span className="pago-em">
                          {pg.adiantamento ? `pago em ${ddmm(pg.adiantamento)} e ${ddmm(pg.saldo)}` : `pago em ${ddmm(pg.saldo)}`}
                          {pg.saldo.slice(0, 4) !== String(ano) && `/${pg.saldo.slice(0, 4)}`}
                        </span>
                      )}
                    </th>
                    <td>
                      <CampoNumero aria-label={`Salário em ${nome}`} min={0} step={0.01} value={salarios[i]}
                        onChange={(v) => mudarSalario(i, v)} className={salarios[i] !== c.salario ? 'diferente' : undefined} />
                    </td>
                    <td>
                      <CampoNumero aria-label={`Horas semanais em ${nome}`} min={0} max={100} step={0.5} value={horas[i]}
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
                        <CampoNumero aria-label={`PPR em ${nome}`} min={0} step={0.01} value={ppr[i]}
                          onChange={(v) => mudar(setPpr, i, Math.max(0, v))} className={ppr[i] > 0 ? 'diferente' : undefined} />
                      </td>
                    )}
                    {clt && (
                      <td>
                        <CampoNumero aria-label={`Abono indenizatório em ${nome}`} min={0} step={0.01} value={abono[i]}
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
