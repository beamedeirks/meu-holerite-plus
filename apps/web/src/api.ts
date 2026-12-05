// Tipos compartilhados com a API (import só de tipos: nada da API vai para o bundle).
import type { SimulacaoCLT, SimulacaoPJ } from '../../api/src/simulacao/domain/simulador'
import type { Colaborador, ParametrosSimulacao } from '../../api/src/simulacao/domain/tipos'

export type { Colaborador, ParametrosSimulacao, SimulacaoCLT, SimulacaoPJ }
export type Resultado = SimulacaoCLT | SimulacaoPJ
export interface RespostaSimulacao {
  parametros: ParametrosSimulacao
  resultado: Resultado
}

export class NaoAutenticado extends Error {}

async function chamar<T>(caminho: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${caminho}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (res.status === 401) throw new NaoAutenticado()
  if (!res.ok) throw new Error(`Erro ${res.status} em ${caminho}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const api = {
  entrar: (email: string, password: string) =>
    chamar<{ ok: true }>('/auth/sign-in', { method: 'POST', body: JSON.stringify({ email, password }) }),
  sair: () => chamar<void>('/auth/sign-out', { method: 'POST' }),
  eu: () => chamar<Colaborador>('/me'),
  simulacaoInicial: () => chamar<RespostaSimulacao>('/simulacao'),
  simular: (p: ParametrosSimulacao) =>
    chamar<RespostaSimulacao>('/simulacao', { method: 'POST', body: JSON.stringify(p) }),
}
