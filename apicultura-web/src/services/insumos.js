import { supabase } from '../supabaseClient'

export async function listarInsumos() {
  const { data, error } = await supabase
    .from('insumo')
    .select('*')
    .order('nome', { ascending: true })

  if (error) throw error
  return data || []
}

export async function cadastrarInsumo(insumo) {
  const { error } = await supabase.from('insumo').insert([insumo])
  if (error) throw error
}

export async function registrarMovimentacao(movimentacao) {
  const { error } = await supabase.from('movimentacao_insumo').insert([movimentacao])
  if (error) throw error
}

export async function atualizarSaldoInsumo(id, quantidadeEstoque) {
  const { error } = await supabase
    .from('insumo')
    .update({ quantidade_estoque: quantidadeEstoque })
    .eq('id', id)

  if (error) throw error
}

export async function excluirInsumo(id) {
  const { error } = await supabase.from('insumo').delete().eq('id', id)
  if (error) throw error
}
