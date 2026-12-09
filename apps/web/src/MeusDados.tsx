import { useState, type FormEvent, type ReactNode } from 'react'
import { api, NaoAutenticado, type AtualizacaoPerfil, type Colaborador } from './api'
import { MESES } from './formato'
import { CampoHora } from './CampoHora'
import { CampoMoeda } from './CampoMoeda'
import { CampoNumero } from './CampoNumero'

interface Props {
  colaborador: Colaborador
  aoSalvar: (atualizado: Colaborador) => void
  aoCancelar: () => void
  aoExpirar: () => void
}

const CLT_PADRAO: NonNullable<Colaborador['clt']> = {
  tratamentoHorasExtras: 'banco',
  adicionalHoraExtra: 0.5,
  horasCompensadas: 0,
  periodoFechamentoBanco: 3,
  diaFechamentoBanco: 20,
  mesReferenciaFechamentoBanco: 12,
  formaPagamento: 'integral',
  horasPorDiaSobreaviso: 24,
  valeAlimentacao: 0,
  descontoValeAlimentacao: 0,
  descontoConvenioMedico: 0,
  descontoConvenioOdontologico: 0,
  contribuicaoSindical: 0,
}
const PJ_PADRAO: NonNullable<Colaborador['pj']> = { aliquotaImpostos: 0.06, diasRecessoRemunerado: 0, pagaHoraExcedente: false }

/** Formulário do perfil: tudo o que o colaborador pode alterar (e-mail e senha ficam de fora). */
export function MeusDados({ colaborador, aoSalvar, aoCancelar, aoExpirar }: Props) {
  const [f, setF] = useState<Colaborador>(() => ({
    ...colaborador,
    clt: colaborador.clt ?? CLT_PADRAO,
    pj: colaborador.pj ?? PJ_PADRAO,
  }))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const campo = <K extends keyof Colaborador>(k: K, v: Colaborador[K]) => setF((x) => ({ ...x, [k]: v }))
  const clt = <K extends keyof typeof CLT_PADRAO>(k: K, v: (typeof CLT_PADRAO)[K]) => setF((x) => ({ ...x, clt: { ...x.clt!, [k]: v } }))
  const pj = <K extends keyof typeof PJ_PADRAO>(k: K, v: (typeof PJ_PADRAO)[K]) => setF((x) => ({ ...x, pj: { ...x.pj!, [k]: v } }))

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    setSalvando(true)
    const alteracoes: AtualizacaoPerfil = {
      nome: f.nome,
      cargo: f.cargo,
      regime: f.regime,
      salario: f.salario,
      horasSemanaisContrato: f.horasSemanaisContrato,
      dependentes: f.dependentes,
      dataAdmissao: f.dataAdmissao,
      ...(f.regime === 'CLT' ? { clt: f.clt } : { pj: f.pj }),
    }
    try {
      aoSalvar(await api.atualizarPerfil(alteracoes))
    } catch (err) {
      if (err instanceof NaoAutenticado) return aoExpirar()
      setErro('Não foi possível salvar. Confira os valores (ex.: jornada até 60 h, adicional de HE de 50% a 200%).')
    } finally {
      setSalvando(false)
    }
  }


  return (
    <form className="secao-pagina" onSubmit={salvar}>
      <div className="subcabecalho">
        <h2>Meus dados</h2>
        <p className="secundario">{colaborador.email} · as alterações passam a valer nas suas simulações.</p>
      </div>

      <div className="grade-cartoes">
        <Secao titulo="Dados pessoais">
          <label>Nome<input value={f.nome} onChange={(e) => campo('nome', e.target.value)} required maxLength={120} /></label>
          <label>Cargo<input value={f.cargo} onChange={(e) => campo('cargo', e.target.value)} required maxLength={120} /></label>
          <label>Dependentes para o IR<CampoNumero min={0} max={20} value={f.dependentes} onChange={(v) => campo('dependentes', v)} /></label>
          <label>Data de admissão<input type="date" value={f.dataAdmissao} onChange={(e) => campo('dataAdmissao', e.target.value)} required /></label>
        </Secao>

        <Secao titulo="Contrato">
          <label>
            Regime
            <select value={f.regime} onChange={(e) => campo('regime', e.target.value as Colaborador['regime'])}>
              <option value="CLT">CLT</option>
              <option value="PJ">PJ</option>
            </select>
          </label>
          <label>
            {f.regime === 'CLT' ? 'Salário bruto atual' : 'Valor mensal atual da nota'}
            <CampoMoeda min={0} value={f.salario} onChange={(v) => campo('salario', v)} required />
          </label>
          <p className="nota">Teve reajuste no ano? Informe o salário de cada mês em "Mês a mês", junto com horas, sobreaviso e o que veio no holerite.</p>
          <label>Jornada semanal contratada<CampoHora min={1} max={60} value={f.horasSemanaisContrato} onChange={(v) => campo('horasSemanaisContrato', v)} required /></label>
          {f.regime === 'CLT' && (
            <>
              <label>Horas por dia de sobreaviso<CampoHora min={1} max={24} value={f.clt!.horasPorDiaSobreaviso} onChange={(v) => clt('horasPorDiaSobreaviso', v)} /></label>
              <label>
                Forma de recebimento
                <select value={f.clt!.formaPagamento} onChange={(e) => clt('formaPagamento', e.target.value as 'integral' | 'adiantamento')}>
                  <option value="integral">Tudo no 5º dia útil</option>
                  <option value="adiantamento">Adiantamento de 40% no dia 20 + saldo no 5º dia útil</option>
                </select>
              </label>
            </>
          )}
        </Secao>

        {f.regime === 'CLT' ? (
          <>
            <Secao titulo="Horas extras">
              <label>
                Como são tratadas
                <select value={f.clt!.tratamentoHorasExtras} onChange={(e) => clt('tratamentoHorasExtras', e.target.value as 'banco' | 'pago')}>
                  <option value="banco">Banco de horas (compensação)</option>
                  <option value="pago">Pagas em folha todo mês</option>
                </select>
              </label>
              <label>
                DSR nas médias do 13º e das férias
                <select value={f.clt!.dsrSobreVariaveis ?? 'horas_extras'} onChange={(e) => clt('dsrSobreVariaveis', e.target.value as 'nenhum' | 'horas_extras' | 'todas')}>
                  <option value="horas_extras">Só nas horas extras / banco pago</option>
                  <option value="todas">Horas extras e sobreaviso</option>
                  <option value="nenhum">Sem DSR</option>
                </select>
              </label>
              <label>Adicional de hora extra (%)<CampoNumero min={50} max={200} step={5} value={Math.round(f.clt!.adicionalHoraExtra * 100)} onChange={(v) => clt('adicionalHoraExtra', v / 100)} /></label>
              {f.clt!.tratamentoHorasExtras === 'banco' && (
                <>
                  <div className="linha-2">
                    <label>
                      Banco fecha a cada
                      <select value={f.clt!.periodoFechamentoBanco} onChange={(e) => clt('periodoFechamentoBanco', Number(e.target.value) === 6 ? 6 : 3)}>
                        <option value={3}>3 meses</option>
                        <option value={6}>6 meses</option>
                      </select>
                    </label>
                    <label>No dia<CampoNumero min={1} max={31} value={f.clt!.diaFechamentoBanco} onChange={(v) => clt('diaFechamentoBanco', Math.min(31, Math.max(1, Math.round(v))))} /></label>
                  </div>
                  <label>
                    Um dos meses de fechamento
                    <select value={f.clt!.mesReferenciaFechamentoBanco} onChange={(e) => clt('mesReferenciaFechamentoBanco', Number(e.target.value))}>
                      {MESES.map((nome, i) => <option key={nome} value={i + 1}>{nome}</option>)}
                    </select>
                  </label>
                  <label>Horas já compensadas no ciclo atual<CampoHora min={0} max={2000} value={f.clt!.horasCompensadas} onChange={(v) => clt('horasCompensadas', v)} /></label>
                </>
              )}
            </Secao>

            <Secao titulo="Vale-alimentação">
              <label>Vale-alimentação mensal<CampoMoeda min={0} value={f.clt!.valeAlimentacao} onChange={(v) => clt('valeAlimentacao', v)} /></label>
              <label>Desconto do vale-alimentação em folha<CampoMoeda min={0} value={f.clt!.descontoValeAlimentacao} onChange={(v) => clt('descontoValeAlimentacao', v)} /></label>
            </Secao>

            <Secao titulo="Outros descontos mensais em folha">
              <label>Convênio médico<CampoMoeda min={0} value={f.clt!.descontoConvenioMedico} onChange={(v) => clt('descontoConvenioMedico', v)} /></label>
              <label>Convênio odontológico<CampoMoeda min={0} value={f.clt!.descontoConvenioOdontologico} onChange={(v) => clt('descontoConvenioOdontologico', v)} /></label>
              <label>Contribuição sindical<CampoMoeda min={0} value={f.clt!.contribuicaoSindical} onChange={(v) => clt('contribuicaoSindical', v)} /></label>
              <p className="nota">Valores do seu holerite. Esses descontos não reduzem o IR retido na folha: gastos com saúde só entram na declaração anual.</p>
            </Secao>
          </>
        ) : (
          <Secao titulo="Contrato PJ">
            <label>Alíquota estimada de impostos (%)<CampoNumero min={0} max={50} step={0.5} value={Math.round(f.pj!.aliquotaImpostos * 1000) / 10} onChange={(v) => pj('aliquotaImpostos', v / 100)} /></label>
            <label>Dias de recesso remunerado<CampoNumero min={0} max={30} value={f.pj!.diasRecessoRemunerado} onChange={(v) => pj('diasRecessoRemunerado', v)} /></label>
            <label className="check">
              <input type="checkbox" checked={f.pj!.pagaHoraExcedente} onChange={(e) => pj('pagaHoraExcedente', e.target.checked)} />
              O contrato paga horas além do combinado
            </label>
          </Secao>
        )}

      </div>

      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="acoes">
        <button type="button" className="secundario-btn" onClick={aoCancelar}>Cancelar</button>
        <button type="submit" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar meus dados'}</button>
      </div>
    </form>
  )
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="cartao">
      <h2>{titulo}</h2>
      <div className="controles">{children}</div>
    </section>
  )
}
