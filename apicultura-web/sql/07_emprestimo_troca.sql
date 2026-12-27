-- Tarefa 07: empréstimo de balde/tambor e troca de cera.
-- Aplicar este arquivo no banco antes de usar a versão nova do app.
-- Não altera o schema.sql.
-- Rode o arquivo inteiro em uma transação (BEGIN ... COMMIT).

BEGIN;

-- 1. Empréstimo de balde / tambor para associados.
CREATE TABLE IF NOT EXISTS apicultura.emprestimo_recipiente (
  id BIGSERIAL PRIMARY KEY,
  produtor_id BIGINT NOT NULL REFERENCES apicultura.produtor(id),
  insumo_id BIGINT NOT NULL REFERENCES apicultura.insumo(id),
  quantidade_emprestada NUMERIC(10,2) NOT NULL,
  quantidade_devolvida NUMERIC(10,2) NOT NULL DEFAULT 0,
  data_emprestimo DATE NOT NULL DEFAULT CURRENT_DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CHECK (quantidade_emprestada > 0),
  CHECK (quantidade_devolvida >= 0),
  CHECK (quantidade_devolvida <= quantidade_emprestada)
);

-- Se a tabela já existir de uma tentativa anterior, garante as colunas usadas.
ALTER TABLE apicultura.emprestimo_recipiente
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE';
ALTER TABLE apicultura.emprestimo_recipiente
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- 2. Cada devolução, total ou parcial.
CREATE TABLE IF NOT EXISTS apicultura.devolucao_recipiente (
  id BIGSERIAL PRIMARY KEY,
  emprestimo_id BIGINT NOT NULL REFERENCES apicultura.emprestimo_recipiente(id),
  quantidade NUMERIC(10,2) NOT NULL,
  data_devolucao DATE NOT NULL DEFAULT CURRENT_DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CHECK (quantidade > 0)
);

-- 3. Troca de cera: 20% do peso bruto fica retido e o resto é entregue
--    em cera alveolada, 1 kg por 1 kg.
CREATE TABLE IF NOT EXISTS apicultura.troca_cera (
  id BIGSERIAL PRIMARY KEY,
  produtor_id BIGINT NOT NULL REFERENCES apicultura.produtor(id),
  insumo_id BIGINT NOT NULL REFERENCES apicultura.insumo(id),
  peso_bruto_kg NUMERIC(10,2) NOT NULL,
  percentual_retencao NUMERIC(5,2) NOT NULL DEFAULT 20.00,
  peso_retido_kg NUMERIC(10,2) NOT NULL,
  peso_entregue_kg NUMERIC(10,2) NOT NULL,
  data_troca DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CHECK (peso_bruto_kg > 0),
  CHECK (peso_retido_kg >= 0),
  CHECK (peso_entregue_kg > 0),
  CHECK (peso_retido_kg + peso_entregue_kg = peso_bruto_kg)
);

CREATE INDEX IF NOT EXISTS idx_emprestimo_recipiente_aberto
  ON apicultura.emprestimo_recipiente (produtor_id)
  WHERE quantidade_devolvida < quantidade_emprestada;

CREATE INDEX IF NOT EXISTS idx_devolucao_recipiente_emprestimo
  ON apicultura.devolucao_recipiente (emprestimo_id);

CREATE INDEX IF NOT EXISTS idx_troca_cera_produtor
  ON apicultura.troca_cera (produtor_id);

-- Empréstimo: só associado, material de EMBALAGEM com saldo suficiente.
-- Grava o empréstimo, a movimentação de saída e o novo saldo juntos.
CREATE OR REPLACE FUNCTION apicultura.emprestar_recipiente(
  p_produtor_id BIGINT,
  p_insumo_id BIGINT,
  p_quantidade NUMERIC,
  p_observacao TEXT DEFAULT NULL
)
RETURNS apicultura.emprestimo_recipiente
LANGUAGE plpgsql
AS $$
DECLARE
  v_tipo TEXT;
  v_insumo apicultura.insumo;
  v_emprestimo apicultura.emprestimo_recipiente;
BEGIN
  IF p_produtor_id IS NULL THEN
    RAISE EXCEPTION 'Selecione um associado.';
  END IF;
  IF p_insumo_id IS NULL THEN
    RAISE EXCEPTION 'Selecione o material.';
  END IF;

  SELECT UPPER(tipo) INTO v_tipo
    FROM apicultura.produtor
   WHERE id = p_produtor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produtor não encontrado.';
  END IF;
  IF v_tipo IS DISTINCT FROM 'ASSOCIADO' THEN
    RAISE EXCEPTION 'Empréstimo de balde e tambor é só para associados.';
  END IF;

  IF p_quantidade IS NULL OR ROUND(p_quantidade, 2) <= 0 THEN
    RAISE EXCEPTION 'Informe uma quantidade maior que zero.';
  END IF;
  IF p_quantidade <> ROUND(p_quantidade, 2) THEN
    RAISE EXCEPTION 'Informe a quantidade com até 2 casas decimais.';
  END IF;

  SELECT * INTO v_insumo
    FROM apicultura.insumo
   WHERE id = p_insumo_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Material não encontrado.';
  END IF;
  IF v_insumo.categoria IS DISTINCT FROM 'EMBALAGEM' THEN
    RAISE EXCEPTION 'Só baldes e tambores do catálogo podem ser emprestados.';
  END IF;
  IF v_insumo.quantidade_estoque < p_quantidade THEN
    RAISE EXCEPTION 'Não há estoque suficiente deste material.';
  END IF;

  INSERT INTO apicultura.emprestimo_recipiente
    (produtor_id, insumo_id, quantidade_emprestada, observacao, status)
  VALUES
    (p_produtor_id, p_insumo_id, p_quantidade, p_observacao, 'PENDENTE')
  RETURNING * INTO v_emprestimo;

  INSERT INTO apicultura.movimentacao_insumo
    (insumo_id, tipo_movimentacao, quantidade, observacao)
  VALUES
    (p_insumo_id, 'SAIDA', p_quantidade, 'Empréstimo para associado');

  UPDATE apicultura.insumo
     SET quantidade_estoque = quantidade_estoque - p_quantidade
   WHERE id = p_insumo_id;

  RETURN v_emprestimo;
END;
$$;

-- Devolução: total ou parcial, nunca maior do que falta devolver.
CREATE OR REPLACE FUNCTION apicultura.devolver_recipiente(
  p_emprestimo_id BIGINT,
  p_quantidade NUMERIC,
  p_data_devolucao DATE DEFAULT CURRENT_DATE,
  p_observacao TEXT DEFAULT NULL
)
RETURNS apicultura.devolucao_recipiente
LANGUAGE plpgsql
AS $$
DECLARE
  v_emprestimo apicultura.emprestimo_recipiente;
  v_aberto NUMERIC;
  v_devolucao apicultura.devolucao_recipiente;
BEGIN
  IF p_emprestimo_id IS NULL THEN
    RAISE EXCEPTION 'Empréstimo não encontrado.';
  END IF;

  SELECT * INTO v_emprestimo
    FROM apicultura.emprestimo_recipiente
   WHERE id = p_emprestimo_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empréstimo não encontrado.';
  END IF;

  IF p_quantidade IS NULL OR ROUND(p_quantidade, 2) <= 0 THEN
    RAISE EXCEPTION 'Informe uma quantidade maior que zero.';
  END IF;
  IF p_quantidade <> ROUND(p_quantidade, 2) THEN
    RAISE EXCEPTION 'Informe a quantidade com até 2 casas decimais.';
  END IF;

  v_aberto := v_emprestimo.quantidade_emprestada - v_emprestimo.quantidade_devolvida;
  IF p_quantidade > v_aberto THEN
    RAISE EXCEPTION 'Não é possível devolver mais do que falta devolver.';
  END IF;

  PERFORM 1
     FROM apicultura.insumo
    WHERE id = v_emprestimo.insumo_id
    FOR UPDATE;

  INSERT INTO apicultura.devolucao_recipiente
    (emprestimo_id, quantidade, data_devolucao, observacao)
  VALUES
    (p_emprestimo_id, p_quantidade, COALESCE(p_data_devolucao, CURRENT_DATE), p_observacao)
  RETURNING * INTO v_devolucao;

  UPDATE apicultura.emprestimo_recipiente
     SET quantidade_devolvida = quantidade_devolvida + p_quantidade,
         status = CASE
           WHEN quantidade_devolvida + p_quantidade >= quantidade_emprestada THEN 'DEVOLVIDO'
           ELSE 'PENDENTE'
         END
   WHERE id = p_emprestimo_id;

  INSERT INTO apicultura.movimentacao_insumo
    (insumo_id, tipo_movimentacao, quantidade, data_movimentacao, observacao)
  VALUES
    (v_emprestimo.insumo_id, 'ENTRADA', p_quantidade,
     COALESCE(p_data_devolucao, CURRENT_DATE), 'Devolução de empréstimo');

  UPDATE apicultura.insumo
     SET quantidade_estoque = quantidade_estoque + p_quantidade
   WHERE id = v_emprestimo.insumo_id;

  RETURN v_devolucao;
END;
$$;

-- Troca de cera: só associado, retém 20% do peso bruto e entrega o resto
-- em cera alveolada (1 kg por 1 kg). Bloqueia se faltar estoque.
CREATE OR REPLACE FUNCTION apicultura.trocar_cera(
  p_produtor_id BIGINT,
  p_insumo_id BIGINT,
  p_peso_bruto_kg NUMERIC,
  p_data_troca DATE DEFAULT CURRENT_DATE
)
RETURNS apicultura.troca_cera
LANGUAGE plpgsql
AS $$
DECLARE
  v_tipo TEXT;
  v_insumo apicultura.insumo;
  v_retido NUMERIC(10,2);
  v_entregue NUMERIC(10,2);
  v_troca apicultura.troca_cera;
BEGIN
  IF p_produtor_id IS NULL THEN
    RAISE EXCEPTION 'Selecione um associado.';
  END IF;

  SELECT UPPER(tipo) INTO v_tipo
    FROM apicultura.produtor
   WHERE id = p_produtor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produtor não encontrado.';
  END IF;
  IF v_tipo IS DISTINCT FROM 'ASSOCIADO' THEN
    RAISE EXCEPTION 'Troca de cera é só para associados.';
  END IF;

  IF p_peso_bruto_kg IS NULL OR ROUND(p_peso_bruto_kg, 2) <= 0 THEN
    RAISE EXCEPTION 'Informe um peso bruto maior que zero.';
  END IF;
  IF p_peso_bruto_kg <> ROUND(p_peso_bruto_kg, 2) THEN
    RAISE EXCEPTION 'Informe o peso com até 2 casas decimais.';
  END IF;

  v_retido := ROUND(p_peso_bruto_kg * 0.20, 2);
  v_entregue := ROUND(p_peso_bruto_kg - v_retido, 2);
  IF v_entregue <= 0 THEN
    RAISE EXCEPTION 'Peso insuficiente para a troca.';
  END IF;

  SELECT * INTO v_insumo
    FROM apicultura.insumo
   WHERE id = p_insumo_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cera alveolada não encontrada.';
  END IF;
  IF v_insumo.categoria IS DISTINCT FROM 'CERA'
     OR UPPER(COALESCE(v_insumo.unidade_medida, '')) IS DISTINCT FROM 'KG' THEN
    RAISE EXCEPTION 'Selecione um item de cera alveolada em quilos.';
  END IF;
  IF v_insumo.quantidade_estoque < v_entregue THEN
    RAISE EXCEPTION 'Não há cera alveolada suficiente em estoque.';
  END IF;

  INSERT INTO apicultura.troca_cera
    (produtor_id, insumo_id, peso_bruto_kg, percentual_retencao,
     peso_retido_kg, peso_entregue_kg, data_troca)
  VALUES
    (p_produtor_id, p_insumo_id, p_peso_bruto_kg, 20.00,
     v_retido, v_entregue, COALESCE(p_data_troca, CURRENT_DATE))
  RETURNING * INTO v_troca;

  INSERT INTO apicultura.movimentacao_insumo
    (insumo_id, tipo_movimentacao, quantidade, data_movimentacao, observacao)
  VALUES
    (p_insumo_id, 'SAIDA', v_entregue, COALESCE(p_data_troca, CURRENT_DATE),
     'Troca de cera alveolada');

  UPDATE apicultura.insumo
     SET quantidade_estoque = quantidade_estoque - v_entregue
   WHERE id = p_insumo_id;

  RETURN v_troca;
END;
$$;

GRANT SELECT, INSERT, UPDATE ON apicultura.emprestimo_recipiente TO anon, authenticated, service_role;
GRANT SELECT, INSERT ON apicultura.devolucao_recipiente TO anon, authenticated, service_role;
GRANT SELECT, INSERT ON apicultura.troca_cera TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA apicultura TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION apicultura.emprestar_recipiente(BIGINT, BIGINT, NUMERIC, TEXT)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION apicultura.devolver_recipiente(BIGINT, NUMERIC, DATE, TEXT)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION apicultura.trocar_cera(BIGINT, BIGINT, NUMERIC, DATE)
  TO anon, authenticated, service_role;

ALTER TABLE apicultura.emprestimo_recipiente DISABLE ROW LEVEL SECURITY;
ALTER TABLE apicultura.devolucao_recipiente DISABLE ROW LEVEL SECURITY;
ALTER TABLE apicultura.troca_cera DISABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Consulta de conferência (não altera dados; rode depois da migração).
-- Mostra os empréstimos com o saldo que ainda falta devolver.
--
-- SELECT e.id,
--        p.nome AS associado,
--        i.nome AS material,
--        e.quantidade_emprestada,
--        e.quantidade_devolvida,
--        e.quantidade_emprestada - e.quantidade_devolvida AS falta_devolver
--   FROM apicultura.emprestimo_recipiente e
--   JOIN apicultura.produtor p ON p.id = e.produtor_id
--   JOIN apicultura.insumo i ON i.id = e.insumo_id
--  ORDER BY p.nome, e.id;
--
-- SELECT t.id,
--        p.nome AS associado,
--        t.peso_bruto_kg,
--        t.percentual_retencao,
--        t.peso_retido_kg,
--        t.peso_entregue_kg,
--        t.data_troca
--   FROM apicultura.troca_cera t
--   JOIN apicultura.produtor p ON p.id = t.produtor_id
--  ORDER BY t.id DESC;
