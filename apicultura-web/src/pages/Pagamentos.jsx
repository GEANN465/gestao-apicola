import { useEffect, useRef, useState } from 'react'
import { listarProdutores } from '../services/produtores'
import { listarEntregasEmAberto } from '../services/recebimentos'
import {
  listarRepasses,
  criarRepasse,
  alterarStatusRepasse,
  excluirRepasse,
} from '../services/repasses'

const formatoReais = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

function formatarReais(valor) {
  const numero = parseFloat(valor)
  return formatoReais.format(Number.isFinite(numero) ? numero : 0)
}

function formatarData(data) {
  if (!data) return '-'
  const [ano, mes, dia] = String(data).slice(0, 10).split('-')
  if (!ano || !mes || !dia) return String(data)
  return `${dia}/${mes}/${ano}`
}

export default function Pagamentos() {
  const [repasses, setRepasses] = useState([])
  const [produtores, setProdutores] = useState([])
  const [entregasEmAberto, setEntregasEmAberto] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [carregandoEntregas, setCarregandoEntregas] = useState(false)
  const [gerando, setGerando] = useState(false)

  const [produtorFinId, setProdutorFinId] = useState('')
  const [precoKg, setPrecoKg] = useState('15.00')
  const [totalKgProdutor, setTotalKgProdutor] = useState(0)
  const [buscaFinanceiro, setBuscaFinanceiro] = useState('')
  const [aviso, setAviso] = useState(null)

  const produtorSelecionadoRef = useRef('')

  const carregarDados = async () => {
    setCarregando(true)
    try {
      const [listaRepasses, listaProdutores] = await Promise.all([
        listarRepasses(),
        listarProdutores(),
      ])
      setRepasses(listaRepasses)
      setProdutores(listaProdutores)
    } catch (erro) {
      console.error('Erro ao carregar dados de pagamentos:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os dados. Tente novamente.' })
    } finally {
      setCarregando(false)
    }
  }

  const carregarRepasses = async () => {
    try {
      setRepasses(await listarRepasses())
    } catch (erro) {
      console.error('Erro ao carregar repasses:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os repasses. Tente novamente.' })
    }
  }

  const carregarEntregas = async (produtorId) => {
    setCarregandoEntregas(true)
    try {
      const lista = await listarEntregasEmAberto(produtorId)
      if (produtorSelecionadoRef.current !== produtorId) return
      setEntregasEmAberto(lista)
      setTotalKgProdutor(
        lista.reduce((acc, r) => acc + parseFloat(r.peso_liquido_kg || 0), 0),
      )
    } catch (erro) {
      if (produtorSelecionadoRef.current !== produtorId) return
      console.error('Erro ao carregar entregas em aberto:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar as entregas. Tente novamente.' })
    } finally {
      if (produtorSelecionadoRef.current === produtorId) setCarregandoEntregas(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [])

  const handleSelecionarProdutorFin = (id) => {
    produtorSelecionadoRef.current = id
    setProdutorFinId(id)
    setEntregasEmAberto([])
    setTotalKgProdutor(0)
    if (!id) {
      setCarregandoEntregas(false)
      return
    }
    carregarEntregas(id)
  }

  const handleGerarRepasse = async (e) => {
    e.preventDefault()
    if (!produtorFinId) {
      setAviso({ tipo: 'erro', texto: 'Selecione um produtor!' })
      return
    }
    if (totalKgProdutor <= 0) {
      setAviso({
        tipo: 'erro',
        texto: 'Este produtor não possui entregas de mel em aberto!',
      })
      return
    }

    const preco = parseFloat(precoKg)
    if (!precoKg || !Number.isFinite(preco) || preco <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe um preço por kg maior que zero.' })
      return
    }

    setGerando(true)
    setAviso(null)
    try {
      await criarRepasse(produtorFinId, preco)
      produtorSelecionadoRef.current = ''
      setProdutorFinId('')
      setTotalKgProdutor(0)
      setEntregasEmAberto([])
      setAviso({ tipo: 'sucesso', texto: 'Acerto financeiro gerado com sucesso!' })
      await carregarRepasses()
    } catch (erro) {
      console.error('Erro ao gerar repasse:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível gerar o acerto. Tente novamente.' })
    } finally {
      setGerando(false)
    }
  }

  const handleMarcarComoPago = async (rep) => {
    if (rep.status_pagamento === 'PAGO') return
    const pergunta =
      'Tem certeza que deseja marcar este repasse como pago? Depois de marcado como pago, não dá para desfazer.'
    if (!window.confirm(pergunta)) return

    setAviso(null)
    try {
      await alterarStatusRepasse(rep.id, 'PAGO')
      setRepasses((prev) =>
        prev.map((item) =>
          item.id === rep.id ? { ...item, status_pagamento: 'PAGO' } : item,
        ),
      )
      setAviso({ tipo: 'sucesso', texto: 'Repasse marcado como pago!' })
    } catch (erro) {
      console.error('Erro ao atualizar status do repasse:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível atualizar o status do repasse. Tente novamente.' })
    }
  }

  const handleExcluir = async (rep) => {
    if (rep.status_pagamento === 'PAGO') {
      setAviso({ tipo: 'erro', texto: 'Repasses pagos não podem ser excluídos.' })
      return
    }
    if (!window.confirm('Tem certeza que deseja excluir este registro de repasse?')) return

    setAviso(null)
    try {
      await excluirRepasse(rep.id)
      setRepasses((prev) => prev.filter((item) => item.id !== rep.id))
      setAviso({ tipo: 'sucesso', texto: 'Repasse financeiro excluído com sucesso!' })
    } catch (erro) {
      console.error('Erro ao excluir repasse:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível excluir o repasse. Tente novamente.' })
    }
  }

  const repassesFiltrados = repasses.filter((rep) => {
    const nomeProdutor = rep.produtor?.nome || ''
    return nomeProdutor.toLowerCase().includes(buscaFinanceiro.toLowerCase())
  })

  return (
    <div className="pagina">
      <h2>Repasses e acertos financeiros</h2>

      {aviso && (
        <p className={`aviso aviso--${aviso.tipo}`} role="status">
          {aviso.texto}
        </p>
      )}

      <form className="cartao" onSubmit={handleGerarRepasse}>
        <h3>Calcular e registrar acerto</h3>
        <label className="campo">
          Produtor / apicultor
          <select
            value={produtorFinId}
            onChange={(e) => handleSelecionarProdutorFin(e.target.value)}
            required
          >
            <option value="">Selecione o produtor</option>
            {produtores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} ({p.tipo})
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Total de mel em aberto (kg)
          <input type="text" value={totalKgProdutor + ' kg'} disabled />
        </label>

        {produtorFinId && (
          <div>
            <p>
              <strong>Entregas em aberto ({entregasEmAberto.length})</strong>
            </p>
            {carregandoEntregas ? (
              <p>Carregando entregas...</p>
            ) : entregasEmAberto.length === 0 ? (
              <p>Nenhuma entrega de mel em aberto para este produtor.</p>
            ) : (
              <ul>
                {entregasEmAberto.map((r) => (
                  <li key={r.id}>
                    {formatarData(r.data_recebimento)} — {r.peso_liquido_kg} kg
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <label className="campo">
          Preço pago por kg (R$)
          <input
            type="number"
            step="0.50"
            min="0.01"
            value={precoKg}
            onChange={(e) => setPrecoKg(e.target.value)}
            required
          />
        </label>
        <p>
          <strong>
            Valor total a pagar:{' '}
            {formatarReais(totalKgProdutor * (parseFloat(precoKg) || 0))}
          </strong>
        </p>
        <button
          type="submit"
          className="botao botao--primario"
          disabled={gerando || carregandoEntregas}
        >
          {gerando ? 'Salvando...' : 'Gerar acerto financeiro'}
        </button>
      </form>

      <section className="cartao">
        <h3>Histórico de acertos financeiros</h3>

        <label className="campo">
          Buscar por produtor
          <input
            type="search"
            value={buscaFinanceiro}
            onChange={(e) => setBuscaFinanceiro(e.target.value)}
            placeholder="Nome do produtor"
          />
        </label>

        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Produtor</th>
                <th>Total kg Mel</th>
                <th>Preço/kg</th>
                <th>Valor Total (R$)</th>
                <th>Entregas</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan="8">Carregando acertos financeiros...</td>
                </tr>
              ) : repasses.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    Nenhum acerto financeiro registrado. Use o formulário acima para gerar o
                    primeiro.
                  </td>
                </tr>
              ) : repassesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    Nenhum acerto encontrado para &quot;{buscaFinanceiro}&quot;.
                  </td>
                </tr>
              ) : (
                repassesFiltrados.map((rep) => {
                  const pago = rep.status_pagamento === 'PAGO'
                  return (
                    <tr key={rep.id}>
                      <td>{formatarData(rep.data_acerto)}</td>
                      <td>{rep.produtor?.nome || 'Desconhecido'}</td>
                      <td>{rep.total_kg_mel} kg</td>
                      <td>{formatarReais(rep.preco_por_kg)}</td>
                      <td>{formatarReais(rep.valor_total)}</td>
                      <td>{rep.recebimento?.length || 0}</td>
                      <td>{pago ? 'Pago' : 'Pendente'}</td>
                      <td>
                        <div className="acoes">
                          {!pago && (
                            <>
                              <button
                                type="button"
                                className="botao botao--secundario"
                                onClick={() => handleMarcarComoPago(rep)}
                              >
                                Marcar como pago
                              </button>
                              <button
                                type="button"
                                className="botao botao--perigo"
                                onClick={() => handleExcluir(rep)}
                              >
                                Excluir
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
