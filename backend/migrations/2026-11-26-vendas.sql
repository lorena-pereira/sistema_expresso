-- Executar uma vez no banco existente, antes de disponibilizar Vendas.
ALTER TABLE Pedido
    MODIFY status ENUM('PENDENTE','EM_ANDAMENTO','CONCLUIDO','CANCELADO','EXCLUIDA'),
    ADD desconto DECIMAL(7,2) UNSIGNED NOT NULL DEFAULT 0,
    ADD versao INT UNSIGNED NOT NULL DEFAULT 1,
    ADD chave_cadastro CHAR(32) CHARACTER SET ascii COLLATE ascii_bin UNIQUE;

ALTER TABLE Item_Pedido MODIFY quantidade DECIMAL(13,3) UNSIGNED NOT NULL;

-- O valor líquido histórico continua em Pedido.valor.
UPDATE Pedido p
JOIN (SELECT fk_id_pedido, SUM(desconto) AS desconto FROM Item_Pedido GROUP BY fk_id_pedido) i
    ON i.fk_id_pedido = p.id_pedido
SET p.desconto = COALESCE(i.desconto, 0);
