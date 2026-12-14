import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  api,
  NaoAutenticado,
  type Colaborador,
  type ParametrosSimulacao,
  type Resultado,
  type SimulacaoCLT,
  type SimulacaoPJ,
} from './api'
import { hhmm, horas, horasMinutos, MESES, moeda, percentual, ddmm } from './formato'
import { GraficoHoras } from './GraficoHoras'
import { GraficoVariaveis } from './GraficoVariaveis'
import { CampoHora } from './CampoHora'
import { CampoMoeda } from './CampoMoeda'
import { CampoNumero } from './CampoNumero'
import { CartaoSalarioMes } from './salario/CartaoSalarioMes'
import { Parcelas13 } from './salario/Parcelas13'

interface Props {
  colaborador: Colaborador
  aoSair: () => void
  aoEditarPerfil: () => void
  aoAbrirMeses: () => void
  aoPerfilSalvo: (atualizado: Colaborador) => void
  /** Conta recém-criada: mostra o próximo passo. */
  boasVindas?: boolean
  /** Mês de competência que abre selecionado (padrão: o mês atual). */
  mesInicial?: number
}

export function Painel({ colaborador, aoSair, aoEditarPerfil, aoAbrirMeses, aoPerfilSalvo, boasVindas, mesInicial }: Props) {
  const [params, setParams] = useState<ParametrosSimulacao | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvandoHoras, setSalvandoHoras] = useState(false)
  const primeira = useRef(true)

  useEffect(() => {
    api.simulacaoInicial().then(({ parametros, resultado }) => {
      if (mesInicial && mesInicial !== parametros.mesReferencia) {
        primeira.current = false // recalcula já no mês pedido
        setParams({ ...parametros, mesReferencia: mesInicial })
      } else setParams(parametros)
      setResultado(resultado)
    }, tratarErro)
  }, [])

  // Recalcula na API a cada ajuste (com debounce).
  useEffect(() => {
    if (!params) return
    if (primeira.current) {
      primeira.current = false
      return
    }
    const t = setTimeout(() => {
      api.simular(params).then((r) => {
        setErro(null)
        setResultado(r.resultado)
      }, tratarErro)
    }, 250)
    return () => clearTimeout(t)
  }, [params])

  function tratarErro(e: unknown) {
    if (e instanceof NaoAutenticado) return aoSair()
    setErro('Não foi possível recalcular. Verifique os valores informados.')
  }

  const difere = (a: number[], b: number[]) => a.some((v, i) => v !== b[i])
  const horasAlteradas = params !== null && difere(params.horasMediasSemanaisPorMes, colaborador.horasMediasSemanaisPorMes)

  const salvarHoras = async () => {
    if (!params) return
    setSalvandoHoras(true)
    try {
      aoPerfilSalvo(
        await api.atualizarPerfil({ horasMediasSemanaisPorMes: params.horasMediasSemanaisPorMes }),
      )
    } catch (e) {
      tratarErro(e)
    } finally {
      setSalvandoHoras(false)
    }
  }

  const mudar = <K extends keyof ParametrosSimulacao>(k: K, v: ParametrosSimulacao[K]) =>
    setParams((p) => (p ? { ...p, [k]: v } : p))

  return (
    <>

      {boasVindas && (
        <div className="boas-vindas" role="status">
          <strong>Conta criada!</strong>
          <span>
            Por enquanto consideramos que você trabalha exatamente a sua jornada todo mês. Informe horas, sobreavisos e
            reajustes em <button className="link" onClick={aoAbrirMeses}>Mês a mês</button>, e complete vale-alimentação,
            descontos e forma de recebimento em <button className="link" onClick={aoEditarPerfil}>Meus dados</button>.
          </span>
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!params || !resultado ? (
        <p className="centro">Calculando…</p>
      ) : (
        <>
          {resultado.regime === 'PJ' && (
            <section className="cartao">
            <div className="cartao-titulo">
              <h2>Suas horas no ano</h2>
              <p className="secundario">
                Média de horas semanais trabalhadas em cada mês. Ajuste no gráfico para simular, ou edite tudo em{' '}
                <button className="link" onClick={aoAbrirMeses}>Mês a mês</button>.
              </p>
            </div>
            {horasAlteradas && (
              <div className="faixa-salvar">
                <span>Você alterou horas ou sobreavisos só nesta simulação.</span>
                <button onClick={salvarHoras} disabled={salvandoHoras}>
                  {salvandoHoras ? 'Salvando…' : 'Salvar no meu perfil'}
                </button>
              </div>
            )}
            <div className="kpis">
              <Kpi rotulo="Média semanal no ano" valor={horas(resultado.horas.mediaSemanalAnual)} />
              <Kpi rotulo="Horas além do contrato no ano" valor={horas(resultado.horas.horasExcedentesAno)} />
              <Kpi rotulo="Média de horas extras por mês" valor={horas(resultado.horas.mediaHorasExcedentesMes)} />
            </div>
            <GraficoHoras
              valores={params.horasMediasSemanaisPorMes}
              contrato={colaborador.horasSemanaisContrato}
              aoMudar={(mes, v) => {
                const novo = [...params.horasMediasSemanaisPorMes]
                novo[mes] = v
                mudar('horasMediasSemanaisPorMes', novo)
              }}
            />
          </section>
          )}

          {resultado.regime === 'CLT' ? (
            <PainelCLT r={resultado} p={params} mudar={mudar} aoAbrirMeses={aoAbrirMeses} />
          ) : (
            <PainelPJ r={resultado} p={params} mudar={mudar} />
          )}

          <p className="aviso">
            Simulação estimada com as tabelas de INSS e IRRF de 2026. Valores reais dependem da folha, da convenção
            coletiva e do acordo de banco de horas. Em caso de dúvida, procure o RH.
          </p>
        </>
      )}
    </>
  )
}

type Mudar = <K extends keyof ParametrosSimulacao>(k: K, v: ParametrosSimulacao[K]) => void

function CartaoVariaveis({ r, p, mudar, aoAbrirMeses }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar; aoAbrirMeses: () => void }) {
  return (
    <section className="cartao">
      <div className="cartao-titulo">
        <h2>Sobreaviso e horas extras no ano</h2>
        <p className="secundario">
          Horas de cada mês de referência, do holerite ou estimadas. Clique num mês para ver o salário dele. Para
          lançar ou corrigir, use <button className="link" onClick={aoAbrirMeses}>Mês a mês</button>.
        </p>
      </div>
      <div className="kpis">
        <KpiHorasValor rotulo="Sobreaviso no ano" horasTotais={r.sobreavisoAno.horas} valor={r.sobreavisoAno.valor} />
        <KpiHorasValor rotulo="Horas extras pagas no ano" horasTotais={r.bancoDeHoras.horasPagasNoAno} valor={r.bancoDeHoras.valor} />
        <Kpi rotulo="Média que entra no 13º e nas férias" valor={`${moeda(r.decimoTerceiro.media.valor)}/mês`} />
      </div>
      <GraficoVariaveis dados={r.variaveisPorMes} mesSelecionado={p.mesReferencia} aoSelecionarMes={(mes) => mudar('mesReferencia', mes)} />
    </section>
  )
}

/** Simulação CLT: salário do mês primeiro; 13º e férias lado a lado; simular aumento por último. */
function PainelCLT({ r, p, mudar, aoAbrirMeses }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar; aoAbrirMeses: () => void }) {
  const banco = r.bancoDeHoras.tratamento === 'banco'
  return (
    <>
      <CartaoSalarioMes r={r} p={p} mudar={mudar} banco={banco} aoAbrirMeses={aoAbrirMeses} />
      <CartaoVariaveis r={r} p={p} mudar={mudar} aoAbrirMeses={aoAbrirMeses} />
      <CartaoImpactoExtras r={r} p={p} />
      <CartaoBanco r={r} p={p} mudar={mudar} />

      <div className="linha-dupla" role="group" aria-label="13º salário e férias">

      <Cartao titulo="13º salário" destaque={moeda(r.decimoTerceiro.liquido)} legenda="líquido no ano">
        <label>
          DSR nas médias de variáveis
          <select value={p.dsrSobreVariaveis} onChange={(e) => mudar('dsrSobreVariaveis', e.target.value as ParametrosSimulacao['dsrSobreVariaveis'])}>
            <option value="horas_extras">Só nas horas extras / banco pago</option>
            <option value="todas">Horas extras e sobreaviso</option>
            <option value="nenhum">Sem DSR</option>
          </select>
        </label>
        <Parcelas13 d={r.decimoTerceiro} />
        <Linhas itens={[
          ['Avos no ano', `${r.decimoTerceiro.avos}/12`],
          ['13º bruto (salário de dez + médias)', moeda(r.decimoTerceiro.bruto)],
        ]} />
        <DetalheMedia m={r.decimoTerceiro.media} adicional={p.adicionalHoraExtra} />
        <p className="nota">
          Como no holerite: média de horas = horas médias do período × valor-hora atual; média de valor = DSR das horas,
          apurado em reais em cada mês. A 1ª parcela usa o salário de outubro e a média de jan a out; o 13º final, o salário
          de dezembro e a média de jan a nov. INSS e IR saem todos na 2ª parcela.
        </p>
      </Cartao>

      <Cartao
        titulo="Férias"
        destaque={moeda(r.ferias.liquido)}
        legenda={
          r.ferias.diasProgramados > 0
            ? `líquido a receber dos ${r.ferias.diasRestantes} dias restantes`
            : `líquido · ${r.ferias.diasGozados} dias de descanso`
        }
      >
        {r.ferias.diasProgramados > 0 && (
          <div className="saldo-ferias" aria-label={`${r.ferias.diasProgramados} dias programados e ${r.ferias.diasRestantes} restantes de ${r.ferias.diasDireito}`}>
            <div className="saldo-ferias-barra">
              <span className="saldo-programado" style={{ flexGrow: Math.min(r.ferias.diasProgramados, r.ferias.diasDireito) }}>
                {r.ferias.diasProgramados} programados
              </span>
              {r.ferias.diasRestantes > 0 && (
                <span className="saldo-restante" style={{ flexGrow: r.ferias.diasRestantes }}>{r.ferias.diasRestantes} restantes</span>
              )}
            </div>
            <span className="secundario">de {r.ferias.diasDireito} dias de direito</span>
          </div>
        )}
        {r.feriasProgramadas.length > 0 ? (
          <ul className="ferias-programadas">
            {r.feriasProgramadas.map((x) => (
              <li key={x.inicio}>
                <button type="button" className="link" onClick={() => mudar('mesReferencia', x.mes)}
                  aria-current={p.mesReferencia === x.mes ? 'true' : undefined}>
                  {ddmm(x.inicio)} a {ddmm(x.fim)}
                </button>
                <span className="secundario">
                  {x.diasGozados} dias{x.diasVendidos > 0 ? ` + ${x.diasVendidos} vendidos` : ''} · recibo em {ddmm(x.dataPagamento)}
                </span>
                <strong>{moeda(x.liquido)}</strong>
              </li>
            ))}
            <li className="nota">
              Clique no período para ver o salário do mês no card acima. O cálculo abaixo é só dos dias que ainda faltam
              {r.ferias.vendaMaxima > 0 ? `; dá para vender até ${r.ferias.vendaMaxima} deles` : ''}.
            </li>
          </ul>
        ) : (
          <p className="nota">
            Nenhuma férias cadastrada.{' '}
            <button type="button" className="link" onClick={aoAbrirMeses}>Cadastrar no Mês a mês →</button>
          </p>
        )}
        <div className="controles">
          <label>
            Dias vendidos (abono pecuniário): <strong>{r.ferias.diasVendidos}</strong>
            <input type="range" min={0} max={r.ferias.vendaMaxima} value={Math.min(p.diasVendidos, r.ferias.vendaMaxima)}
              disabled={r.ferias.vendaMaxima === 0}
              onChange={(e) => mudar('diasVendidos', Number(e.target.value))} />
          </label>
          <label>
            Dias de férias a que tem direito
            <CampoNumero min={0} max={30} value={p.diasFeriasDireito}
              onChange={(v) => mudar('diasFeriasDireito', v)} />
          </label>
        </div>
        {r.ferias.diasRestantes === 0 ? (
          <p className="nota">Todos os {r.ferias.diasDireito} dias já estão programados: não há saldo de férias a receber.</p>
        ) : (
          <Linhas itens={[
            ['Base (salário atual + média de variáveis)', `${moeda(r.remuneracaoBase)} (+${moeda(r.ferias.media.valor)})`],
            [`Férias (${r.ferias.diasGozados} dias)`, moeda(r.ferias.valorFerias)],
            ['1/3 constitucional', moeda(r.ferias.tercoFerias)],
            ...(r.ferias.diasVendidos > 0
              ? ([
                  [`Abono (${r.ferias.diasVendidos} dias vendidos)`, moeda(r.ferias.abono)],
                  ['1/3 sobre o abono', moeda(r.ferias.tercoAbono)],
                ] as [string, string][])
              : []),
            ['INSS', `− ${moeda(r.ferias.inss)}`],
            ['IRRF', `− ${moeda(r.ferias.irrf.imposto)}`],
          ]} />
        )}
        {r.ferias.diasVendidos > 0 && (
          <p className="nota">
            Vendendo {r.ferias.diasVendidos} dias você recebe <strong>{moeda(r.ferias.ganhoAoVender)}</strong> a mais
            agora (o abono é isento de INSS e IR), e trabalha esses dias recebendo o salário normal.
          </p>
        )}
      </Cartao>
      </div>

      <CartaoAumento r={r} p={p} mudar={mudar} />
    </>
  )
}

function CartaoBanco({ r, p, mudar }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar }) {
  const f = r.bancoDeHoras.fechamento
  return (
    <section className="cartao largo">
      <div className="cartao-titulo">
        <h2>Banco de horas</h2>
        <p className="destaque">{moeda(r.bancoDeHoras.valor)}</p>
        <p className="secundario">
          {f ? `pago nos fechamentos de ${p.ano} (${horas(r.bancoDeHoras.horasPagasNoAno)})` : 'total de horas extras pagas no ano'}
        </p>
      </div>
      <div className="colunas">
      <div className="controles">
        <label>
          Como suas horas extras são tratadas
          <select value={p.tratamentoHorasExtras} onChange={(e) => mudar('tratamentoHorasExtras', e.target.value as 'banco' | 'pago')}>
            <option value="banco">Banco de horas (compensação)</option>
            <option value="pago">Pagas em folha todo mês</option>
          </select>
        </label>
        <label>
          Adicional de hora extra (%)
          <CampoNumero min={50} max={200} step={5} value={Math.round(p.adicionalHoraExtra * 100)}
            onChange={(v) => mudar('adicionalHoraExtra', v / 100)} />
        </label>
        {f && (
          <>
            <div className="linha-2">
              <label>
                Fecha a cada
                <select value={p.periodoFechamentoBanco} onChange={(e) => mudar('periodoFechamentoBanco', Number(e.target.value) === 6 ? 6 : 3)}>
                  <option value={3}>3 meses</option>
                  <option value={6}>6 meses</option>
                </select>
              </label>
              <label>
                No dia
                <CampoNumero min={1} max={31} value={p.diaFechamentoBanco}
                  onChange={(v) => mudar('diaFechamentoBanco', Math.min(31, Math.max(1, Math.round(v))))} />
              </label>
            </div>
            <label>
              Um dos meses de fechamento
              <select value={p.mesReferenciaFechamentoBanco} onChange={(e) => mudar('mesReferenciaFechamentoBanco', Number(e.target.value))}>
                {MESES.map((nome, i) => <option key={nome} value={i + 1}>{nome}</option>)}
              </select>
            </label>
            <label>
              Horas já compensadas no ciclo atual (folgas)
              <CampoHora min={0} max={2000} value={p.horasCompensadas}
                onChange={(v) => mudar('horasCompensadas', v)} />
            </label>
          </>
        )}
        <Linhas itens={[
          ['Valor da hora', `${moeda(r.valorHora)} (divisor ${r.divisor})`],
          ['Valor da hora extra', moeda(r.valorHoraExtra)],
        ]} />
        {f ? (
          <p className="nota">O saldo de cada fechamento é pago como hora extra na folha daquele mês, que cai no 5º dia útil do mês seguinte.</p>
        ) : (
          <p className="nota">Horas extras habituais entram na média do 13º e das férias (+{moeda(r.mediaHorasExtrasMensal)}/mês de HE).</p>
        )}
      </div>

      <div className="controles">
      {f && (
        <>
          <h3>Fechamentos de {p.ano}</h3>
          <ul className="ciclos">
            {f.ciclos.map((c) => (
              <li key={c.fim} className={c.mesFechamento === p.mesReferencia ? 'ciclo-atual' : ''}>
                <span className="periodo">{dataCurta(c.inicio)} → {dataCurta(c.fim)}</span>
                <span className="saldo">
                  {c.lancado ? (
                    <>
                      {hhmm(c.lancado.horasNormal + c.lancado.horas100)} <span className="etiqueta holerite">holerite</span>
                      <small>estimado {horas(c.saldoFinal)}</small>
                    </>
                  ) : (
                    <>
                      {horas(c.saldoFinal)}
                      {c.horasCompensadas > 0 && <small>−{horas(c.horasCompensadas)} de folga</small>}
                    </>
                  )}
                </span>
                <strong>{c.valor > 0 ? moeda(c.valor) : '—'}</strong>
                <span className="data">pago em {dataCurta(c.dataPagamento)}</span>
              </li>
            ))}
          </ul>
          <p className="secundario pequeno">
            Em aberto: {horas(f.emAberto.horas)} de {dataCurta(f.emAberto.inicio)} a {dataCurta(f.emAberto.fim)}, que entram no
            fechamento de {dataCurta(f.emAberto.proximoFechamento, true)}.
          </p>
          {f.ciclos.some((c) => c.semDadosAnoAnterior && !c.lancado) && (
            <p className="nota">O 1º ciclo começa em {p.ano - 1} e não há horas registradas desse ano: consideramos a sua jornada nesses dias.</p>
          )}
          {f.ciclos.some((c) => c.saldoFinal < 0) && (
            <p className="nota">Ciclo com saldo negativo não gera pagamento. O que acontece com as horas devidas depende da política da empresa.</p>
          )}
        </>
      )}

      {!f && <p className="secundario">Com horas extras pagas em folha, não há fechamentos de banco.</p>}
      </div>
      </div>
    </section>
  )
}

/** dd/mm, ou dd/mm/aaaa com `comAno`. */
const dataCurta = (iso: string, comAno = false) => {
  const [a, m, d] = iso.split('-')
  return comAno ? `${d}/${m}/${a}` : `${d}/${m}`
}

/** De onde vem a média de variáveis: horas médias por mês × valor-hora. */
function DetalheMedia({ m, adicional }: { m: SimulacaoCLT['decimoTerceiro']['media']; adicional: number }) {
  if (m.valor === 0) return null
  const itens: [string, string][] = []
  if (m.horasSobreaviso > 0) itens.push([`Sobreaviso: ${hhmm(m.horasSobreaviso)}/mês × 1/3`, moeda((m.horasSobreaviso * m.valorHora) / 3)])
  if (m.horasExtras > 0) itens.push([`HE/banco ${Math.round(adicional * 100)}%: ${hhmm(m.horasExtras)}/mês`, moeda(m.horasExtras * m.valorHora * (1 + adicional))])
  if (m.horasExtras100 > 0) itens.push([`HE/banco 100%: ${hhmm(m.horasExtras100)}/mês`, moeda(m.horasExtras100 * m.valorHora * 2)])
  if (m.valorDsr > 0) itens.push(['Média de valor: DSR das horas (em reais, mês a mês)', moeda(m.valorDsr)])
  return (
    <details className="ajustes">
      <summary>Como as médias foram calculadas ({m.meses} meses, valor-hora {moeda(m.valorHora)}{m.dsr !== 'nenhum' ? ', com DSR' : ''})</summary>
      <Linhas itens={itens} />
    </details>
  )
}

type Mensal = SimulacaoCLT['mensal']

/** Tabela lado a lado de dois meses de salário: o que muda em cada linha. */
function Comparacao({ a, b, rotuloA, rotuloB }: { a: Mensal; b: Mensal; rotuloA: string; rotuloB: string }) {
  const linhas: [string, number, number][] = [
    ['Bruto', a.bruto, b.bruto],
    ['INSS', a.inss, b.inss],
    ['IRRF', a.irrf.imposto, b.irrf.imposto],
    ['Carga tributária', a.cargaTributaria, b.cargaTributaria],
    ['Líquido', a.liquido, b.liquido],
    ['FGTS', a.fgts, b.fgts],
  ]
  return (
    <table className="comparacao">
      <thead>
        <tr><th scope="col"></th><th scope="col">{rotuloA}</th><th scope="col">{rotuloB}</th><th scope="col">Diferença</th></tr>
      </thead>
      <tbody>
        {linhas.map(([k, va, vb]) => (
          <tr key={k} className={k === 'Líquido' ? 'total' : undefined}>
            <th scope="row">{k}</th>
            <td>{moeda(va)}</td>
            <td>{moeda(vb)}</td>
            <td>{vb - va >= 0 ? '+ ' : '− '}{moeda(Math.abs(vb - va))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Quanto sobraria só com o salário e quanto dos extras do mês fica em impostos. */
function CartaoImpactoExtras({ r, p }: { r: SimulacaoCLT; p: ParametrosSimulacao }) {
  const i = r.impactoExtras
  const mes = `${MESES[p.mesReferencia - 1]}/${p.ano}`
  if (!i) {
    return (
      <Cartao titulo="Comparação de valores com horas extras" destaque={moeda(r.mensal.liquido)} legenda={`líquido em ${mes}: só salário`}>
        <p className="nota">
          Neste mês não há horas extras, fechamento de banco nem sobreaviso. Informe dias de sobreaviso ou escolha um mês
          de fechamento para ver quanto os extras somam e quanto vai para impostos.
        </p>
      </Cartao>
    )
  }
  const imposto = 1 - i.aproveitamento
  return (
    <section className="cartao largo">
      <div className="cartao-titulo">
        <h2>Comparação de valores com horas extras</h2>
        <p className="destaque">+ {moeda(i.liquidoExtras)}</p>
        <p className="secundario">
          é o que os extras de {mes} somam ao líquido: de {moeda(i.brutoExtras)} brutos, {moeda(i.aumentoCargaTributaria)} vão
          para INSS e IR
        </p>
      </div>
      <div className="colunas">
        <Comparacao a={i.semExtras} b={i.comExtras} rotuloA="Sem extras" rotuloB="Com extras" />
        <div className="controles">
          <Linhas itens={[
            ['Sem extras você receberia', moeda(i.semExtras.liquido)],
            ['Extras brutos (HE, banco, sobreaviso)', moeda(i.brutoExtras)],
            ['Aumento da carga tributária', `+ ${moeda(i.aumentoCargaTributaria)}`],
            ['Extras líquidos', `+ ${moeda(i.liquidoExtras)}`],
            ['A mais de FGTS (empresa)', `+ ${moeda(i.aumentoFgts)}`],
          ]} />
          <p className="nota">
            De cada R$ 1,00 de extra, <strong>{moeda(i.aproveitamento)}</strong> chegam na sua conta e{' '}
            <strong>{moeda(imposto)}</strong> ficam em impostos ({percentual(imposto)}). O extra é tributado pela faixa
            mais alta do seu salário
            {i.semExtras.bruto < 7350 && i.comExtras.bruto > 5000 ? ' e, entre R$ 5.000 e R$ 7.350, ainda reduz o desconto do IR da Lei 15.270' : ''}
            : por isso pesa mais que a média do mês ({percentual(i.comExtras.bruto > 0 ? i.comExtras.cargaTributaria / i.comExtras.bruto : 0)}).
          </p>
        </div>
      </div>
    </section>
  )
}

/** Simulação de aumento salarial: atual × projetado. */
function CartaoAumento({ r, p, mudar }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar }) {
  const proj = r.projecaoAumento
  const a = p.aumentoSalarial
  return (
    <section className="cartao largo">
      <div className="cartao-titulo">
        <h2>Simular aumento</h2>
        <p className="destaque">{proj ? `+ ${moeda(proj.crescimentoLiquido)}` : moeda(r.mensal.liquido)}</p>
        <p className="secundario">
          {proj
            ? `a mais no líquido com ${moeda(proj.aumentoBruto)} de aumento (${percentual(proj.percentual)})`
            : 'informe um aumento em R$ ou em % para comparar'}
        </p>
      </div>
      <div className="colunas">
        <div className="controles">
          <div className="linha-2">
            <label>
              Tipo de aumento
              <select value={a.tipo} onChange={(e) => mudar('aumentoSalarial', { ...a, tipo: e.target.value as 'valor' | 'percentual' })}>
                <option value="valor">Valor (R$)</option>
                <option value="percentual">Percentual (%)</option>
              </select>
            </label>
            <label>
              {a.tipo === 'valor' ? 'Aumento' : 'Aumento (%)'}
              {a.tipo === 'valor' ? (
                <CampoMoeda min={0} value={a.valor}
                  onChange={(v) => mudar('aumentoSalarial', { ...a, valor: Math.max(0, v) })} />
              ) : (
                <CampoNumero min={0} step={0.5} value={a.valor}
                  onChange={(v) => mudar('aumentoSalarial', { ...a, valor: Math.max(0, v) })} />
              )}
            </label>
          </div>
          {proj && (
            <>
              <Linhas itens={[
                ['Salário atual → novo', `${moeda(proj.atual.proventos.salario)} → ${moeda(proj.projetado.proventos.salario)}`],
                ['Crescimento do líquido', `+ ${moeda(proj.crescimentoLiquido)}`],
                ['Aumento da carga tributária', `+ ${moeda(proj.aumentoCargaTributaria)}`],
              ]} />
              <p className="nota">
                De cada R$ 1,00 de aumento, <strong>{moeda(proj.aproveitamento)}</strong> chegam na sua conta. A comparação
                usa o mês de {MESES[p.mesReferencia - 1]} com os mesmos extras e descontos.
                {proj.projetado.bruto - proj.atual.bruto > proj.aumentoBruto + 0.005 &&
                  ` O bruto sobe ${moeda(proj.projetado.bruto - proj.atual.bruto - proj.aumentoBruto)} além do aumento porque horas extras, banco e sobreaviso são calculados sobre o valor-hora, que também sobe.`}
              </p>
            </>
          )}
        </div>
        {proj && <Comparacao a={proj.atual} b={proj.projetado} rotuloA="Atual" rotuloB="Projetado" />}
      </div>
    </section>
  )
}


function PainelPJ({ r, p, mudar }: { r: SimulacaoPJ; p: ParametrosSimulacao; mudar: Mudar }) {
  return (
    <div className="grade-cartoes">
      <Cartao titulo="Horas excedentes" destaque={moeda(r.horasExcedentes.valor)}
        legenda={r.horasExcedentes.pagas ? 'faturadas no ano' : 'contrato não paga horas excedentes'}>
        <label className="check">
          <input type="checkbox" checked={p.pagaHoraExcedente} onChange={(e) => mudar('pagaHoraExcedente', e.target.checked)} />
          Meu contrato paga horas além do combinado
        </label>
        <Linhas itens={[
          ['Horas além do contrato', horas(r.horasExcedentes.horas)],
          ['Valor da hora', moeda(r.valorHora)],
        ]} />
        <p className="nota">No PJ não há banco de horas nem adicional de hora extra previstos em lei: vale o que está no contrato.</p>
      </Cartao>

      <Cartao titulo="Guarde por mês" destaque={moeda(r.provisaoMensal.total)} legenda="para ter o equivalente a 13º e férias">
        <Linhas itens={[
          ['Equivalente ao 13º', moeda(r.provisaoMensal.decimoTerceiro)],
          ['Equivalente a férias + 1/3', moeda(r.provisaoMensal.ferias)],
        ]} />
        <p className="nota">PJ não recebe 13º nem férias por lei. Reservar esse valor todo mês cria a mesma proteção.</p>
      </Cartao>

      <Cartao titulo="Recesso remunerado" destaque={moeda(r.recessoRemunerado.valor)} legenda={`${r.recessoRemunerado.dias} dias previstos em contrato`}>
        <label>
          Dias de recesso remunerado no contrato
          <CampoNumero min={0} max={30} value={p.diasRecessoRemunerado}
            onChange={(v) => mudar('diasRecessoRemunerado', v)} />
        </label>
      </Cartao>

      <Cartao titulo="Ano em números" destaque={moeda(r.liquidoAnual)} legenda="líquido de impostos no ano">
        <label>
          Alíquota estimada de impostos (%)
          <CampoNumero min={0} max={50} step={0.5} value={Math.round(p.aliquotaImpostos * 1000) / 10}
            onChange={(v) => mudar('aliquotaImpostos', v / 100)} />
        </label>
        <Linhas itens={[
          ['Faturamento', moeda(r.faturamentoAnual)],
          ['Impostos', `− ${moeda(r.impostosAnuais)}`],
        ]} />
      </Cartao>
    </div>
  )
}

function Kpi({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="kpi">
      <span className="secundario">{rotulo}</span>
      <strong>{valor}</strong>
    </div>
  )
}

function KpiHorasValor({ rotulo, horasTotais, valor }: { rotulo: string; horasTotais: number; valor: number }) {
  const { horas: h, minutos: m } = horasMinutos(horasTotais)
  return (
    <div className="kpi">
      <span className="secundario">{rotulo}</span>
      <div className="kpi-horas-valor">
        <strong className="kpi-tempo">{m > 0 ? `${h}h ${m}m` : `${h}h`}</strong>
        <strong className="kpi-moeda">{moeda(valor)}</strong>
      </div>
    </div>
  )
}

function Cartao({ titulo, destaque, legenda, children }: { titulo: string; destaque: string; legenda: string; children: ReactNode }) {
  return (
    <section className="cartao">
      <h2>{titulo}</h2>
      <p className="destaque">{destaque}</p>
      <p className="secundario">{legenda}</p>
      {children}
    </section>
  )
}

function Linhas({ itens }: { itens: [string, string][] }) {
  return (
    <dl className="linhas">
      {itens.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
