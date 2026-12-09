import type { ParametrosSimulacao, SimulacaoCLT } from '../api'
import { CampoMoeda } from '../CampoMoeda'
import { ddmm, hhmm, horas, MESES, moeda, percentual } from '../formato'
import { AvisoFerias } from './AvisoFerias'
import { ConferenciaMes } from './ConferenciaMes'
import { BarraComposicao } from './BarraComposicao'
import { Holerite, type LinhaHolerite } from './Holerite'
import { LinhaPagamentos, type PagamentoExtra } from './LinhaPagamentos'
import { NavegadorMes } from './NavegadorMes'
import { ReciboFerias } from './ReciboFerias'
import './salario.css'

type Mudar = <K extends keyof ParametrosSimulacao>(k: K, v: ParametrosSimulacao[K]) => void

interface Props {
  r: SimulacaoCLT
  p: ParametrosSimulacao
  mudar: Mudar
  banco: boolean
  aoAbrirMeses: () => void
}


/**
 * Nova visão do "Salário do mês": o líquido em destaque, para onde vai o bruto (barra),
 * o holerite com a origem de cada linha e a linha do tempo dos pagamentos.
 */
export function CartaoSalarioMes({ r, p, mudar, banco, aoAbrirMeses }: Props) {
  const m = r.mensal
  const mes = MESES[p.mesReferencia - 1]
  const adicional = Math.round(p.adicionalHoraExtra * 100)
  const ciclo = r.bancoDeHoras.fechamento?.ciclos.find((c) => c.mesFechamento === p.mesReferencia)
  const fe = m.ferias
  const conferencia = r.conferenciaHolerite.meses.find((x) => x.mes === p.mesReferencia)
  const comFerias = new Set(
    r.feriasProgramadas.flatMap((x) => x.diasPorMes.flatMap((d, i) => (d > 0 ? [i + 1] : []))),
  )
  const extras: PagamentoExtra[] = (fe?.recibos ?? []).map((x) => ({
    data: x.dataPagamento,
    descricao: 'Recibo de férias',
    valor: x.liquido,
    classe: 'lp-ferias',
  }))

  // ---- proventos
  const proventos: LinhaHolerite[] = [{
    descricao: fe ? 'Salário (dias trabalhados)' : 'Salário-base',
    detalhe: fe
      ? `${fe.diasTrabalhados} de 30 dias · ${fe.diasNoMes} de férias`
      : m.salarioDoHistorico ? `salário de ${mes}` : undefined,
    valor: m.proventos.salario,
    origem: m.salarioDoHistorico ? 'reajuste' : undefined,
  }]
  if (m.proventos.horasExtrasMedias > 0)
    proventos.push({ descricao: 'Horas extras', detalhe: 'média do mês', valor: m.proventos.horasExtrasMedias, origem: 'estimado' })
  if (m.proventos.sobreaviso > 0)
    proventos.push({
      descricao: 'Sobreaviso',
      detalhe: m.sobreavisoLancado
        ? `${hhmm(m.horasSobreaviso)} × 1/3`
        : `${m.diasSobreaviso} ${m.diasSobreaviso === 1 ? 'dia' : 'dias'} × ${p.horasPorDiaSobreaviso} h × 1/3`,
      valor: m.proventos.sobreaviso,
      origem: m.sobreavisoLancado ? 'holerite' : 'estimado',
    })
  if (m.proventos.acionamentoSobreaviso > 0)
    proventos.push({ descricao: 'Acionamentos', detalhe: `${p.horasAcionamentoMes} h`, valor: m.proventos.acionamentoSobreaviso, origem: 'estimado' })
  if (m.bancoLancado) {
    if (m.bancoLancado.horasNormal > 0)
      proventos.push({ descricao: `Banco de horas ${adicional}%`, detalhe: hhmm(m.bancoLancado.horasNormal), valor: m.bancoLancado.valorNormal, origem: 'holerite' })
    if (m.bancoLancado.horas100 > 0)
      proventos.push({ descricao: 'Banco de horas 100%', detalhe: hhmm(m.bancoLancado.horas100), valor: m.bancoLancado.valor100, origem: 'holerite' })
  } else if (m.proventos.bancoDeHoras > 0 && ciclo) {
    proventos.push({ descricao: 'Banco de horas', detalhe: `fechamento ${ddmm(ciclo.fim)} · ${horas(ciclo.saldoFinal)}`, valor: m.proventos.bancoDeHoras, origem: 'estimado' })
  }
  if (m.proventos.dsr > 0) {
    // Calculado sobre as variáveis do mês: só é "do holerite" se toda a base veio do holerite.
    const baseDoHolerite =
      m.proventos.horasExtrasMedias === 0 && m.proventos.acionamentoSobreaviso === 0 &&
      (m.proventos.bancoDeHoras === 0 || m.bancoLancado !== null) &&
      (m.dsr.sobre !== 'todas' || m.proventos.sobreaviso === 0 || m.sobreavisoLancado)
    proventos.push({
      descricao: m.dsr.sobre === 'todas' ? 'DSR sobre variáveis' : 'DSR sobre horas extras',
      detalhe: `${moeda(m.dsr.base)} ÷ ${m.dsr.diasUteis} dias úteis × ${m.dsr.diasDescanso} domingos e feriados`,
      valor: m.proventos.dsr,
      origem: baseDoHolerite ? undefined : 'estimado',
    })
  }
  if (m.proventos.ppr > 0)
    proventos.push({ descricao: 'PPR / PLR', detalhe: 'sem INSS e FGTS', valor: m.proventos.ppr, origem: 'mesames' })
  if (m.proventos.abonoIndenizatorio > 0)
    proventos.push({ descricao: 'Abono indenizatório', detalhe: 'sem INSS e FGTS', valor: m.proventos.abonoIndenizatorio, origem: 'mesames' })

  // ---- descontos
  const descontos: LinhaHolerite[] = [
    {
      descricao: 'INSS',
      detalhe: fe
        ? `competência com férias, menos ${moeda(fe.inssDoRecibo)} já descontados no recibo`
        : `sobre ${moeda(m.baseInss)}`,
      valor: m.inss,
      seZero: fe && fe.inssDoRecibo > 0 ? 'no recibo' : undefined,
    },
    {
      descricao: 'IRRF',
      detalhe: m.irrf.usouSimplificado
        ? 'desconto simplificado'
        : m.irrf.reducao > 0 ? `tabela ${moeda(m.irrf.impostoTabela)} − redução ${moeda(m.irrf.reducao)}` : undefined,
      valor: m.irrf.imposto,
    },
  ]
  if (m.ppr)
    descontos.push({
      descricao: 'IR sobre PPR',
      detalhe: m.ppr.pagoAntesNoAno > 0 ? `tabela exclusiva, ${moeda(m.ppr.pagoAntesNoAno + m.ppr.bruto)} no ano` : 'tabela exclusiva',
      valor: m.irPpr,
    })
  ;([
    ['Vale-alimentação', m.descontoValeAlimentacao],
    ['Convênio médico', m.descontoConvenioMedico],
    ['Convênio odontológico', m.descontoConvenioOdontologico],
    ['Contribuição sindical', m.contribuicaoSindical],
  ] as [string, number][])
    .filter(([, v]) => v > 0)
    .forEach(([descricao, valor]) => descontos.push({ descricao, valor }))

  const totalDescontos = m.bruto - m.liquido
  const outros = Math.max(0, totalDescontos - m.cargaTributaria)
  const carga = m.bruto > 0 ? m.cargaTributaria / m.bruto : 0
  const pg = r.pagamentosDoAno.find((x) => x.mes === p.mesReferencia)
  const estimados = [...proventos].filter((l) => l.origem === 'estimado').length

  return (
    <section className="cartao largo salario-mes">
      <header className="sm-cabecalho">
        <div>
          <h2>Salário do mês</h2>
          <p className="secundario">
            Competência {mes}/{p.ano}
            {pg && ` · cai na conta ${pg.adiantamento ? `em ${ddmm(pg.adiantamento)} e ${ddmm(pg.saldo)}` : `em ${ddmm(pg.saldo)}`}`}
          </p>
          {fe && fe.periodos.length > 0 && (
            <p className="sm-ferias-periodo">
              {fe.periodos.map((x) => (
                <span key={x.inicio} className="etiqueta origem-ferias">
                  férias {ddmm(x.inicio)} a {ddmm(x.fim)}
                </span>
              ))}
            </p>
          )}
        </div>
        <NavegadorMes mes={p.mesReferencia} ano={p.ano} aoMudar={(v) => mudar('mesReferencia', v)} comFerias={comFerias} />
      </header>

      <div className="sm-resumo">
        <div className="sm-heroi">
          <span className="sm-rotulo">Líquido em conta</span>
          <strong className="sm-valor">{moeda(m.liquido)}</strong>
          {m.valeAlimentacao > 0 && (
            <span className="secundario">{moeda(m.totalComBeneficios)} somando o vale-alimentação</span>
          )}
        </div>
        <dl className="sm-kpis">
          <div><dt>Bruto</dt><dd>{moeda(m.bruto)}</dd></div>
          <div><dt>Descontos</dt><dd>− {moeda(totalDescontos)}</dd></div>
          <div><dt>Carga tributária</dt><dd>{percentual(carga)}</dd></div>
          <div><dt>FGTS (empresa)</dt><dd>{moeda(m.fgts)}</dd></div>
          {fe?.recibos.map((x) => (
            <div key={x.inicio} className="kpi-ferias"><dt>Recibo de férias</dt><dd>{moeda(x.liquido)}</dd></div>
          ))}
        </dl>
      </div>

      {fe && <AvisoFerias m={m} mes={mes} />}

      <div className="sm-bloco">
        <h3>Para onde vai o bruto</h3>
        {m.bruto > 0 ? (
          <BarraComposicao
            total={m.bruto}
            partes={[
              { nome: 'Líquido', valor: Math.max(0, m.liquido), classe: 'parte-liquido' },
              { nome: `Impostos (INSS + IR${m.irPpr > 0 ? ' + IR PPR' : ''})`, valor: m.cargaTributaria, classe: 'parte-impostos' },
              { nome: 'Outros descontos', valor: outros, classe: 'parte-outros' },
            ]}
          />
        ) : (
          <p className="nota">Mês inteiro de férias: não há salário nesta competência, tudo veio no recibo de férias.</p>
        )}
      </div>

      <div className="sm-corpo">
        <div className="sm-bloco">
          <div className="sm-titulo-linha">
            <h3>Holerite de {mes}</h3>
            {estimados > 0 && (
              <button type="button" className="link" onClick={aoAbrirMeses}>
                {estimados === 1 ? '1 linha estimada' : `${estimados} linhas estimadas`} · lançar do holerite →
              </button>
            )}
          </div>
          <Holerite proventos={proventos} descontos={descontos} bruto={m.bruto} totalDescontos={totalDescontos} liquido={m.liquido} />
          {banco && !ciclo && !m.bancoLancado && (
            <p className="nota">O banco de horas não fecha em {mes}: nada dele entra neste holerite.</p>
          )}
          {conferencia && <ConferenciaMes c={conferencia} nomeMes={mes} aoAbrirMeses={aoAbrirMeses} />}
          {fe?.recibos.map((x) => <ReciboFerias key={x.inicio} r={x} />)}
        </div>

        <aside className="sm-lateral">
          <div className="sm-bloco">
            <h3>Quando cai na conta</h3>
            <LinhaPagamentos m={m} extras={extras} />
            <label className="sm-forma">
              Forma de recebimento
              <select value={p.formaPagamento} onChange={(e) => mudar('formaPagamento', e.target.value as ParametrosSimulacao['formaPagamento'])}>
                <option value="integral">Tudo no 5º dia útil</option>
                <option value="adiantamento">40% no dia 20 + saldo no 5º dia útil</option>
              </select>
            </label>
            <p className="nota">5º dia útil conta sábados; domingos e feriados nacionais não. Feriados locais podem mudar o dia.</p>
          </div>

          <details className="ajustes">
            <summary>Simular outros valores de vale e descontos</summary>
            {([
              ['valeAlimentacao', 'Vale-alimentação (crédito)'],
              ['descontoValeAlimentacao', 'Desconto do vale em folha'],
              ['descontoConvenioMedico', 'Convênio médico'],
              ['descontoConvenioOdontologico', 'Convênio odontológico'],
              ['contribuicaoSindical', 'Contribuição sindical'],
            ] as const).map(([k, rotulo]) => (
              <label key={k}>
                {rotulo}
                <CampoMoeda min={0} value={p[k]} onChange={(v) => mudar(k, v)} />
              </label>
            ))}
            <p className="nota">Só nesta simulação. Para mudar de vez, use "Meus dados".</p>
          </details>
        </aside>
      </div>
    </section>
  )
}
