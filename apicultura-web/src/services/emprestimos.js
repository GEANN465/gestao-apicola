import { supabase } from '../supabaseClient'

export async function listarEmprestimos() {
  const { data, error } = await supabase
    .from('emprestimo_recipiente')
    .select('*, produtor(nome, tipo), insumo(nome, unidade_medida)')
    .order('id', { ascending: false })

  if (error) throw error
  return data || []
}

export async function listarPendenciasPorAssociado() {
  const emprestimos = await listarEmprestimos()
  const abertos = emprestimos.filter(
    (e) => Number(e.quantidade_devolvida) < Number(e.quantidade_emprestada),
  )
  const grupos = new Map()
  for (const e of abertos) {
    const chave = e.produtor_id
    if (!grupos.has(chave)) {
      grupos.set(chave, {
        produtorId: chave,
        nome: e.produtor?.nome || 'Sem nome',
        emprestimos: [],
      })
    }
    grupos.get(chave).emprestimos.push(e)
  }
  return [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export async function emprestarRecipiente(produtorId, insumoId, quantidade, observacao) {
  const { data, error } = await supabase.rpc('emprestar_recipiente', {
    p_produtor_id: Number(produtorId),
    p_insumo_id: Number(insumoId),
    p_quantidade: quantidade,
    p_observacao: observacao || null,
  })

  if (error) throw error
  return data
}

export async function devolverRecipiente(emprestimoId, quantidade, dataDevolucao, observacao) {
  const { data, error } = await supabase.rpc('devolver_recipiente', {
    p_emprestimo_id: Number(emprestimoId),
    p_quantidade: quantidade,
    p_data_devolucao: dataDevolucao || null,
    p_observacao: observacao || null,
  })

  if (error) throw error
  return data
}
