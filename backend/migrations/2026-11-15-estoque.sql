CREATE TABLE IF NOT EXISTS Estoque (
    id_estoque INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    fk_id_produto INT UNSIGNED NOT NULL,
    quantidade INT UNSIGNED NOT NULL,
    data_entrada DATE,
    local VARCHAR(100),
    chave_registro CHAR(32) CHARACTER SET ascii COLLATE ascii_bin,
    versao INT UNSIGNED NOT NULL DEFAULT 1,
    excluido_em DATETIME,
    UNIQUE KEY uq_estoque_registro (fk_id_produto, chave_registro),
    KEY ix_estoque_produto (fk_id_produto, excluido_em, data_entrada),
    CONSTRAINT fk_estoque_produto FOREIGN KEY (fk_id_produto) REFERENCES Produto (id_produto)
) ENGINE=InnoDB;

-- preserva o saldo dos produtos cadastrados antes do módulo
INSERT INTO Estoque (fk_id_produto, quantidade)
SELECT p.id_produto, p.quantidade
FROM Produto p
WHERE p.quantidade > 0
  AND NOT EXISTS (
      SELECT 1 FROM Estoque e WHERE e.fk_id_produto = p.id_produto
  );
