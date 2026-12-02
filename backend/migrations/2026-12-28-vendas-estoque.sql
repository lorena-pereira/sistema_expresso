-- Os pedidos existentes já foram registrados de forma independente do estoque.
ALTER TABLE Item_Pedido
    ADD COLUMN quantidade_comprometida DECIMAL(13,3) UNSIGNED NOT NULL DEFAULT 0;
