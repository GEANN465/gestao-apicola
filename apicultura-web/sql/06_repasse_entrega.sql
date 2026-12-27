-- Tarefa 06: liga cada entrega de mel ao repasse que a pagou.
-- Aplicar este arquivo no banco antes de usar a versão nova do app.
-- Não altera o schema.sql.
-- Rode o arquivo inteiro em uma transação (BEGIN ... COMMIT).

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'apicultura'
       AND table_name = 'recebimento'
       AND column_name = 'repasse_id'
  ) THEN
    ALTER TABLE apicultura.recebimento
      ADD COLUMN repasse_id BIGINT
        REFERENCES apicultura.repasse_financeiro(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_recebimento_em_aberto
  ON apicultura.recebimento (produtor_id)
  WHERE produto = 'MEL' AND repasse_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_recebimento_repasse
  ON apicultura.recebimento (repasse_id)
  WHERE repasse_id IS NOT NULL;

CREATE OR REPLACE FUNCTION apicultura.criar_repasse(
  p_produtor_id BIGINT,
  p_preco_kg NUMERIC
)
RETURNS apicultura.repasse_financeiro
LANGUAGE plpgsql
AS $$
DECLARE
  v_ids BIGINT[];
  v_total NUMERIC;
  v_preco NUMERIC(12,2);
  v_valor NUMERIC(12,2);
  v_repasse apicultura.repasse_financeiro;
BEGIN
  IF p_produtor_id IS NULL THEN
    RAISE EXCEPTION 'Selecione um produtor.';
  END IF;

  v_preco := ROUND(p_preco_kg, 2);
  IF p_preco_kg IS NULL OR v_preco IS NULL OR v_preco <= 0 THEN
    RAISE EXCEPTION 'Informe um preço por kg maior que zero.';
  END IF;

  -- Trava o produtor para que dois cliques ao mesmo tempo não criem
  -- dois repasses para as mesmas entregas.
  PERFORM 1
     FROM apicultura.produtor
    WHERE id = p_produtor_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produtor não encontrado.';
  END IF;

  SELECT ROUND(COALESCE(SUM(peso_liquido_kg), 0), 2), ARRAY_AGG(id)
    INTO v_total, v_ids
    FROM (
      SELECT id, peso_liquido_kg
        FROM apicultura.recebimento
       WHERE produtor_id = p_produtor_id
         AND produto = 'MEL'
         AND repasse_id IS NULL
       ORDER BY id
       FOR UPDATE
    ) abertas;

  IF v_ids IS NULL OR v_total <= 0 THEN
    RAISE EXCEPTION 'Este produtor não possui entregas de mel em aberto.';
  END IF;

  v_valor := ROUND(v_total * v_preco, 2);

  INSERT INTO apicultura.repasse_financeiro
    (produtor_id, total_kg_mel, preco_por_kg, valor_total, status_pagamento)
  VALUES
    (p_produtor_id, v_total, v_preco, v_valor, 'PENDENTE')
  RETURNING * INTO v_repasse;

  UPDATE apicultura.recebimento
     SET repasse_id = v_repasse.id
   WHERE id = ANY(v_ids);

  RETURN v_repasse;
END;
$$;

CREATE OR REPLACE FUNCTION apicultura.proteger_exclusao_repasse()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status_pagamento = 'PAGO' THEN
    RAISE EXCEPTION 'Repasse pago não pode ser excluído.';
  END IF;

  -- Ao excluir um repasse pendente, as entregas voltam a ficar em aberto.
  PERFORM set_config('apicultura.liberando_repasse', OLD.id::text, true);
  UPDATE apicultura.recebimento
     SET repasse_id = NULL
   WHERE repasse_id = OLD.id;
  PERFORM set_config('apicultura.liberando_repasse', '', true);

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_repasse_proteger_exclusao
  ON apicultura.repasse_financeiro;

CREATE TRIGGER trg_repasse_proteger_exclusao
BEFORE DELETE ON apicultura.repasse_financeiro
FOR EACH ROW
EXECUTE FUNCTION apicultura.proteger_exclusao_repasse();

CREATE OR REPLACE FUNCTION apicultura.proteger_status_repasse()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status_pagamento = 'PAGO'
     AND NEW.status_pagamento IS DISTINCT FROM 'PAGO' THEN
    RAISE EXCEPTION 'Repasse pago não pode voltar para pendente.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_repasse_proteger_status
  ON apicultura.repasse_financeiro;

CREATE TRIGGER trg_repasse_proteger_status
BEFORE UPDATE OF status_pagamento ON apicultura.repasse_financeiro
FOR EACH ROW
EXECUTE FUNCTION apicultura.proteger_status_repasse();

CREATE OR REPLACE FUNCTION apicultura.proteger_entrega_vinculada()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.repasse_id IS NOT NULL THEN
      RAISE EXCEPTION 'Entrega vinculada a um repasse não pode ser excluída.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.repasse_id IS NOT NULL THEN
    -- Permite apenas a liberação feita ao excluir um repasse pendente.
    IF NEW.repasse_id IS NULL
       AND current_setting('apicultura.liberando_repasse', true) = OLD.repasse_id::text THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Entrega vinculada a um repasse não pode ser alterada.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recebimento_proteger_vinculo
  ON apicultura.recebimento;

CREATE TRIGGER trg_recebimento_proteger_vinculo
BEFORE UPDATE OR DELETE ON apicultura.recebimento
FOR EACH ROW
EXECUTE FUNCTION apicultura.proteger_entrega_vinculada();

GRANT EXECUTE ON FUNCTION apicultura.criar_repasse(BIGINT, NUMERIC)
  TO anon, authenticated, service_role;

COMMIT;

-- Consulta de conferência (não altera dados; rode depois da migração).
-- Mostra cada repasse e quantas entregas estão vinculadas a ele.
--
-- SELECT rf.id,
--        p.nome AS produtor,
--        rf.total_kg_mel,
--        rf.preco_por_kg,
--        rf.valor_total,
--        rf.status_pagamento,
--        COUNT(r.id) AS entregas_vinculadas
--   FROM apicultura.repasse_financeiro rf
--   JOIN apicultura.produtor p ON p.id = rf.produtor_id
--   LEFT JOIN apicultura.recebimento r ON r.repasse_id = rf.id
--  GROUP BY rf.id, p.nome
--  ORDER BY rf.id DESC;
