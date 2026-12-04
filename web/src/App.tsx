import { useCallback, useEffect, useState } from 'react';
import { auth, NaoAutorizado, repo } from './data/repository';
import type { Carteira, Sessao } from './domain/schema';
import { LoginView } from './features/auth/LoginView';
import { CarteiraView } from './features/carteira/CarteiraView';
import { abas, type Aba } from './features/carteira/comum';
import { PlanejamentoView } from './features/planejamento/PlanejamentoView';
import { Shell, type Modulo } from './features/shell/Shell';
import { usePreferencia } from './ui/preferencias';

type Rota = { modulo: Modulo; aba: Aba };
const lerRota = (): Rota => {
  const [, mod, aba] = location.hash.split('/');
  if (mod !== 'carteira') return { modulo: 'planejamento', aba: 'resumo' };
  return { modulo: 'carteira', aba: abas.some((a) => a.id === aba) ? (aba as Aba) : 'resumo' };
};

export function App() {
  const [sessao, setSessao] = useState<Sessao | null>(auth.sessaoSalva);
  const [aviso, setAviso] = useState<string | null>(null);
  const [carteira, setCarteira] = useState<Carteira | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [rota, setRota] = useState<Rota>(lerRota);
  const modulo = rota.modulo;
  const [tema, setTema] = usePreferencia<'escuro' | 'claro'>('tema', 'escuro');
  const [privado, setPrivado] = usePreferencia<boolean>('privado', false);

  useEffect(() => void (document.documentElement.dataset.theme = tema), [tema]);
  useEffect(() => {
    const f = () => setRota(lerRota());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    auth.aoExpirar(() => {
      setSessao(null);
      setCarteira(null);
      setAviso('Sua sessão expirou. Entre novamente.');
    });
  }, []);

  const falhou = (e: unknown) => {
    if (!(e instanceof NaoAutorizado)) setErro((e as Error).message);
  };
  const recarregar = useCallback(() => repo.carregar().then(setCarteira).catch(falhou), []);
  useEffect(() => {
    if (sessao) void recarregar();
  }, [sessao, recarregar]);

  const executar = async (acao: () => Promise<unknown>) => {
    try {
      setErro(null);
      await acao();
      await recarregar();
      return true;
    } catch (e) {
      falhou(e);
      return false;
    }
  };

  if (!sessao) return <LoginView aviso={aviso} onEntrar={(s) => { setAviso(null); setSessao(s); }} />;

  const shell = { usuario: sessao.usuario, modulo, privado, tema, erro } as const;
  const handlers = {
    onPrivado: () => setPrivado(!privado),
    onTema: () => setTema(tema === 'escuro' ? 'claro' : 'escuro'),
    onSair: async () => { await auth.sair(); setSessao(null); setCarteira(null); },
    onFecharErro: () => setErro(null),
  };

  return (
    <Shell {...shell} {...handlers}>
      {!carteira ? (
        !erro && <div className="carregando" aria-busy="true"><span className="spinner" />Carregando carteira…</div>
      ) : modulo === 'carteira' ? (
        <CarteiraView carteira={carteira} aba={rota.aba} executar={executar} />
      ) : (
        <PlanejamentoView carteira={carteira} executar={executar} />
      )}
    </Shell>
  );
}
