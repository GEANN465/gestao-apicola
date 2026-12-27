import { supabase } from '../supabaseClient'

export async function listarProdutores() {
  const { data, error } = await supabase
    .from('produtor')
    .select('*')
    .order('nome', { ascending: true })

  if (error) throw error
  return data || []
}

export async function cadastrarProdutor(produtor) {
  const { error } = await supabase.from('produtor').insert([produtor])
  if (error) throw error
}

export async function excluirProdutor(id) {
  const { error } = await supabase.from('produtor').delete().eq('id', id)
  if (error) throw error
}
