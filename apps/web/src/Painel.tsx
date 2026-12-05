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
import { hhmm, horas, MESES, moeda, percentual } from './formato'
import { GraficoHoras } from './GraficoHoras'
import { CampoNumero } from './CampoNumero'

interface Props {
  colaborador: Colaborador
  aoSair: () => void
  aoEditarPerfil: () => void
  aoAbrirMeses: () => void
  aoPerfilSalvo: (atualizado: Colaborador) => void
  /** Conta recém-criada: mostra o próximo passo. */
  boasVindas?: boolean
}

export function Painel({ colaborador, aoSair, aoEditarPerfil, aoAbrirMeses, aoPerfilSalvo, boasVindas }: Props) {
  const [params, setParams] = useState<ParametrosSimulacao | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvandoHoras, setSalvandoHoras] = useState(false)
  const primeira = useRef(true)

  useEffect(() => {
    api.simulacaoInicial().then(({ parametros, resultado }) => {
      setParams(parametros)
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
    <div className="pagina">
      <header className="topo">
        <div>
          <h1>Olá, {colaborador.nome.split(' ')[0]}</h1>
          <p className="secundario">
            {colaborador.cargo} · <span className="selo">{colaborador.regime}</span> · {colaborador.horasSemanaisContrato} h/semana ·{' '}
            {colaborador.regime === 'CLT' ? 'salário' : 'valor mensal'} {moeda(colaborador.salario)}
          </p>
        </div>
        <div className="acoes">
          <button className="secundario-btn ativo" aria-current="page">Simulação</button>
          <button className="secundario-btn" onClick={aoAbrirMeses}>Mês a mês</button>
          <button className="secundario-btn" onClick={aoEditarPerfil}>Meus dados</button>
          <button className="secundario-btn" onClick={aoSair}>Sair</button>
        </div>
      </header>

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
    </div>
  )
}

type Mudar = <K extends keyof ParametrosSimulacao>(k: K, v: ParametrosSimulacao[K]) => void

function PainelCLT({ r, p, mudar, aoAbrirMeses }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar; aoAbrirMeses: () => void }) {
  const banco = r.bancoDeHoras.tratamento === 'banco'
  return (
    <div className="grade-cartoes">
      <SalarioMensal r={r} p={p} mudar={mudar} banco={banco} aoAbrirMeses={aoAbrirMeses} />
      <CartaoImpactoExtras r={r} p={p} />
      <CartaoAumento r={r} p={p} mudar={mudar} />
      <CartaoBanco r={r} p={p} mudar={mudar} />

      <Cartao titulo="13º salário" destaque={moeda(r.decimoTerceiro.liquido)} legenda="líquido no ano">
        <Linhas itens={[
          ['Avos no ano', `${r.decimoTerceiro.avos}/12`],
          ['Valor bruto', moeda(r.decimoTerceiro.bruto)],
          ['1ª parcela (até 30/nov, sem descontos)', moeda(r.decimoTerceiro.primeiraParcela)],
          ['INSS', `− ${moeda(r.decimoTerceiro.inss)}`],
          ['IRRF', `− ${moeda(r.decimoTerceiro.irrf.imposto)}`],
          ['2ª parcela (até 20/dez)', moeda(r.decimoTerceiro.segundaParcela)],
        ]} />
      </Cartao>

      <Cartao titulo="Férias" destaque={moeda(r.ferias.liquido)} legenda={`líquido · ${r.ferias.diasGozados} dias de descanso`}>
        <div className="controles">
          <label>
            Dias vendidos (abono pecuniário): <strong>{p.diasVendidos}</strong>
            <input type="range" min={0} max={Math.min(10, Math.floor(p.diasFeriasDireito / 3))} value={p.diasVendidos}
              onChange={(e) => mudar('diasVendidos', Number(e.target.value))} />
          </label>
          <label>
            Dias de férias a que tem direito
            <CampoNumero min={0} max={30} value={p.diasFeriasDireito}
              onChange={(v) => mudar('diasFeriasDireito', v)} />
          </label>
        </div>
        <Linhas itens={[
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
        {r.ferias.diasVendidos > 0 && (
          <p className="nota">
            Vendendo {r.ferias.diasVendidos} dias você recebe <strong>{moeda(r.ferias.ganhoAoVender)}</strong> a mais
            agora (o abono é isento de INSS e IR), e trabalha esses dias recebendo o salário normal.
          </p>
        )}
      </Cartao>

    </div>
  )
}

function CartaoBanco({ r, p, mudar }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar }) {
  const f = r.bancoDeHoras.fechamento
  return (
    <Cartao titulo="Banco de horas" destaque={moeda(r.bancoDeHoras.valor)}
      legenda={f ? `pago nos fechamentos de ${p.ano} (${horas(r.bancoDeHoras.horasPagasNoAno)})` : 'total de horas extras pagas no ano'}>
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
              <CampoNumero min={0} step={1} value={p.horasCompensadas}
                onChange={(v) => mudar('horasCompensadas', v)} />
            </label>
          </>
        )}
      </div>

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

      <Linhas itens={[
        ['Valor da hora', `${moeda(r.valorHora)} (divisor ${r.divisor})`],
        ['Valor da hora extra', moeda(r.valorHoraExtra)],
      ]} />
      {f ? (
        <p className="nota">O saldo de cada fechamento é pago como hora extra na folha daquele mês, que cai no 5º dia útil do mês seguinte.</p>
      ) : (
        <p className="nota">Horas extras habituais entram na média do 13º e das férias (+{moeda(r.mediaVariaveis)}/mês).</p>
      )}
    </Cartao>
  )
}

function SalarioMensal({ r, p, mudar, banco, aoAbrirMeses }: {
  r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar; banco: boolean; aoAbrirMeses: () => void
}) {
  const m = r.mensal
  const mes = MESES[p.mesReferencia - 1]
  const adicional = Math.round(p.adicionalHoraExtra * 100)
  const num = (k: keyof ParametrosSimulacao, v: string) => mudar(k, Number(v) as never)
  const cicloDoMes = r.bancoDeHoras.fechamento?.ciclos.find((c) => c.mesFechamento === p.mesReferencia)

  const proventos: [string, string][] = [[`Salário-base${m.salarioDoHistorico ? ` (salário de ${mes})` : ''}`, moeda(m.proventos.salario)]]
  if (m.proventos.horasExtrasMedias > 0) proventos.push(['Horas extras (média)', moeda(m.proventos.horasExtrasMedias)])
  if (m.proventos.sobreaviso > 0)
    proventos.push([
      m.sobreavisoLancado
        ? `Sobreaviso (${hhmm(m.horasSobreaviso)} × 1/3)`
        : `Sobreaviso (${m.diasSobreaviso} ${m.diasSobreaviso === 1 ? 'dia' : 'dias'} × ${p.horasPorDiaSobreaviso} h × 1/3)`,
      moeda(m.proventos.sobreaviso),
    ])
  if (m.proventos.acionamentoSobreaviso > 0) proventos.push([`Acionamentos (${p.horasAcionamentoMes} h)`, moeda(m.proventos.acionamentoSobreaviso)])
  if (m.bancoLancado) {
    if (m.bancoLancado.horasNormal > 0) proventos.push([`Banco de horas ${adicional}% (${hhmm(m.bancoLancado.horasNormal)})`, moeda(m.bancoLancado.valorNormal)])
    if (m.bancoLancado.horas100 > 0) proventos.push([`Banco de horas 100% (${hhmm(m.bancoLancado.horas100)})`, moeda(m.bancoLancado.valor100)])
  } else if (m.proventos.bancoDeHoras > 0 && cicloDoMes) {
    proventos.push([`Fechamento do banco em ${dataCurta(cicloDoMes.fim)} (${horas(cicloDoMes.saldoFinal)})`, moeda(m.proventos.bancoDeHoras)])
  }

  // De onde veio cada número do mês: estimativa ou holerite.
  const origem: [string, string][] = [
    ['Salário', `${moeda(m.proventos.salario)}${m.salarioDoHistorico ? ' · reajuste/histórico' : ''}`],
    [
      'Sobreaviso',
      m.sobreavisoLancado
        ? `${hhmm(m.horasSobreaviso)} · holerite`
        : `${m.diasSobreaviso} ${m.diasSobreaviso === 1 ? 'dia' : 'dias'} × ${p.horasPorDiaSobreaviso} h · estimado`,
    ],
  ]
  if (banco) {
    origem.push([
      'Banco de horas',
      m.bancoLancado
        ? `${hhmm(m.bancoLancado.horasNormal)} a ${adicional}% + ${hhmm(m.bancoLancado.horas100)} a 100% · holerite`
        : cicloDoMes
          ? `fechamento ${dataCurta(cicloDoMes.fim)}: ${horas(Math.max(0, cicloDoMes.saldoFinal))} · estimado`
          : 'não fecha neste mês',
    ])
  }

  return (
    <section className="cartao largo">
      <div className="cartao-titulo">
        <h2>Salário do mês</h2>
        <p className="destaque">{moeda(m.liquido)}</p>
        <p className="secundario">líquido em conta · {moeda(m.totalComBeneficios)} somando o vale-alimentação</p>
      </div>
      <div className="colunas">
        <div className="controles">
          <label>
            Mês de competência
            <select value={p.mesReferencia} onChange={(e) => num('mesReferencia', e.target.value)}>
              {MESES.map((nome, i) => <option key={nome} value={i + 1}>{nome}/{p.ano}</option>)}
            </select>
          </label>
          <div className="dados-mes">
            <h3>Dados de {mes}</h3>
            <Linhas itens={origem} />
            <button type="button" className="link" onClick={aoAbrirMeses}>
              Editar salário, sobreaviso ou lançar o holerite em Mês a mês →
            </button>
          </div>
          <label>
            Forma de recebimento
            <select value={p.formaPagamento} onChange={(e) => mudar('formaPagamento', e.target.value as 'integral' | 'adiantamento')}>
              <option value="integral">Tudo no 5º dia útil</option>
              <option value="adiantamento">Adiantamento no dia 20 + saldo no 5º dia útil</option>
            </select>
          </label>
          {p.formaPagamento === 'adiantamento' && (
            <label>
              Adiantamento (% do salário)
              <CampoNumero min={0} max={100} step={5} value={Math.round(p.percentualAdiantamento * 100)}
                onChange={(v) => mudar('percentualAdiantamento', v / 100)} />
            </label>
          )}
          <label>
            Horas acionadas durante o sobreaviso
            <CampoNumero min={0} step={0.5} value={p.horasAcionamentoMes} onChange={(v) => mudar('horasAcionamentoMes', v)} />
          </label>
          <details className="ajustes">
            <summary>Simular outros valores de vale e descontos</summary>
            <label>
              Vale-alimentação (crédito mensal, R$)
              <CampoNumero min={0} step={10} value={p.valeAlimentacao} onChange={(v) => mudar('valeAlimentacao', v)} />
            </label>
            <label>
              Desconto do vale-alimentação em folha (R$)
              <CampoNumero min={0} step={1} value={p.descontoValeAlimentacao} onChange={(v) => mudar('descontoValeAlimentacao', v)} />
            </label>
            <label>
              Convênio médico (R$)
              <CampoNumero min={0} step={1} value={p.descontoConvenioMedico} onChange={(v) => mudar('descontoConvenioMedico', v)} />
            </label>
            <label>
              Convênio odontológico (R$)
              <CampoNumero min={0} step={1} value={p.descontoConvenioOdontologico} onChange={(v) => mudar('descontoConvenioOdontologico', v)} />
            </label>
            <label>
              Contribuição sindical (R$)
              <CampoNumero min={0} step={1} value={p.contribuicaoSindical} onChange={(v) => mudar('contribuicaoSindical', v)} />
            </label>
            <p className="nota">Só nesta simulação. Para mudar de vez, use "Meus dados".</p>
          </details>
        </div>

        <div className="controles">
          <h3>Proventos</h3>
          <Linhas itens={proventos} />
          <h3>Descontos</h3>
          <Linhas itens={[
            ['INSS', `− ${moeda(m.inss)}`],
            [`IRRF${m.irrf.usouSimplificado ? ' (desconto simplificado)' : ''}`, `− ${moeda(m.irrf.imposto)}`],
            ['Vale-alimentação', `− ${moeda(m.descontoValeAlimentacao)}`],
            ...([
              ['Convênio médico', m.descontoConvenioMedico],
              ['Convênio odontológico', m.descontoConvenioOdontologico],
              ['Contribuição sindical', m.contribuicaoSindical],
            ] as [string, number][])
              .filter(([, v]) => v > 0)
              .map(([k, v]) => [k, `− ${moeda(v)}`] as [string, string]),
          ]} />
          <h3>Impostos e FGTS</h3>
          <Linhas itens={[
            ['Carga tributária (INSS + IRRF)', `${moeda(m.cargaTributaria)} · ${percentual(m.bruto > 0 ? m.cargaTributaria / m.bruto : 0)} do bruto`],
            ['FGTS (depósito da empresa, 8%)', moeda(m.fgts)],
          ]} />
          <h3>Quando cai na conta</h3>
          <ul className="pagamentos">
            {m.pagamentos.map((pg) => (
              <li key={pg.descricao}>
                <span className="data">{dataCurta(pg.data)}</span>
                <span>{pg.descricao}</span>
                <strong>{moeda(pg.valor)}</strong>
              </li>
            ))}
            {m.valeAlimentacao > 0 && (
              <li>
                <span className="data">no cartão</span>
                <span>Vale-alimentação</span>
                <strong>{moeda(m.valeAlimentacao)}</strong>
              </li>
            )}
          </ul>
          <p className="nota">
            Datas pelo 5º dia útil (sábado conta; domingos e feriados nacionais não). Feriados locais podem mudar o dia.
          </p>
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
      <Cartao titulo="Sem extras × com extras" destaque={moeda(r.mensal.liquido)} legenda={`líquido em ${mes}: só salário`}>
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
        <h2>Sem extras × com extras</h2>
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
              {a.tipo === 'valor' ? 'Aumento (R$)' : 'Aumento (%)'}
              <CampoNumero min={0} step={a.tipo === 'valor' ? 50 : 0.5} value={a.valor}
                onChange={(v) => mudar('aumentoSalarial', { ...a, valor: Math.max(0, v) })} />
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
