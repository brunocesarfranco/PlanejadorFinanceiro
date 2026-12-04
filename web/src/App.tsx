import { useCallback, useEffect, useState } from 'react';
import { auth, NaoAutorizado, repo } from './data/repository';
import type { Carteira, Sessao } from './domain/schema';
import { LoginView } from './features/auth/LoginView';
import { CarteiraView } from './features/carteira/CarteiraView';
import { abas, type Aba } from './features/carteira/comum';
import { lerRotaPlanejamento, type AbaPlanejamento } from './features/planejamento/AbasPlanejamento';
import { PlanejamentoView } from './features/planejamento/PlanejamentoView';
import { PrevisoesView } from './features/planejamento/PrevisoesView';
import { RecorrenciasView } from './features/planejamento/RecorrenciasView';
import { Shell, type Modulo } from './features/shell/Shell';
import { usePreferencia } from './ui/preferencias';

type Rota = { modulo: Modulo; aba: Aba; plan: AbaPlanejamento; mes?: string };
const lerRota = (): Rota => {
  const [, mod, aba, ...resto] = location.hash.split('/');
  if (mod !== 'carteira') {
    const p = lerRotaPlanejamento([aba, ...resto]);
    return { modulo: 'planejamento', aba: 'resumo', plan: p.aba, mes: p.mes };
  }
  return { modulo: 'carteira', aba: abas.some((a) => a.id === aba) ? (aba as Aba) : 'resumo', plan: 'mes' };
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

  /**
   * Executa uma alteração na API e recarrega a carteira. Com `otimista`, a tela já mostra
   * o resultado esperado antes da resposta; se a API falhar, o recarregamento desfaz.
   */
  const executar = async (acao: () => Promise<unknown>, otimista?: (c: Carteira) => Carteira) => {
    setErro(null);
    if (otimista) setCarteira((c) => (c ? otimista(c) : c));
    try {
      await acao();
      await recarregar();
      return true;
    } catch (e) {
      falhou(e);
      if (otimista) await recarregar();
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
      ) : rota.plan === 'contas-fixas' ? (
        <RecorrenciasView carteira={carteira} executar={executar} />
      ) : rota.plan === 'previsoes' ? (
        <PrevisoesView carteira={carteira} />
      ) : (
        <PlanejamentoView carteira={carteira} executar={executar} mesInicial={rota.mes} />
      )}
    </Shell>
  );
}
