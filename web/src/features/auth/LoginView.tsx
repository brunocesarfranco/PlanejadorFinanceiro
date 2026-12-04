import { useState, type FormEvent } from 'react';
import { auth } from '../../data/repository';
import { credenciaisSchema, type Sessao } from '../../domain/schema';
import { Icone } from '../../ui/icons';

export function LoginView({ onEntrar, aviso }: { onEntrar(s: Sessao): void; aviso?: string | null }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [lembrar, setLembrar] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const r = credenciaisSchema.safeParse({ email, senha });
    if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
    setErro(null);
    setEnviando(true);
    try {
      onEntrar(await auth.entrar(r.data, lembrar));
    } catch (err) {
      setErro((err as Error).message || 'Não foi possível entrar.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <aside className="login-marca">
        <div className="marca grande"><span className="marca-logo"><Icone nome="logo" tamanho={22} /></span>Finanças</div>
        <div className="login-chamada">
          <h1>Controle financeiro com visão de gestor.</h1>
          <p>Planejamento mensal, fluxo de caixa projetado e carteira de investimentos consolidada em um só lugar.</p>
          <ul>
            <li><Icone nome="planejamento" /><div><strong>Planejamento financeiro</strong><span>Entradas, saídas e saldo projetado mês a mês.</span></div></li>
            <li><Icone nome="carteira" /><div><strong>Carteira de investimentos</strong><span>Patrimônio, alocação por classe e evolução dos aportes.</span></div></li>
            <li><Icone nome="escudo" /><div><strong>Dados privados</strong><span>Cada usuário acessa apenas as próprias carteiras.</span></div></li>
          </ul>
        </div>
        <svg className="login-arte" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 100 L40 92 L80 96 L120 78 L160 82 L200 60 L240 66 L280 44 L320 50 L360 26 L400 18 L400 120 L0 120Z" className="arte-area" />
          <path d="M0 100 L40 92 L80 96 L120 78 L160 82 L200 60 L240 66 L280 44 L320 50 L360 26 L400 18" className="arte-linha" />
        </svg>
      </aside>

      <main className="login-form-area">
        <form className="login-form" onSubmit={enviar} noValidate>
          <div className="marca so-mobile"><span className="marca-logo"><Icone nome="logo" tamanho={20} /></span>Finanças</div>
          <h2>Acesse sua conta</h2>
          <p className="mudo">Entre com seu e-mail e senha para continuar.</p>

          {aviso && <div className="alerta" role="status"><Icone nome="alerta" />{aviso}</div>}

          <label className="campo">
            <span>E-mail</span>
            <div className="campo-icone">
              <Icone nome="email" />
              <input type="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@empresa.com" />
            </div>
          </label>
          <label className="campo">
            <span>Senha</span>
            <div className="campo-icone">
              <Icone nome="cadeado" />
              <input type={ver ? 'text' : 'password'} autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="••••••••" />
              <button type="button" className="icone" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}>
                <Icone nome={ver ? 'olhoFechado' : 'olho'} />
              </button>
            </div>
          </label>

          <div className="login-linha">
            <label className="check"><input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />Manter conectado</label>
            <button type="button" className="link" title="Disponível quando a autenticação definitiva estiver no ar" disabled>Esqueci minha senha</button>
          </div>

          {erro && <p className="form-erro" role="alert">{erro}</p>}

          <button type="submit" className="primario largo" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>

          {import.meta.env.DEV && (
            <p className="nota-dev"><Icone nome="info" tamanho={14} />Ambiente local: qualquer e-mail válido e senha com 6+ caracteres.</p>
          )}
        </form>
      </main>
    </div>
  );
}
