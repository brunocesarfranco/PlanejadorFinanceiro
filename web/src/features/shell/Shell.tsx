import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Usuario } from '../../domain/schema';
import { Icone, type NomeIcone } from '../../ui/icons';

export type Modulo = 'planejamento' | 'carteira';

const modulos: { id: Modulo; nome: string; icone: NomeIcone }[] = [
  { id: 'planejamento', nome: 'Planejamento Financeiro', icone: 'planejamento' },
  { id: 'carteira', nome: 'Carteira', icone: 'carteira' },
];

type Props = {
  usuario: Usuario;
  modulo: Modulo;
  privado: boolean;
  tema: 'escuro' | 'claro';
  erro: string | null;
  children: ReactNode;
  onPrivado(): void;
  onTema(): void;
  onSair(): void;
  onFecharErro(): void;
};

const iniciais = (nome: string) => nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';

export function Shell({ usuario, modulo, privado, tema, erro, children, onPrivado, onTema, onSair, onFecharErro }: Props) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [menu]);

  return (
    <div className={`app ${privado ? 'privado' : ''}`}>
      <header className="topbar">
        <div className="topbar-in">
          <a className="marca" href="#/planejamento"><span className="marca-logo"><Icone nome="logo" tamanho={18} /></span>Finanças</a>
          <span className="carteira-nome" title="Carteira ativa">Carteira Principal</span>
          <div className="topbar-acoes">
            <button className="icone" onClick={onPrivado} aria-pressed={privado} title={privado ? 'Mostrar valores' : 'Ocultar valores'} aria-label={privado ? 'Mostrar valores' : 'Ocultar valores'}>
              <Icone nome={privado ? 'olhoFechado' : 'olho'} />
            </button>
            <button className="icone" onClick={onTema} title={tema === 'escuro' ? 'Tema claro' : 'Tema escuro'} aria-label="Alternar tema">
              <Icone nome={tema === 'escuro' ? 'sol' : 'lua'} />
            </button>
            <div className="usuario" ref={menuRef}>
              <button className="usuario-botao" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="menu">
                <span className="avatar">{iniciais(usuario.nome)}</span>
                <span className="usuario-nome">{usuario.nome}</span>
                <Icone nome="baixo" tamanho={14} />
              </button>
              {menu && (
                <div className="menu" role="menu">
                  <div className="menu-cabeca"><strong>{usuario.nome}</strong><span>{usuario.email}</span></div>
                  <button role="menuitem" onClick={onSair}><Icone nome="sair" />Sair</button>
                </div>
              )}
            </div>
          </div>
        </div>
        <nav className="modulos" aria-label="Módulos">
          <div className="modulos-in">
            {modulos.map((m) => (
              <a key={m.id} href={`#/${m.id}`} className={m.id === modulo ? 'ativo' : ''} aria-current={m.id === modulo ? 'page' : undefined}>
                <Icone nome={m.icone} />{m.nome}
              </a>
            ))}
          </div>
        </nav>
      </header>
      <main className="conteudo">
        {erro && (
          <div className="erro" role="alert">
            <Icone nome="alerta" />
            <pre>{erro}</pre>
            <button className="icone" onClick={onFecharErro} aria-label="Fechar aviso"><Icone nome="fechar" /></button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
