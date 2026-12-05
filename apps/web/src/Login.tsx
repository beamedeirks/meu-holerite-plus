import { useState, type FormEvent } from 'react'
import { api, NaoAutenticado } from './api'

const DEMOS = [
  { email: 'ana.souza@exemplo.com', rotulo: 'Ana · CLT 44h · banco de horas' },
  { email: 'bruno.lima@exemplo.com', rotulo: 'Bruno · CLT 40h · HE paga, admitido em 2026' },
  { email: 'carla.mendes@exemplo.com', rotulo: 'Carla · PJ 40h' },
]

export function Login({ aoEntrar }: { aoEntrar: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await api.entrar(email, senha)
      await aoEntrar()
    } catch (err) {
      setErro(err instanceof NaoAutenticado ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar. A API está rodando?')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="login">
      <form className="cartao login-cartao" onSubmit={enviar}>
        <h1>Meu Holerite+</h1>
        <p className="secundario">Veja quanto você recebe de banco de horas, 13º e férias com base nas horas que você faz.</p>
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        </label>
        <label>
          Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoComplete="current-password" />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>

        <details className="demo">
          <summary>Usuários de demonstração (senha: demo1234)</summary>
          <ul>
            {DEMOS.map((d) => (
              <li key={d.email}>
                <button type="button" className="link" onClick={() => { setEmail(d.email); setSenha('demo1234') }}>
                  {d.rotulo}
                </button>
              </li>
            ))}
          </ul>
        </details>
      </form>
    </main>
  )
}
