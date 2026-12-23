import { useEffect, useState } from 'react'
import { listarProdutores } from '../services/produtores'
import {
  listarRecebimentos,
  cadastrarRecebimento,
  excluirRecebimento,
} from '../services/recebimentos'

function hojeLocal() {
  const agora = new Date()
  const ano = agora.getFullYear()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

function formatarData(data) {
  if (!data) return '-'
  const [ano, mes, dia] = String(data).slice(0, 10).split('-')
  if (!ano || !mes || !dia) return String(data)
  return `${dia}/${mes}/${ano}`
}

export default function Recebimentos() {
  const [recebimentos, setRecebimentos] = useState([])
  const [produtores, setProdutores] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const [produtorId, setProdutorId] = useState('')
  const [produto, setProduto] = useState('MEL')
  const [tipoRecipiente, setTipoRecipiente] = useState('TAMBOR')
  const [quantidadeRecipientes, setQuantidadeRecipientes] = useState('1')
  const [pesoLiquido, setPesoLiquido] = useState('')
  const [dataRecebimento, setDataRecebimento] = useState(hojeLocal)
  const [observacao, setObservacao] = useState('')
  const [aviso, setAviso] = useState(null)

  const carregarRecebimentos = async () => {
    setCarregando(true)
    try {
      setRecebimentos(await listarRecebimentos())
    } catch (erro) {
      console.error('Erro ao carregar recebimentos:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os recebimentos. Tente novamente.' })
    } finally {
      setCarregando(false)
    }
  }

  const carregarProdutores = async () => {
    try {
      setProdutores(await listarProdutores())
    } catch (erro) {
      console.error('Erro ao carregar produtores:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os produtores. Tente novamente.' })
    }
  }

  useEffect(() => {
    carregarRecebimentos()
    carregarProdutores()
  }, [])

  const handleSalvar = async (e) => {
    e.preventDefault()
    if (!produtorId) {
      setAviso({ tipo: 'erro', texto: 'Selecione um produtor.' })
      return
    }
    if (!pesoLiquido || pesoLiquido <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe um peso líquido válido.' })
      return
    }

    setSalvando(true)
    setAviso(null)
    try {
      await cadastrarRecebimento({
        produtor_id: produtorId,
        produto,
        tipo_recipiente: tipoRecipiente,
        quantidade_recipientes: parseInt(quantidadeRecipientes) || 1,
        peso_liquido_kg: parseFloat(pesoLiquido),
        data_recebimento: dataRecebimento,
        observacao,
      })
      setPesoLiquido('')
      setObservacao('')
      setAviso({
        tipo: 'sucesso',
        texto: 'Entrada de ' + produto + ' registrada com sucesso!',
      })
      await carregarRecebimentos()
    } catch (erro) {
      console.error('Erro ao registrar recebimento:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível registrar o recebimento. Tente novamente.' })
    } finally {
      setSalvando(false)
    }
  }

  const handleExcluir = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este recebimento?')) return

    setAviso(null)
    try {
      await excluirRecebimento(id)
      setRecebimentos((prev) => prev.filter((r) => r.id !== id))
      setAviso({ tipo: 'sucesso', texto: 'Recebimento excluído com sucesso!' })
    } catch (erro) {
      console.error('Erro ao excluir recebimento:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível excluir o recebimento. Tente novamente.' })
    }
  }

  return (
    <div className="pagina">
      <h2>Recebimento de mel e cera</h2>

      {aviso && (
        <p className={`aviso aviso--${aviso.tipo}`} role="status">
          {aviso.texto}
        </p>
      )}

      <form className="cartao" onSubmit={handleSalvar}>
        <h3>Registrar nova entrada</h3>
        <label className="campo">
          Produtor / apicultor
          <select value={produtorId} onChange={(e) => setProdutorId(e.target.value)} required>
            <option value="">Selecione o produtor</option>
            {produtores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} ({p.tipo})
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Produto
          <select value={produto} onChange={(e) => setProduto(e.target.value)}>
            <option value="MEL">Mel</option>
            <option value="CERA">Cera Alveolada / Bruta</option>
          </select>
        </label>
        <label className="campo">
          Recipiente
          <select value={tipoRecipiente} onChange={(e) => setTipoRecipiente(e.target.value)}>
            <option value="TAMBOR">Tambor (200L / ~280kg)</option>
            <option value="BALDE">Balde (20L / ~25kg)</option>
            <option value="CAIXA">Caixa / Bloco (Cera)</option>
            <option value="OUTRO">Outro</option>
          </select>
        </label>
        <label className="campo">
          Quantidade de recipientes
          <input
            type="number"
            min="1"
            value={quantidadeRecipientes}
            onChange={(e) => setQuantidadeRecipientes(e.target.value)}
          />
        </label>
        <label className="campo">
          Peso líquido (kg)
          <input
            type="number"
            step="0.01"
            placeholder="Ex: 280.50"
            value={pesoLiquido}
            onChange={(e) => setPesoLiquido(e.target.value)}
            required
          />
        </label>
        <label className="campo">
          Data da entrega
          <input
            type="date"
            value={dataRecebimento}
            onChange={(e) => setDataRecebimento(e.target.value)}
          />
        </label>
        <label className="campo">
          Observações / qualidade do mel
          <input
            type="text"
            placeholder="Ex: Mel de Floração Silvestre, umidade OK"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </label>
        <button type="submit" className="botao botao--primario" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Registrar entrada de mel/cera'}
        </button>
      </form>

      <section className="cartao">
        <h3>Histórico de entradas registradas</h3>

        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Produtor</th>
                <th>Vínculo</th>
                <th>Produto</th>
                <th>Recipientes</th>
                <th>Peso Líquido (kg)</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan="7">Carregando recebimentos...</td>
                </tr>
              ) : recebimentos.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    Nenhum recebimento registrado. Use o formulário acima para registrar a
                    primeira entrada.
                  </td>
                </tr>
              ) : (
                recebimentos.map((r) => (
                  <tr key={r.id}>
                    <td>{formatarData(r.data_recebimento)}</td>
                    <td>{r.produtor?.nome || 'Produtor removido'}</td>
                    <td>{r.produtor?.tipo === 'ASSOCIADO' ? 'Associado' : 'Não Sócio'}</td>
                    <td>{r.produto}</td>
                    <td>
                      {r.quantidade_recipientes}x {r.tipo_recipiente}
                    </td>
                    <td>{r.peso_liquido_kg} kg</td>
                    <td>
                      <button
                        type="button"
                        className="botao botao--perigo"
                        onClick={() => handleExcluir(r.id)}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
