import { useState } from 'react'
import Botao from './components/Botao'
import Produtores from './pages/Produtores'
import Recebimentos from './pages/Recebimentos'
import Estoque from './pages/Estoque'
import Pagamentos from './pages/Pagamentos'

const abas = [
  { id: 'recebimentos', rotulo: '🍯 Recebimento de Mel / Cera', Pagina: Recebimentos },
  { id: 'insumos', rotulo: '📦 Controle de Insumos / Estoque', Pagina: Estoque },
  { id: 'financeiro', rotulo: '💰 Repasse / Acerto Financeiro', Pagina: Pagamentos },
  { id: 'produtores', rotulo: '👤 Cadastro de Produtores', Pagina: Produtores },
]

export default function App() {
  const [abaAtiva, setAbaAtiva] = useState('recebimentos')
  const abaAberta = abas.find((aba) => aba.id === abaAtiva)
  const Pagina = abaAberta.Pagina

  return (
    <div className="pagina">
      <header className="cabecalho">
        <h1>🐝 Gestão Apícola - Cooperativa</h1>
        <nav className="navegacao" aria-label="Abas do sistema">
          {abas.map((aba) => {
            const ativa = aba.id === abaAtiva
            return (
              <Botao
                key={aba.id}
                variante={ativa ? 'primario' : 'secundario'}
                aria-current={ativa ? 'page' : undefined}
                onClick={() => setAbaAtiva(aba.id)}
              >
                {aba.rotulo}
              </Botao>
            )
          })}
        </nav>
      </header>

      <Pagina />
    </div>
  )
}
