// Tipos compartilhados com a API (import só de tipos: nada da API vai para o bundle).
import type { SimulacaoCLT, SimulacaoPJ } from '../../api/src/simulacao/domain/simulador'
import type { Colaborador, LancamentoHolerite, ParametrosSimulacao, PeriodoFerias, ValoresPagosHolerite } from '../../api/src/simulacao/domain/tipos'

export type { Colaborador, LancamentoHolerite, ParametrosSimulacao, PeriodoFerias, SimulacaoCLT, SimulacaoPJ, ValoresPagosHolerite }
export type Resultado = SimulacaoCLT | SimulacaoPJ
export interface RespostaSimulacao {
  parametros: ParametrosSimulacao
  resultado: Resultado
}

/** O que o colaborador pode alterar no perfil (espelha `atualizacaoPerfilSchema` da API). */
export type AtualizacaoPerfil = Partial<
  Pick<Colaborador, 'nome' | 'cargo' | 'regime' | 'salario' | 'horasSemanaisContrato' | 'dependentes' | 'dataAdmissao' | 'horasMediasSemanaisPorMes' | 'diasSobreavisoPorMes' | 'salarioPorMes' | 'pprPorMes' | 'abonoPorMes' | 'lancamentosPorMes' | 'feriasProgramadas' | 'valoresPagosPorMes'>
> & {
  clt?: Partial<NonNullable<Colaborador['clt']>>
  pj?: Partial<NonNullable<Colaborador['pj']>>
}

export class NaoAutenticado extends Error {}
export class ErroApi extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Dados do cadastro na home (espelha `cadastroSchema` da API). */
export type Cadastro = Pick<Colaborador, 'email' | 'nome' | 'cargo' | 'regime' | 'salario' | 'horasSemanaisContrato' | 'dependentes' | 'dataAdmissao'> & {
  password: string
}

async function chamar<T>(caminho: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${caminho}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (res.status === 401) throw new NaoAutenticado()
  if (!res.ok) throw new ErroApi(res.status, `Erro ${res.status} em ${caminho}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const api = {
  entrar: (email: string, password: string) =>
    chamar<{ ok: true }>('/auth/sign-in', { method: 'POST', body: JSON.stringify({ email, password }) }),
  cadastrar: (dados: Cadastro) =>
    chamar<Colaborador>('/auth/sign-up', { method: 'POST', body: JSON.stringify(dados) }),
  sair: () => chamar<void>('/auth/sign-out', { method: 'POST' }),
  eu: () => chamar<Colaborador>('/me'),
  atualizarPerfil: (a: AtualizacaoPerfil) =>
    chamar<Colaborador>('/me', { method: 'PATCH', body: JSON.stringify(a) }),
  simulacaoInicial: () => chamar<RespostaSimulacao>('/simulacao'),
  simular: (p: ParametrosSimulacao) =>
    chamar<RespostaSimulacao>('/simulacao', { method: 'POST', body: JSON.stringify(p) }),
}
