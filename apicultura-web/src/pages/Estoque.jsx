import { useEffect, useState } from 'react'
import Botao from '../components/Botao'
import {
  listarInsumos,
  cadastrarInsumo,
  registrarMovimentacao,
  atualizarSaldoInsumo,
  excluirInsumo,
} from '../services/insumos'
import { listarProdutores } from '../services/produtores'
import {
  listarEmprestimos,
  emprestarRecipiente,
  devolverRecipiente,
} from '../services/emprestimos'
import { listarTrocas, trocarCera } from '../services/ceras'

function formatarKg(valor) {
  const numero = Number(valor)
  return Number.isFinite(numero) ? numero.toFixed(2) : '0.00'
}

function formatarData(data) {
  if (!data) return '-'
  const [ano, mes, dia] = String(data).slice(0, 10).split('-')
  if (!ano || !mes || !dia) return String(data)
  return `${dia}/${mes}/${ano}`
}

function faltaDevolver(emprestimo) {
  return Number(emprestimo.quantidade_emprestada) - Number(emprestimo.quantidade_devolvida)
}

export default function Estoque() {
  const [subAba, setSubAba] = useState('materiais')

  const [insumos, setInsumos] = useState([])
  const [produtores, setProdutores] = useState([])
  const [emprestimos, setEmprestimos] = useState([])
  const [trocas, setTrocas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [movimentando, setMovimentando] = useState(false)
  const [cadastrando, setCadastrando] = useState(false)
  const [emprestando, setEmprestando] = useState(false)
  const [devolvendo, setDevolvendo] = useState(false)
  const [trocando, setTrocando] = useState(false)

  const [insumoId, setInsumoId] = useState('')
  const [tipoMovimentacao, setTipoMovimentacao] = useState('ENTRADA')
  const [qtdMovimentacao, setQtdMovimentacao] = useState('')
  const [obsInsumo, setObsInsumo] = useState('')
  const [novoInsumoNome, setNovoInsumoNome] = useState('')
  const [novoInsumoCategoria, setNovoInsumoCategoria] = useState('EMBALAGEM')
  const [novoInsumoUnidade, setNovoInsumoUnidade] = useState('UN')

  const [empProdutorId, setEmpProdutorId] = useState('')
  const [empInsumoId, setEmpInsumoId] = useState('')
  const [empQuantidade, setEmpQuantidade] = useState('')
  const [empObs, setEmpObs] = useState('')
  const [devId, setDevId] = useState(null)
  const [devQuantidade, setDevQuantidade] = useState('')

  const [ceraProdutorId, setCeraProdutorId] = useState('')
  const [ceraInsumoId, setCeraInsumoId] = useState('')
  const [ceraPeso, setCeraPeso] = useState('')

  const [aviso, setAviso] = useState(null)

  const carregarDados = async () => {
    setCarregando(true)
    try {
      const [listaInsumos, listaProdutores] = await Promise.all([
        listarInsumos(),
        listarProdutores(),
      ])
      setInsumos(listaInsumos)
      setProdutores(listaProdutores)
    } catch (erro) {
      console.error('Erro ao carregar estoque:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível carregar o estoque. Tente novamente.' })
      setCarregando(false)
      return
    }

    await Promise.all([
      listarEmprestimos()
        .then(setEmprestimos)
        .catch((erro) => console.error('Erro ao carregar empréstimos:', erro)),
      listarTrocas()
        .then(setTrocas)
        .catch((erro) => console.error('Erro ao carregar trocas de cera:', erro)),
    ])
    setCarregando(false)
  }

  useEffect(() => {
    carregarDados()
  }, [])

  const recarregar = async () => {
    try {
      setInsumos(await listarInsumos())
    } catch (erro) {
      console.error('Erro ao atualizar insumos:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível atualizar os materiais. Tente novamente.' })
    }
    await Promise.all([
      listarEmprestimos()
        .then(setEmprestimos)
        .catch((erro) => console.error('Erro ao carregar empréstimos:', erro)),
      listarTrocas()
        .then(setTrocas)
        .catch((erro) => console.error('Erro ao carregar trocas de cera:', erro)),
    ])
  }

  const handleMovimentar = async (e) => {
    e.preventDefault()
    if (!insumoId) {
      setAviso({ tipo: 'erro', texto: 'Selecione o material!' })
      return
    }
    const qtd = parseFloat(qtdMovimentacao)
    if (!qtd || qtd <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe uma quantidade válida!' })
      return
    }

    const insumoSel = insumos.find((i) => i.id === parseInt(insumoId))
    if (!insumoSel) return

    let novoEstoque = insumoSel.quantidade_estoque
    if (tipoMovimentacao === 'ENTRADA') {
      novoEstoque += qtd
    } else {
      if (qtd > novoEstoque) {
        setAviso({ tipo: 'erro', texto: 'Quantidade maior que o estoque disponível!' })
        return
      }
      novoEstoque -= qtd
    }

    setMovimentando(true)
    setAviso(null)

    try {
      await registrarMovimentacao({
        insumo_id: insumoId,
        tipo_movimentacao: tipoMovimentacao,
        quantidade: qtd,
        observacao: obsInsumo,
      })
    } catch (erro) {
      console.error('Erro ao registrar movimentação:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível registrar a movimentação. Tente novamente.' })
      setMovimentando(false)
      return
    }

    try {
      await atualizarSaldoInsumo(insumoId, novoEstoque)
    } catch (erro) {
      console.error('Erro ao atualizar saldo:', erro)
      setAviso({
        tipo: 'erro',
        texto: 'A movimentação foi registrada, mas o saldo não foi atualizado. Avise o responsável.',
      })
      setMovimentando(false)
      return
    }

    setQtdMovimentacao('')
    setObsInsumo('')
    setAviso({ tipo: 'sucesso', texto: 'Movimentação registrada!' })
    setMovimentando(false)
    await recarregar()
  }

  const handleCriar = async (e) => {
    e.preventDefault()
    if (!novoInsumoNome.trim()) {
      setAviso({ tipo: 'erro', texto: 'Informe o nome do material!' })
      return
    }

    setCadastrando(true)
    setAviso(null)
    try {
      await cadastrarInsumo({
        nome: novoInsumoNome.trim(),
        categoria: novoInsumoCategoria,
        unidade_medida: novoInsumoUnidade,
        quantidade_estoque: 0,
      })
      setNovoInsumoNome('')
      setAviso({ tipo: 'sucesso', texto: 'Material cadastrado no catálogo!' })
      await recarregar()
    } catch (erro) {
      console.error('Erro ao cadastrar material:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível cadastrar o material. Tente novamente.' })
    } finally {
      setCadastrando(false)
    }
  }

  const handleExcluir = async (id) => {
    const confirmacao = window.confirm(
      'Tem certeza que deseja excluir este material do estoque? O histórico de movimentações deste material também será apagado.',
    )
    if (!confirmacao) return

    setAviso(null)
    try {
      await excluirInsumo(id)
      setInsumos((prev) => prev.filter((i) => i.id !== id))
      setAviso({ tipo: 'sucesso', texto: 'Material excluído do catálogo com sucesso!' })
    } catch (erro) {
      console.error('Erro ao excluir material:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível excluir o material. Tente novamente.' })
    }
  }

  const handleEmprestar = async (e) => {
    e.preventDefault()
    if (!empProdutorId) {
      setAviso({ tipo: 'erro', texto: 'Selecione um associado!' })
      return
    }
    if (!empInsumoId) {
      setAviso({ tipo: 'erro', texto: 'Selecione o balde ou tambor!' })
      return
    }
    const qtd = parseFloat(empQuantidade)
    if (!Number.isFinite(qtd) || qtd <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe uma quantidade maior que zero.' })
      return
    }

    setEmprestando(true)
    setAviso(null)
    try {
      await emprestarRecipiente(empProdutorId, empInsumoId, qtd, empObs)
      setEmpProdutorId('')
      setEmpInsumoId('')
      setEmpQuantidade('')
      setEmpObs('')
      setAviso({ tipo: 'sucesso', texto: 'Empréstimo registrado e estoque atualizado!' })
      await recarregar()
    } catch (erro) {
      console.error('Erro ao registrar empréstimo:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível registrar o empréstimo. Verifique o saldo e tente novamente.' })
    } finally {
      setEmprestando(false)
    }
  }

  const handleDevolver = async (emprestimo) => {
    const qtd = parseFloat(devQuantidade)
    if (!Number.isFinite(qtd) || qtd <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe uma quantidade maior que zero.' })
      return
    }
    const falta = faltaDevolver(emprestimo)
    if (qtd > falta) {
      setAviso({ tipo: 'erro', texto: 'Não é possível devolver mais do que falta devolver.' })
      return
    }

    setDevolvendo(true)
    setAviso(null)
    try {
      await devolverRecipiente(emprestimo.id, qtd)
      setDevId(null)
      setDevQuantidade('')
      setAviso({ tipo: 'sucesso', texto: 'Devolução registrada!' })
      await recarregar()
    } catch (erro) {
      console.error('Erro ao registrar devolução:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível registrar a devolução. Tente novamente.' })
    } finally {
      setDevolvendo(false)
    }
  }

  const handleTrocarCera = async (e) => {
    e.preventDefault()
    if (!ceraProdutorId) {
      setAviso({ tipo: 'erro', texto: 'Selecione um associado!' })
      return
    }
    if (!ceraInsumoId) {
      setAviso({ tipo: 'erro', texto: 'Selecione a cera alveolada!' })
      return
    }
    const peso = parseFloat(ceraPeso)
    if (!Number.isFinite(peso) || peso <= 0) {
      setAviso({ tipo: 'erro', texto: 'Informe um peso bruto maior que zero.' })
      return
    }

    setTrocando(true)
    setAviso(null)
    try {
      await trocarCera(ceraProdutorId, ceraInsumoId, peso)
      setCeraProdutorId('')
      setCeraInsumoId('')
      setCeraPeso('')
      setAviso({ tipo: 'sucesso', texto: 'Troca de cera registrada e estoque atualizado!' })
      await recarregar()
    } catch (erro) {
      console.error('Erro ao registrar troca de cera:', erro)
      setAviso({ tipo: 'erro', texto: 'Não foi possível registrar a troca. Verifique o estoque e tente novamente.' })
    } finally {
      setTrocando(false)
    }
  }

  const associados = produtores.filter(
    (p) => String(p.tipo || '').toUpperCase() === 'ASSOCIADO',
  )
  const recipientes = insumos.filter((i) => i.categoria === 'EMBALAGEM')
  const ceras = insumos.filter(
    (i) => i.categoria === 'CERA' && String(i.unidade_medida || '').toUpperCase() === 'KG',
  )

  const pendencias = emprestimos.filter((e) => faltaDevolver(e) > 0)
  const pendenciasPorAssociado = []
  const mapaPendencias = new Map()
  for (const e of pendencias) {
    if (!mapaPendencias.has(e.produtor_id)) {
      const grupo = {
        produtorId: e.produtor_id,
        nome: e.produtor?.nome || 'Sem nome',
        emprestimos: [],
      }
      mapaPendencias.set(e.produtor_id, grupo)
      pendenciasPorAssociado.push(grupo)
    }
    mapaPendencias.get(e.produtor_id).emprestimos.push(e)
  }
  pendenciasPorAssociado.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const pesoBruto = parseFloat(ceraPeso)
  const pesoRetidoPreview = Number.isFinite(pesoBruto) && pesoBruto > 0
    ? Math.round(pesoBruto * 20) / 100
    : 0
  const pesoEntreguePreview = Number.isFinite(pesoBruto) && pesoBruto > 0
    ? Math.round((pesoBruto - pesoRetidoPreview) * 100) / 100
    : 0

  return (
    <div className="pagina">
      <h2>Gestão de insumos e materiais</h2>

      <nav className="navegacao" aria-label="Seções do estoque">
        <Botao
          variante={subAba === 'materiais' ? 'primario' : 'secundario'}
          aria-current={subAba === 'materiais' ? 'page' : undefined}
          onClick={() => setSubAba('materiais')}
        >
          Materiais
        </Botao>
        <Botao
          variante={subAba === 'emprestimos' ? 'primario' : 'secundario'}
          aria-current={subAba === 'emprestimos' ? 'page' : undefined}
          onClick={() => setSubAba('emprestimos')}
        >
          Empréstimos
        </Botao>
        <Botao
          variante={subAba === 'cera' ? 'primario' : 'secundario'}
          aria-current={subAba === 'cera' ? 'page' : undefined}
          onClick={() => setSubAba('cera')}
        >
          Troca de cera
        </Botao>
      </nav>

      {aviso && (
        <p className={`aviso aviso--${aviso.tipo}`} role="status">
          {aviso.texto}
        </p>
      )}

      {subAba === 'materiais' && (
        <>
          <form className="cartao" onSubmit={handleMovimentar}>
            <h3>Lançar entrada ou saída</h3>
            <label className="campo">
              Material / insumo
              <select value={insumoId} onChange={(e) => setInsumoId(e.target.value)} required>
                <option value="">Selecione o material</option>
                {insumos.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome} (Atual: {i.quantidade_estoque} {i.unidade_medida})
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              Tipo de operação
              <select value={tipoMovimentacao} onChange={(e) => setTipoMovimentacao(e.target.value)}>
                <option value="ENTRADA">Entrada (comprar / receber)</option>
                <option value="SAIDA">Saída (uso no envase / fornecer)</option>
              </select>
            </label>
            <label className="campo">
              Quantidade
              <input
                type="number"
                step="0.01"
                value={qtdMovimentacao}
                onChange={(e) => setQtdMovimentacao(e.target.value)}
                placeholder="Ex: 50"
                required
              />
            </label>
            <label className="campo">
              Observação
              <input
                type="text"
                value={obsInsumo}
                onChange={(e) => setObsInsumo(e.target.value)}
                placeholder="Ex: Lote 04/2026"
              />
            </label>
            <button type="submit" className="botao botao--primario" disabled={movimentando}>
              {movimentando ? 'Salvando...' : 'Registrar operação'}
            </button>
          </form>

          <form className="cartao" onSubmit={handleCriar}>
            <h3>Cadastrar novo tipo de material</h3>
            <label className="campo">
              Nome do material
              <input
                type="text"
                value={novoInsumoNome}
                onChange={(e) => setNovoInsumoNome(e.target.value)}
                placeholder="Ex: Fita Lacre"
                required
              />
            </label>
            <label className="campo">
              Categoria
              <select value={novoInsumoCategoria} onChange={(e) => setNovoInsumoCategoria(e.target.value)}>
                <option value="EMBALAGEM">Embalagem (frascos / baldes)</option>
                <option value="ROTULO">Rótulos / etiquetas</option>
                <option value="CERA">Cera alveolada</option>
                <option value="OUTRO">Outros insumos</option>
              </select>
            </label>
            <label className="campo">
              Unidade de medida
              <select value={novoInsumoUnidade} onChange={(e) => setNovoInsumoUnidade(e.target.value)}>
                <option value="UN">Unidades (UN)</option>
                <option value="KG">Quilogramas (KG)</option>
                <option value="CX">Caixas (CX)</option>
              </select>
            </label>
            <button type="submit" className="botao botao--primario" disabled={cadastrando}>
              {cadastrando ? 'Salvando...' : 'Adicionar ao catálogo'}
            </button>
          </form>

          <section className="cartao">
            <h3>Saldo atual do estoque de insumos</h3>

            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Material / Insumo</th>
                    <th>Categoria</th>
                    <th>Saldo em Estoque</th>
                    <th>Unidade</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {carregando ? (
                    <tr>
                      <td colSpan="5">Carregando insumos...</td>
                    </tr>
                  ) : insumos.length === 0 ? (
                    <tr>
                      <td colSpan="5">
                        Nenhum material cadastrado. Use o formulário acima para cadastrar o
                        primeiro.
                      </td>
                    </tr>
                  ) : (
                    insumos.map((i) => {
                      const estoqueBaixo = Number(i.quantidade_estoque) < 50
                      return (
                        <tr key={i.id}>
                          <td>{i.nome}</td>
                          <td>{i.categoria}</td>
                          <td>
                            <span className={estoqueBaixo ? 'estoque-baixo' : 'estoque-normal'}>
                              {i.quantidade_estoque}
                              {estoqueBaixo && ' Estoque baixo'}
                            </span>
                          </td>
                          <td>{i.unidade_medida}</td>
                          <td>
                            <button
                              type="button"
                              className="botao botao--perigo"
                              onClick={() => handleExcluir(i.id)}
                            >
                              Excluir
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subAba === 'emprestimos' && (
        <>
          <form className="cartao" onSubmit={handleEmprestar}>
            <h3>Empréstimo de balde ou tambor</h3>
            <p>Só associados podem retirar baldes e tambores emprestados.</p>
            <label className="campo">
              Associado
              <select
                value={empProdutorId}
                onChange={(e) => setEmpProdutorId(e.target.value)}
                required
              >
                <option value="">Selecione o associado</option>
                {associados.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            {associados.length === 0 && (
              <p>Nenhum associado cadastrado. Cadastre o associado em Produtores.</p>
            )}
            <label className="campo">
              Balde ou tambor
              <select
                value={empInsumoId}
                onChange={(e) => setEmpInsumoId(e.target.value)}
                required
              >
                <option value="">Selecione o material</option>
                {recipientes.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome} (Atual: {i.quantidade_estoque} {i.unidade_medida})
                  </option>
                ))}
              </select>
            </label>
            {recipientes.length === 0 && (
              <p>
                Nenhum balde ou tambor no catálogo. Cadastre um material na categoria Embalagem.
              </p>
            )}
            <label className="campo">
              Quantidade emprestada
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={empQuantidade}
                onChange={(e) => setEmpQuantidade(e.target.value)}
                placeholder="Ex: 10"
                required
              />
            </label>
            <label className="campo">
              Observação
              <input
                type="text"
                value={empObs}
                onChange={(e) => setEmpObs(e.target.value)}
                placeholder="Ex: Retirado na entrega do mel"
              />
            </label>
            <button
              type="submit"
              className="botao botao--primario"
              disabled={emprestando || recipientes.length === 0 || associados.length === 0}
            >
              {emprestando ? 'Salvando...' : 'Registrar empréstimo'}
            </button>
          </form>

          <section className="cartao">
            <h3>Pendências por associado</h3>
            {carregando ? (
              <p>Carregando empréstimos...</p>
            ) : pendenciasPorAssociado.length === 0 ? (
              <p>
                Nenhum balde ou tambor em aberto. Use o formulário acima para registrar um
                empréstimo.
              </p>
            ) : (
              pendenciasPorAssociado.map((grupo) => (
                <div key={grupo.produtorId}>
                  <h4>{grupo.nome}</h4>
                  <div className="tabela-rolagem">
                    <table>
                      <thead>
                        <tr>
                          <th>Material</th>
                          <th>Data</th>
                          <th>Emprestado</th>
                          <th>Devolvido</th>
                          <th>Falta devolver</th>
                          <th>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grupo.emprestimos.map((emp) => (
                          <tr key={emp.id}>
                            <td>{emp.insumo?.nome || 'Material'}</td>
                            <td>{formatarData(emp.data_emprestimo)}</td>
                            <td>
                              {formatarKg(emp.quantidade_emprestada)}{' '}
                              {emp.insumo?.unidade_medida || ''}
                            </td>
                            <td>{formatarKg(emp.quantidade_devolvida)}</td>
                            <td>
                              <strong>
                                {formatarKg(faltaDevolver(emp))}{' '}
                                {emp.insumo?.unidade_medida || ''}
                              </strong>
                            </td>
                            <td>
                              {devId === emp.id ? (
                                <div className="acoes">
                                  <label className="campo">
                                    Quantidade devolvida
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0.01"
                                      max={faltaDevolver(emp)}
                                      value={devQuantidade}
                                      onChange={(e) => setDevQuantidade(e.target.value)}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    className="botao botao--primario"
                                    disabled={devolvendo}
                                    onClick={() => handleDevolver(emp)}
                                  >
                                    {devolvendo ? 'Salvando...' : 'Confirmar devolução'}
                                  </button>
                                  <button
                                    type="button"
                                    className="botao botao--secundario"
                                    onClick={() => {
                                      setDevId(null)
                                      setDevQuantidade('')
                                    }}
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="botao botao--secundario"
                                  onClick={() => {
                                    setDevId(emp.id)
                                    setDevQuantidade(String(faltaDevolver(emp)))
                                  }}
                                >
                                  Registrar devolução
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="cartao">
            <h3>Últimos empréstimos</h3>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Associado</th>
                    <th>Material</th>
                    <th>Emprestado</th>
                    <th>Devolvido</th>
                  </tr>
                </thead>
                <tbody>
                  {carregando ? (
                    <tr>
                      <td colSpan="5">Carregando empréstimos...</td>
                    </tr>
                  ) : emprestimos.length === 0 ? (
                    <tr>
                      <td colSpan="5">
                        Nenhum empréstimo registrado. Use o formulário acima para registrar o
                        primeiro.
                      </td>
                    </tr>
                  ) : (
                    emprestimos.map((emp) => (
                      <tr key={emp.id}>
                        <td>{formatarData(emp.data_emprestimo)}</td>
                        <td>{emp.produtor?.nome || 'Sem nome'}</td>
                        <td>{emp.insumo?.nome || 'Material'}</td>
                        <td>{formatarKg(emp.quantidade_emprestada)}</td>
                        <td>{formatarKg(emp.quantidade_devolvida)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subAba === 'cera' && (
        <>
          <form className="cartao" onSubmit={handleTrocarCera}>
            <h3>Troca de cera</h3>
            <p>
              Só associados podem trocar cera. A cooperativa retém 20% do peso bruto e entrega
              o restante em cera alveolada, 1 kg por 1 kg.
            </p>
            <label className="campo">
              Associado
              <select
                value={ceraProdutorId}
                onChange={(e) => setCeraProdutorId(e.target.value)}
                required
              >
                <option value="">Selecione o associado</option>
                {associados.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            {associados.length === 0 && (
              <p>Nenhum associado cadastrado. Cadastre o associado em Produtores.</p>
            )}
            <label className="campo">
              Cera alveolada
              <select
                value={ceraInsumoId}
                onChange={(e) => setCeraInsumoId(e.target.value)}
                required
              >
                <option value="">Selecione a cera alveolada</option>
                {ceras.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome} (Atual: {i.quantidade_estoque} {i.unidade_medida})
                  </option>
                ))}
              </select>
            </label>
            {ceras.length === 0 && (
              <p>
                Nenhuma cera alveolada em quilos no catálogo. Cadastre um material na categoria
                Cera alveolada, unidade Quilogramas.
              </p>
            )}
            <label className="campo">
              Peso bruto trazido (kg)
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={ceraPeso}
                onChange={(e) => setCeraPeso(e.target.value)}
                placeholder="Ex: 10.00"
                required
              />
            </label>
            <p>
              <strong>Retido (20%): {formatarKg(pesoRetidoPreview)} kg</strong>
            </p>
            <p>
              <strong>Entregue em cera alveolada: {formatarKg(pesoEntreguePreview)} kg</strong>
            </p>
            <button
              type="submit"
              className="botao botao--primario"
              disabled={trocando || ceras.length === 0 || associados.length === 0}
            >
              {trocando ? 'Salvando...' : 'Registrar troca'}
            </button>
          </form>

          <section className="cartao">
            <h3>Histórico de trocas de cera</h3>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Associado</th>
                    <th>Peso bruto (kg)</th>
                    <th>Peso retido (kg)</th>
                    <th>Peso entregue (kg)</th>
                    <th>Percentual retido</th>
                  </tr>
                </thead>
                <tbody>
                  {carregando ? (
                    <tr>
                      <td colSpan="6">Carregando trocas...</td>
                    </tr>
                  ) : trocas.length === 0 ? (
                    <tr>
                      <td colSpan="6">
                        Nenhuma troca registrada. Use o formulário acima para registrar a
                        primeira.
                      </td>
                    </tr>
                  ) : (
                    trocas.map((t) => (
                      <tr key={t.id}>
                        <td>{formatarData(t.data_troca)}</td>
                        <td>{t.produtor?.nome || 'Sem nome'}</td>
                        <td>{formatarKg(t.peso_bruto_kg)}</td>
                        <td>{formatarKg(t.peso_retido_kg)}</td>
                        <td>{formatarKg(t.peso_entregue_kg)}</td>
                        <td>{Number(t.percentual_retencao).toFixed(2)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
