import { useEffect, useState } from 'react'
import { api, NaoAutenticado, type Colaborador } from './api'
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

  if (tela === 'meses') {
    return (
      <MesAMes
        colaborador={colaborador}
        aoSalvar={perfilSalvo}
        aoCancelar={() => setTela('simulacao')}
        aoExpirar={() => setColaborador(null)}
      />
    )
  }
  if (tela === 'perfil') {
    return (
      <MeusDados
        colaborador={colaborador}
        aoSalvar={perfilSalvo}
        aoCancelar={() => setTela('simulacao')}
        aoExpirar={() => setColaborador(null)}
      />
    )
  }
  return (
    <Painel
      key={versaoPerfil}
      colaborador={colaborador}
      aoSair={sair}
      aoEditarPerfil={() => setTela('perfil')}
      aoAbrirMeses={() => setTela('meses')}
      aoPerfilSalvo={perfilSalvo}
      boasVindas={boasVindas}
    />
  )
}
