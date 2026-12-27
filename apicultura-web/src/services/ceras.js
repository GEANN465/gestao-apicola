import { supabase } from '../supabaseClient'

export async function listarTrocas() {
  const { data, error } = await supabase
    .from('troca_cera')
    .select('*, produtor(nome)')
    .order('id', { ascending: false })

  if (error) throw error
  return data || []
}

export async function trocarCera(produtorId, insumoId, pesoBrutoKg) {
  const { data, error } = await supabase.rpc('trocar_cera', {
    p_produtor_id: Number(produtorId),
    p_insumo_id: Number(insumoId),
    p_peso_bruto_kg: pesoBrutoKg,
  })

  if (error) throw error
  return data
}
