import { useEffect, useState } from 'react'
import { listarProdutores, cadastrarProdutor, excluirProdutor } from '../services/produtores'

export default function Produtores() {
  const [produtores, setProdutores] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [nome, setNome] = useState('')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [tipo, setTipo] = useState('ASSOCIADO')
  const [telefone, setTelefone] = useState('')
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState(null)

  const carregarProdutores = async () => {
    setCarregando(true)
    try {
      setProdutores(await listarProdutores())
    } catch (erro) {
      console.error('Erro ao carregar produtores:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os produtores. Tente novamente.' })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarProdutores()
  }, [])

  const termo = busca.trim().toLowerCase()
  const produtoresFiltrados = produtores.filter(
    (p) =>
      p.nome.toLowerCase().includes(termo) ||
      (p.cpf_cnpj && p.cpf_cnpj.toLowerCase().includes(termo)),
  )

  const handleSalvar = async (e) => {
    e.preventDefault()
    if (!nome.trim()) {
      setAviso({ tipo: 'erro', texto: 'Informe o nome do produtor.' })
      return
    }

    setSalvando(true)
    setAviso(null)
    try {
      await cadastrarProdutor({
        nome: nome.trim(),
        cpf_cnpj: cpfCnpj.trim(),
        tipo,
        telefone: telefone.trim(),
      })
      setNome('')
      setCpfCnpj('')
      setTipo('ASSOCIADO')
      setTelefone('')
      setAviso({ tipo: 'sucesso', texto: 'Produtor cadastrado com sucesso!' })
      await carregarProdutores()
    } catch (erro) {
      console.error('Erro ao cadastrar produtor:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível cadastrar o produtor. Tente novamente.' })
    } finally {
      setSalvando(false)
    }
  }

  const handleExcluir = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este produtor?')) return

    setAviso(null)
    try {
      await excluirProdutor(id)
      setProdutores((prev) => prev.filter((p) => p.id !== id))
      setAviso({ tipo: 'sucesso', texto: 'Produtor excluído com sucesso!' })
    } catch (erro) {
      console.error('Erro ao excluir produtor:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível excluir o produtor. Tente novamente.' })
    }
  }

  return (
    <div className="pagina">
      <h2>Produtores e associados</h2>

      {aviso && (
        <p className={`aviso aviso--${aviso.tipo}`} role="status">
          {aviso.texto}
        </p>
      )}

      <form className="cartao" onSubmit={handleSalvar}>
        <h3>Cadastrar novo produtor</h3>
        <label className="campo">
          Nome
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} required />
        </label>
        <label className="campo">
          CPF / CNPJ
          <input type="text" value={cpfCnpj} onChange={(e) => setCpfCnpj(e.target.value)} />
        </label>
        <label className="campo">
          Tipo de vínculo
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="ASSOCIADO">Associado à cooperativa</option>
            <option value="NAO_SOCIO">Não sócio (produtor externo)</option>
          </select>
        </label>
        <label className="campo">
          Telefone / contato
          <input type="text" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
        </label>
        <button type="submit" className="botao botao--primario" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar produtor'}
        </button>
      </form>

      <section className="cartao">
        <label className="campo">
          Buscar produtor
          <input
            type="search"
            placeholder="Nome ou CPF/CNPJ"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </label>

        <h3>Produtores cadastrados ({produtoresFiltrados.length})</h3>

        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>CPF/CNPJ</th>
                <th>Tipo</th>
                <th>Telefone</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan="5">Carregando produtores...</td>
                </tr>
              ) : produtoresFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="5">
                    {produtores.length === 0
                      ? 'Nenhum produtor cadastrado. Use o formulário acima para cadastrar o primeiro.'
                      : `Nenhum produtor encontrado para "${busca.trim()}".`}
                  </td>
                </tr>
              ) : (
                produtoresFiltrados.map((p) => (
                  <tr key={p.id}>
                    <td>{p.nome}</td>
                    <td>{p.cpf_cnpj || '-'}</td>
                    <td>{p.tipo === 'ASSOCIADO' ? 'Associado' : 'Não sócio'}</td>
                    <td>{p.telefone || '-'}</td>
                    <td>
                      <button
                        type="button"
                        className="botao botao--perigo"
                        onClick={() => handleExcluir(p.id)}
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
