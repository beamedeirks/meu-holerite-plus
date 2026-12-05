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
import { horas, MESES, moeda } from './formato'
import { GraficoHoras } from './GraficoHoras'

interface Props {
  colaborador: Colaborador
  aoSair: () => void
}

export function Painel({ colaborador, aoSair }: Props) {
  const [params, setParams] = useState<ParametrosSimulacao | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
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
        <button className="secundario-btn" onClick={aoSair}>Sair</button>
      </header>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {!params || !resultado ? (
        <p className="centro">Calculando…</p>
      ) : (
        <>
          <section className="cartao">
            <div className="cartao-titulo">
              <h2>Suas horas no ano</h2>
              <p className="secundario">Média de horas semanais trabalhadas em cada mês. Ajuste para simular.</p>
            </div>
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
            <PainelCLT r={resultado} p={params} mudar={mudar} />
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

function PainelCLT({ r, p, mudar }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar }) {
  const banco = r.bancoDeHoras.tratamento === 'banco'
  return (
    <div className="grade-cartoes">
      <SalarioMensal r={r} p={p} mudar={mudar} banco={banco} />
      <Cartao titulo="Banco de horas" destaque={moeda(r.bancoDeHoras.valor)}
        legenda={banco ? 'se o saldo for pago em vez de compensado' : 'total de horas extras pagas no ano'}>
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
            <input type="number" min={50} max={200} step={5} value={Math.round(p.adicionalHoraExtra * 100)}
              onChange={(e) => mudar('adicionalHoraExtra', Number(e.target.value) / 100)} />
          </label>
          {banco && (
            <label>
              Horas já compensadas (folgas)
              <input type="number" min={0} step={1} value={p.horasCompensadas}
                onChange={(e) => mudar('horasCompensadas', Number(e.target.value))} />
            </label>
          )}
        </div>
        <Linhas itens={[
          ['Saldo de horas', horas(r.bancoDeHoras.saldoHoras)],
          ['Valor da hora', `${moeda(r.valorHora)} (divisor ${r.divisor})`],
          ['Valor da hora extra', moeda(r.valorHoraExtra)],
        ]} />
        {banco && r.bancoDeHoras.saldoHoras < 0 && <p className="nota">Saldo negativo: você deve horas ao banco.</p>}
        {!banco && <p className="nota">Horas extras habituais entram na média do 13º e das férias (+{moeda(r.mediaVariaveis)}/mês).</p>}
      </Cartao>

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
            <input type="number" min={0} max={30} value={p.diasFeriasDireito}
              onChange={(e) => mudar('diasFeriasDireito', Number(e.target.value))} />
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

function SalarioMensal({ r, p, mudar, banco }: { r: SimulacaoCLT; p: ParametrosSimulacao; mudar: Mudar; banco: boolean }) {
  const m = r.mensal
  const num = (k: keyof ParametrosSimulacao, v: string) => mudar(k, Number(v) as never)
  const proventos: [string, string][] = [['Salário-base', moeda(m.proventos.salario)]]
  if (m.proventos.horasExtrasMedias > 0) proventos.push(['Horas extras (média)', moeda(m.proventos.horasExtrasMedias)])
  if (m.proventos.sobreaviso > 0) proventos.push([`Sobreaviso (${p.horasSobreavisoMes} h × 1/3)`, moeda(m.proventos.sobreaviso)])
  if (m.proventos.acionamentoSobreaviso > 0) proventos.push([`Acionamentos (${p.horasAcionamentoMes} h)`, moeda(m.proventos.acionamentoSobreaviso)])
  if (m.proventos.bancoDeHoras > 0) proventos.push([`Banco de horas pago (${p.horasBancoReceberMes} h)`, moeda(m.proventos.bancoDeHoras)])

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
              <input type="number" min={0} max={100} step={5} value={Math.round(p.percentualAdiantamento * 100)}
                onChange={(e) => mudar('percentualAdiantamento', Number(e.target.value) / 100)} />
            </label>
          )}
          <label>
            Horas de sobreaviso no mês
            <input type="number" min={0} step={1} value={p.horasSobreavisoMes} onChange={(e) => num('horasSobreavisoMes', e.target.value)} />
          </label>
          <label>
            Horas acionadas durante o sobreaviso
            <input type="number" min={0} step={0.5} value={p.horasAcionamentoMes} onChange={(e) => num('horasAcionamentoMes', e.target.value)} />
          </label>
          {banco && (
            <label>
              Horas do banco a receber neste mês
              <input type="number" min={0} step={1} value={p.horasBancoReceberMes} onChange={(e) => num('horasBancoReceberMes', e.target.value)} />
            </label>
          )}
          <label>
            Vale-alimentação (crédito mensal, R$)
            <input type="number" min={0} step={10} value={p.valeAlimentacao} onChange={(e) => num('valeAlimentacao', e.target.value)} />
          </label>
          <label>
            Desconto do vale-alimentação em folha (R$)
            <input type="number" min={0} step={1} value={p.descontoValeAlimentacao} onChange={(e) => num('descontoValeAlimentacao', e.target.value)} />
          </label>
        </div>

        <div className="controles">
          <h3>Proventos</h3>
          <Linhas itens={proventos} />
          <h3>Descontos</h3>
          <Linhas itens={[
            ['INSS', `− ${moeda(m.inss)}`],
            [`IRRF${m.irrf.usouSimplificado ? ' (desconto simplificado)' : ''}`, `− ${moeda(m.irrf.imposto)}`],
            ['Vale-alimentação', `− ${moeda(m.descontoValeAlimentacao)}`],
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

const dataCurta = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/')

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
          <input type="number" min={0} max={30} value={p.diasRecessoRemunerado}
            onChange={(e) => mudar('diasRecessoRemunerado', Number(e.target.value))} />
        </label>
      </Cartao>

      <Cartao titulo="Ano em números" destaque={moeda(r.liquidoAnual)} legenda="líquido de impostos no ano">
        <label>
          Alíquota estimada de impostos (%)
          <input type="number" min={0} max={50} step={0.5} value={Math.round(p.aliquotaImpostos * 1000) / 10}
            onChange={(e) => mudar('aliquotaImpostos', Number(e.target.value) / 100)} />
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
