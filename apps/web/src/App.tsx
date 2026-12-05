import { useEffect, useState } from 'react'
import { api, NaoAutenticado, type Colaborador } from './api'
import { Login } from './Login'
import { Painel } from './Painel'

export default function App() {
  const [colaborador, setColaborador] = useState<Colaborador | null>(null)
  const [carregando, setCarregando] = useState(true)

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
  if (!colaborador) return <Login aoEntrar={carregarPerfil} />
  return (
    <Painel
      colaborador={colaborador}
      aoSair={async () => {
        await api.sair().catch(() => {})
        setColaborador(null)
      }}
    />
  )
}
