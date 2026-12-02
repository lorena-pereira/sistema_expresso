import pool from '../../db/db.js';
import { saldoDisponivelSql } from '../../db/saldo-estoque.js';
import { executarTransacao } from '../../db/transacao.js';
import { ESCALA_QUANTIDADE, quantidadeEmMilesimos, validarId } from '../validators/produtos.validator.js';
import { dataValida, ErroVenda, moeda, validarStatus, validarVenda } from '../validators/vendas.validator.js';

const camposVenda = `p.id_pedido AS id, p.fk_id_cliente AS clienteId, c.nome AS cliente,
    p.valor, p.desconto, p.status, p.versao,
    DATE_FORMAT(p.data_venda, '%Y-%m-%d') AS dataVenda,
    DATE_FORMAT(p.data_prevista_entrega, '%Y-%m-%d') AS dataEntrega`;
const origem = 'FROM Pedido p LEFT JOIN Cliente c ON c.id_cliente = p.fk_id_cliente';

function filtroVendas(query) {
    const condicoes = [];
    const parametros = [];
    function adicionar(sql, valor) {
        condicoes.push(sql);
        parametros.push(valor);
    }
    for (const campo of ['cliente', 'produto']) {
        if (!query[campo]) continue;
        if (typeof query[campo] !== 'string' || query[campo].length > 100) {
            throw new ErroVenda('A busca deve conter até 100 caracteres.');
        }
        const sql = campo === 'cliente' ? 'LOCATE(?, c.nome) > 0' : `EXISTS (
            SELECT 1 FROM Item_Pedido i JOIN Produto pr ON pr.id_produto = i.fk_id_produto
            WHERE i.fk_id_pedido = p.id_pedido AND LOCATE(?, pr.nome) > 0)`;
        adicionar(sql, query[campo].trim());
    }
    if (query.valor) adicionar('p.valor = ?', moeda(query.valor, 'valor'));
    if (query.desconto) adicionar('p.desconto = ?', moeda(query.desconto, 'desconto'));
    if (query.dataVenda) adicionar('p.data_venda = ?', dataValida(query.dataVenda));
    if (query.dataEntrega) adicionar('p.data_prevista_entrega = ?', dataValida(query.dataEntrega));
    if (query.status) adicionar('p.status = ?', validarStatus(query.status, true));
    else condicoes.push("(p.status IS NULL OR p.status <> 'EXCLUIDA')");
    return { where: 'WHERE ' + condicoes.join(' AND '), parametros };
}

export async function listarVendas(req, res) {
    const solicitada = validarId(req.query.pagina ?? 1);
    if (!solicitada) throw new ErroVenda('Página inválida.');
    const { where, parametros } = filtroVendas(req.query);
    const resultado = await executarTransacao(pool, async conexao => {
        const [[{ total }]] = await conexao.execute(`SELECT COUNT(*) AS total ${origem} ${where}`, parametros);
        const paginas = Math.max(1, Math.ceil(total / 10));
        const pagina = Math.min(solicitada, paginas);
        const [vendas] = await conexao.execute(
            `SELECT ${camposVenda} ${origem} ${where}
             ORDER BY p.data_venda DESC, p.id_pedido DESC LIMIT 10 OFFSET ${(pagina - 1) * 10}`, parametros);
        return { vendas, total, paginas, pagina };
    });
    res.json(resultado);
}

export async function obterVenda(req, res) {
    const venda = await executarTransacao(pool, async conexao => {
        const [[pedido]] = await conexao.execute(
            `SELECT ${camposVenda} ${origem} WHERE p.id_pedido = ?`, [req.vendaId]);
        if (!pedido) throw new ErroVenda('Venda não encontrada.', 404);
        const [itens] = await conexao.execute(
            `SELECT i.fk_id_produto AS produtoId, i.quantidade, i.preco_medida AS preco,
                    pr.nome, pr.medida FROM Item_Pedido i JOIN Produto pr ON pr.id_produto = i.fk_id_produto
             WHERE i.fk_id_pedido = ? ORDER BY pr.nome, pr.id_produto`, [req.vendaId]);
        return { ...pedido, itens };
    });
    res.json(venda);
}

async function bloquearVenda(conexao, id, versao) {
    const [[venda]] = await conexao.execute(
        'SELECT status, versao, fk_id_cliente, valor FROM Pedido WHERE id_pedido = ? FOR UPDATE', [id]);
    if (!venda) throw new ErroVenda('Venda não encontrada.', 404);
    if (venda.status === 'EXCLUIDA') throw new ErroVenda('Esta venda já foi excluída.', 409);
    if (venda.versao !== validarId(versao)) {
        throw new ErroVenda('A venda foi alterada. Reabra o registro para consultar a versão atual.', 409);
    }
    return venda;
}

async function carregarItens(conexao, id) {
    const [itens] = await conexao.execute(
        `SELECT fk_id_produto AS produtoId, quantidade, quantidade_comprometida AS quantidadeComprometida
         FROM Item_Pedido WHERE fk_id_pedido = ?`, [id]);
    return itens;
}

async function bloquearProdutos(conexao, itens) {
    const ids = [...new Set(itens.map(item => item.produtoId))].sort((a, b) => a - b);
    const produtos = new Map();
    for (const id of ids) {
        const [[produto]] = await conexao.execute(
            'SELECT nome, preco_sugerido, metragem, medida, status FROM Produto WHERE id_produto = ? FOR UPDATE',
            [id]);
        produtos.set(id, produto);
    }
    return produtos;
}

async function gravarItens(conexao, id, itens, status, statusAnterior) {
    const anteriores = await carregarItens(conexao, id);
    const produtos = await bloquearProdutos(conexao, [...anteriores, ...itens]);
    const mantidos = new Set(itens.map(item => item.produtoId));
    for (const anterior of anteriores) {
        if (!mantidos.has(anterior.produtoId)) {
            await conexao.execute('DELETE FROM Item_Pedido WHERE fk_id_pedido = ? AND fk_id_produto = ?',
                [id, anterior.produtoId]);
        }
    }
    const anterioresPorId = new Map(anteriores.map(item => [item.produtoId, item]));
    for (const item of itens) {
        const produto = produtos.get(item.produtoId);
        const anterior = anterioresPorId.get(item.produtoId);
        const quantidade = quantidadeEmMilesimos(item.quantidade);
        const quantidadeAnterior = quantidadeEmMilesimos(anterior?.quantidade) ?? 0;
        const comprometidaAnterior = quantidadeEmMilesimos(anterior?.quantidadeComprometida) ?? 0;
        let comprometida = 0;
        if (status !== 'CANCELADO') {
            // Preserva o saldo inicial da integração para itens registrados antes dela.
            const quantidadeSemBaixa = statusAnterior === 'CANCELADO' ? 0 : quantidadeAnterior - comprometidaAnterior;
            comprometida = Math.max(0, quantidade - quantidadeSemBaixa);
        }
        const aumento = comprometida - comprometidaAnterior;
        if (!produto || (produto.status !== 'Ativo' && (!anterior || aumento > 0))) {
            throw new ErroVenda('Selecione um produto ativo.');
        }
        if (quantidade === quantidadeAnterior && aumento === 0) continue;
        if (produto.medida === 'UNIDADE' && quantidade % ESCALA_QUANTIDADE !== 0) {
            throw new ErroVenda('Informe uma quantidade inteira para produtos vendidos por unidade.');
        }
        if (aumento > 0) {
            // O bloqueio do produto serializa as vendas. Esta leitura vê o saldo que acabou de ser confirmado.
            const [[{ saldo }]] = await conexao.execute(
                `SELECT ${saldoDisponivelSql} AS saldo FROM Produto p WHERE p.id_produto = ?`,
                [item.produtoId]);
            const disponivel = quantidadeEmMilesimos(saldo);
            if (aumento > disponivel) {
                const limite = (quantidade - aumento + disponivel) / ESCALA_QUANTIDADE;
                const unidade = produto.medida === 'METROS' ? 'm' : 'un.';
                throw new ErroVenda(
                    `Estoque insuficiente para "${produto.nome}". A quantidade máxima neste pedido é ${limite.toLocaleString('pt-BR')} ${unidade}`,
                    409);
            }
        }
        const comprometidaSql = (comprometida / ESCALA_QUANTIDADE).toFixed(3);
        if (anterior) {
            await conexao.execute(
                `UPDATE Item_Pedido SET quantidade = ?, quantidade_comprometida = ?
                 WHERE fk_id_pedido = ? AND fk_id_produto = ?`,
                [item.quantidade, comprometidaSql, id, item.produtoId]);
        } else {
            await conexao.execute(
                `INSERT INTO Item_Pedido
                    (fk_id_pedido, fk_id_produto, quantidade, quantidade_comprometida, preco_medida, metragem)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [id, item.produtoId, item.quantidade, comprometidaSql, produto.preco_sugerido, produto.metragem]);
        }
    }
}

export async function salvarVenda(req, res) {
    const dados = validarVenda(req.body);
    const chave = req.body.chave;
    if (!req.vendaId && (typeof chave !== 'string' || !/^[a-f\d]{32}$/.test(chave))) {
        throw new ErroVenda('Identificação do cadastro inválida.');
    }
    const id = await executarTransacao(pool, async conexao => {
        let pedidoId = req.vendaId;
        const anterior = pedidoId && await bloquearVenda(conexao, pedidoId, req.body.versao);
        const [[cliente]] = await conexao.execute(
            'SELECT status FROM Cliente WHERE id_cliente = ? FOR SHARE', [dados.clienteId]);
        if (!cliente || (cliente.status !== 'Ativo' && anterior?.fk_id_cliente !== dados.clienteId)) {
            throw new ErroVenda('Selecione um cliente ativo.');
        }
        const campos = [dados.clienteId, dados.valor, dados.desconto, dados.dataVenda, dados.dataEntrega, dados.status];
        if (pedidoId) {
            await conexao.execute(
                `UPDATE Pedido SET fk_id_cliente = ?, valor = ?, desconto = ?, data_venda = ?,
                 data_prevista_entrega = ?, status = ?, versao = versao + 1 WHERE id_pedido = ?`, [...campos, pedidoId]);
        } else {
            const [resultado] = await conexao.execute(
                `INSERT INTO Pedido (fk_id_cliente, valor, desconto, data_venda, data_prevista_entrega,
                 status, fk_id_funcionario, chave_cadastro) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [...campos, req.session.usuario.idFuncionario ?? null, chave]);
            pedidoId = resultado.insertId;
        }
        await gravarItens(conexao, pedidoId, dados.itens, dados.status, anterior?.status);
        return pedidoId;
    }, { leituraConfirmada: true });
    res.status(req.vendaId ? 200 : 201).json({ success: true, id });
}

export async function excluirVenda(req, res) {
    await executarTransacao(pool, async conexao => {
        const venda = await bloquearVenda(conexao, req.vendaId, req.body?.versao);
        const [parcelas] = await conexao.execute(
            'SELECT valor_parcela FROM Parcela WHERE fk_id_pedido = ? FOR UPDATE', [req.vendaId]);
        const recebido = parcelas.reduce((soma, p) => soma + Math.round(Number(p.valor_parcela) * 100), 0);
        if (parcelas.length && recebido < Math.round(Number(venda.valor) * 100)) {
            throw new ErroVenda('Não é possível excluir: A venda possui pagamentos pendentes!', 409);
        }
        const itens = await carregarItens(conexao, req.vendaId);
        await bloquearProdutos(conexao, itens);
        await conexao.execute(
            'UPDATE Item_Pedido SET quantidade_comprometida = 0 WHERE fk_id_pedido = ? AND quantidade_comprometida > 0',
            [req.vendaId]);
        await conexao.execute("UPDATE Pedido SET status = 'EXCLUIDA', versao = versao + 1 WHERE id_pedido = ?", [req.vendaId]);
    });
    res.json({ success: true, message: 'Venda excluída com sucesso!' });
}
