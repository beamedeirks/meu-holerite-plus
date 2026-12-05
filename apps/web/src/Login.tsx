import { useState, type FormEvent } from 'react'
import { api, ErroApi, NaoAutenticado, type Cadastro } from './api'
import { CampoNumero } from './CampoNumero'

const DEMOS = [
  { email: 'ana.souza@exemplo.com', rotulo: 'Ana · CLT 44h · banco de horas' },
  { email: 'bruno.lima@exemplo.com', rotulo: 'Bruno · CLT 40h · HE paga, admitido em 2026' },
  { email: 'carla.mendes@exemplo.com', rotulo: 'Carla · PJ 40h' },
]

interface Props {
  /** `novo` = acabou de criar a conta. */
  aoEntrar: (novo?: boolean) => Promise<void>
}

export function Login({ aoEntrar }: Props) {
  const [aba, setAba] = useState<'entrar' | 'cadastro'>('entrar')

  return (
    <main className="login">
      <div className="cartao login-cartao">
        <div>
          <h1>Meu Holerite+</h1>
          <p className="secundario">Veja quanto você recebe de salário, banco de horas, 13º e férias com base nas horas que você faz.</p>
        </div>
        <div className="abas" role="tablist">
          <button role="tab" aria-selected={aba === 'entrar'} className={aba === 'entrar' ? 'aba ativa' : 'aba'} onClick={() => setAba('entrar')}>
            Entrar
          </button>
          <button role="tab" aria-selected={aba === 'cadastro'} className={aba === 'cadastro' ? 'aba ativa' : 'aba'} onClick={() => setAba('cadastro')}>
            Criar conta
          </button>
        </div>
        {aba === 'entrar' ? <FormEntrar aoEntrar={aoEntrar} /> : <FormCadastro aoEntrar={aoEntrar} />}
      </div>
    </main>
  )
}

function FormEntrar({ aoEntrar }: Props) {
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
    <form className="controles" onSubmit={enviar}>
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
  )
}

function FormCadastro({ aoEntrar }: Props) {
  const [f, setF] = useState<Cadastro>({
    nome: '',
    email: '',
    password: '',
    cargo: '',
    regime: 'CLT',
    salario: 0,
    horasSemanaisContrato: 44,
    dependentes: 0,
    dataAdmissao: '',
  })
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const campo = <K extends keyof Cadastro>(k: K, v: Cadastro[K]) => setF((x) => ({ ...x, [k]: v }))

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    if (f.password !== confirmacao) return setErro('As senhas não conferem.')
    setEnviando(true)
    try {
      await api.cadastrar(f)
      await aoEntrar(true)
    } catch (err) {
      if (err instanceof ErroApi && err.status === 409) setErro('Já existe uma conta com este e-mail. Use a aba "Entrar".')
      else if (err instanceof ErroApi && err.status === 400) setErro('Confira os dados: e-mail válido, senha com 8+ caracteres, jornada até 60 h.')
      else setErro('Não foi possível criar a conta. A API está rodando?')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="controles" onSubmit={enviar}>
      <label>Nome completo<input value={f.nome} onChange={(e) => campo('nome', e.target.value)} required maxLength={120} autoComplete="name" /></label>
      <label>E-mail<input type="email" value={f.email} onChange={(e) => campo('email', e.target.value)} required autoComplete="email" /></label>
      <div className="linha-2">
        <label>Senha<input type="password" value={f.password} onChange={(e) => campo('password', e.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" /></label>
        <label>Confirmar senha<input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} required autoComplete="new-password" /></label>
      </div>
      <label>Cargo<input value={f.cargo} onChange={(e) => campo('cargo', e.target.value)} required maxLength={120} autoComplete="organization-title" /></label>
      <div className="linha-2">
        <label>
          Regime
          <select value={f.regime} onChange={(e) => campo('regime', e.target.value as Cadastro['regime'])}>
            <option value="CLT">CLT</option>
            <option value="PJ">PJ</option>
          </select>
        </label>
        <label>
          {f.regime === 'CLT' ? 'Salário bruto (R$)' : 'Valor mensal (R$)'}
          <CampoNumero min={0} step={0.01} value={f.salario} onChange={(v) => campo('salario', v)} required />
        </label>
      </div>
      <div className="linha-2">
        <label>Jornada semanal (h)<CampoNumero min={1} max={60} step={0.5} value={f.horasSemanaisContrato} onChange={(v) => campo('horasSemanaisContrato', v)} required /></label>
        <label>Dependentes (IR)<CampoNumero min={0} max={20} value={f.dependentes} onChange={(v) => campo('dependentes', v)} /></label>
      </div>
      <label>Data de admissão<input type="date" value={f.dataAdmissao} onChange={(e) => campo('dataAdmissao', e.target.value)} required /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" disabled={enviando}>{enviando ? 'Criando conta…' : 'Criar conta e entrar'}</button>
      <p className="secundario pequeno">Depois você completa horas por mês, vale-alimentação, sobreaviso e outros dados em "Meus dados".</p>
    </form>
  )
}
