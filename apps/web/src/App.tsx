import { useEffect, useState } from 'react'
import { api, NaoAutenticado, type Colaborador } from './api'
import { moeda } from './formato'
import { Login } from './Login'
import { MesAMes } from './MesAMes'
import { MeusDados } from './MeusDados'
import { Painel } from './Painel'

export default function App() {
  const [colaborador, setColaborador] = useState<Colaborador | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [tela, setTela] = useState<'simulacao' | 'perfil' | 'meses'>('simulacao')
  // Muda a cada perfil salvo: remonta o painel para recarregar a simulação com os dados novos.
  const [versaoPerfil, setVersaoPerfil] = useState(0)
  const [boasVindas, setBoasVindas] = useState(false)
  // Mês que a Simulação abre selecionado (ex.: "ver salário de jul" nas férias do Mês a mês).
  const [mesInicial, setMesInicial] = useState<number | null>(null)

  const carregarPerfil = async () => {
    try {
      setColaborador(await api.eu())
    } catch (e) {
      if (!(e instanceof NaoAutenticado)) console.error(e)
      setColaborador(null)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregarPerfil()
  }, [])

  if (carregando) return <p className="centro">Carregando…</p>
  if (!colaborador) {
    return (
      <Login
        aoEntrar={async (novo) => {
          setBoasVindas(Boolean(novo))
          await carregarPerfil()
        }}
      />
    )
  }

  const sair = async () => {
    await api.sair().catch(() => {})
    setColaborador(null)
    setTela('simulacao')
    setBoasVindas(false)
  }
  const perfilSalvo = (atualizado: Colaborador) => {
    setColaborador(atualizado)
    setVersaoPerfil((v) => v + 1)
    setTela('simulacao')
    setBoasVindas(false)
  }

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
          <button
            type="button"
            className={`secundario-btn${tela === 'simulacao' ? ' ativo' : ''}`}
            aria-current={tela === 'simulacao' ? 'page' : undefined}
            onClick={() => {
              setMesInicial(null)
              setTela('simulacao')
            }}
          >
            Simulação
          </button>
          <button
            type="button"
            className={`secundario-btn${tela === 'meses' ? ' ativo' : ''}`}
            aria-current={tela === 'meses' ? 'page' : undefined}
            onClick={() => setTela('meses')}
          >
            Mês a mês
          </button>
          <button
            type="button"
            className={`secundario-btn${tela === 'perfil' ? ' ativo' : ''}`}
            aria-current={tela === 'perfil' ? 'page' : undefined}
            onClick={() => setTela('perfil')}
          >
            Meus dados
          </button>
          <button type="button" className="secundario-btn" onClick={sair}>Sair</button>
        </div>
      </header>

      {tela === 'meses' ? (
        <MesAMes
          colaborador={colaborador}
          aoSalvar={perfilSalvo}
          aoCancelar={() => setTela('simulacao')}
          aoExpirar={() => setColaborador(null)}
          aoVerSalario={(mes) => {
            setMesInicial(mes)
            setTela('simulacao')
          }}
        />
      ) : tela === 'perfil' ? (
        <MeusDados
          colaborador={colaborador}
          aoSalvar={perfilSalvo}
          aoCancelar={() => setTela('simulacao')}
          aoExpirar={() => setColaborador(null)}
        />
      ) : (
        <Painel
          key={versaoPerfil}
          colaborador={colaborador}
          aoSair={sair}
          aoEditarPerfil={() => setTela('perfil')}
          aoAbrirMeses={() => setTela('meses')}
          aoPerfilSalvo={perfilSalvo}
          boasVindas={boasVindas}
          mesInicial={mesInicial ?? undefined}
        />
      )}
    </div>
  )
}
