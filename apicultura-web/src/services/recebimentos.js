import { supabase } from '../supabaseClient'

export async function listarRecebimentos() {
  const { data, error } = await supabase
    .from('recebimento')
    .select('*, produtor(nome, tipo)')
    .order('id', { ascending: false })

  if (error) throw error
  return data || []
}

export async function listarEntregasEmAberto(produtorId) {
  const { data, error } = await supabase
    .from('recebimento')
    .select('*')
    .eq('produtor_id', produtorId)
    .eq('produto', 'MEL')
    .is('repasse_id', null)
    .order('data_recebimento', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw error
  return data || []
}

export async function cadastrarRecebimento(recebimento) {
  const { error } = await supabase.from('recebimento').insert([recebimento])
  if (error) throw error
}

export async function excluirRecebimento(id) {
  const { error } = await supabase.from('recebimento').delete().eq('id', id)
  if (error) throw error
}
