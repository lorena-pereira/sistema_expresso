// As consultas usam "p" como alias da tabela Produto.
export const quantidadeComprometidaSql = `(
    SELECT COALESCE(SUM(i.quantidade_comprometida), 0)
    FROM Item_Pedido i
    WHERE i.fk_id_produto = p.id_produto
)`;

export const saldoDisponivelSql = `p.quantidade - ${quantidadeComprometidaSql}`;

export const saldoFisicoSql = `p.quantidade - (
    SELECT COALESCE(SUM(i.quantidade_comprometida), 0)
    FROM Item_Pedido i
    JOIN Pedido pe ON pe.id_pedido = i.fk_id_pedido
    WHERE i.fk_id_produto = p.id_produto AND pe.status = 'CONCLUIDO'
)`;
