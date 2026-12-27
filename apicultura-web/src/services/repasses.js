import { supabase } from '../supabaseClient'

export async function listarRepasses() {
  const { data, error } = await supabase
    .from('repasse_financeiro')
    .select('*, produtor(nome, tipo), recebimento(id, data_recebimento, peso_liquido_kg)')
    .order('id', { ascending: false })

  if (error) throw error
  return data || []
}

export async function criarRepasse(produtorId, precoKg) {
  const { data, error } = await supabase.rpc('criar_repasse', {
    p_produtor_id: Number(produtorId),
    p_preco_kg: precoKg,
  })

  if (error) throw error
  return data
}

export async function alterarStatusRepasse(id, status) {
  const { error } = await supabase
    .from('repasse_financeiro')
    .update({ status_pagamento: status })
    .eq('id', id)

  if (error) throw error
}

export async function excluirRepasse(id) {
  const { error } = await supabase.from('repasse_financeiro').delete().eq('id', id)
  if (error) throw error
}
