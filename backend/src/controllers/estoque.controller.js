import pool from '../../db/db.js';
import { executarTransacao } from '../../db/transacao.js';
import { quantidadeComprometidaSql, saldoDisponivelSql } from '../../db/saldo-estoque.js';
import {
    ESCALA_QUANTIDADE,
    MAXIMO_QUANTIDADE,
    quantidadeEmMilesimos,
    validarId
} from '../validators/produtos.validator.js';

function falha(status, message) {
    return { status, dados: { success: false, message } };
}

function responder(res, resultado) {
    return res.status(resultado.status).json(resultado.dados);
}

const produtoInexistente = () => falha(404, 'Produto não encontrado.');

export async function consultarEstoque(req, res) {
    const produtoId = validarId(req.params.id);
    if (!produtoId) return responder(res, falha(400, 'ID do produto inválido.'));

    try {
        const [linhas] = await pool.execute(
            `SELECT p.id_produto AS produtoId, p.nome, p.medida, ${saldoDisponivelSql} AS saldo,
                    e.id_estoque AS id, e.quantidade, e.local, e.versao,
                    DATE_FORMAT(e.data_entrada, '%Y-%m-%d') AS dataEntrada
             FROM Produto p
             LEFT JOIN Estoque e ON e.fk_id_produto = p.id_produto AND e.excluido_em IS NULL
             WHERE p.id_produto = ?
             ORDER BY e.data_entrada DESC, e.id_estoque DESC`,
            [produtoId]
        );

        if (!linhas.length) return responder(res, produtoInexistente());

        const { nome, medida, saldo } = linhas[0];
        const registros = linhas.filter(linha => linha.id !== null).map(
            ({ id, quantidade, local, versao, dataEntrada }) => ({
                id, quantidade: Number(quantidade), local, versao, dataEntrada
            })
        );

        res.set('Cache-Control', 'no-store');
        return res.json({
            success: true,
            produto: { id: produtoId, nome, medida, saldo: Number(saldo) },
            registros
        });
    } catch (erro) {
        console.error('Erro ao consultar estoque:', erro);
        return responder(res, falha(500, 'Não foi possível carregar o estoque.'));
    }
}

export async function alterarEstoque(req, res) {
    const produtoId = validarId(req.params.id);
    const cadastrando = req.method === 'POST';
    const excluindo = req.method === 'DELETE';
    const registroId = validarId(req.params.registroId);
    const versao = validarId(req.body?.versao);
    const quantidade = excluindo ? 0 : quantidadeEmMilesimos(req.body?.quantidade);
    const dataEntrada = req.body?.dataEntrada;
    const local = typeof req.body?.local === 'string' ? req.body.local.trim() : '';
    const chave = req.body?.chave;

    if (!produtoId || (!cadastrando && (!registroId || !versao))) {
        return responder(res, falha(400, 'Identificação do registro de estoque inválida.'));
    }

    if (!excluindo) {
        if (!quantidade) {
            return responder(res, falha(400, 'Informe uma quantidade válida, maior que zero, com até três casas decimais.'));
        }

        if (typeof dataEntrada !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(dataEntrada) ||
            !Number.isFinite(Date.parse(dataEntrada)) ||
            new Date(dataEntrada).toISOString().slice(0, 10) !== dataEntrada) {
            return responder(res, falha(400, 'Informe uma data de entrada válida.'));
        }

        if (!local || local.length > 100) {
            return responder(res, falha(400, 'Informe um local de armazenamento com até 100 caracteres.'));
        }
    }

    if (cadastrando && (typeof chave !== 'string' || !/^[a-f\d]{32}$/.test(chave))) {
        return responder(res, falha(400, 'Identificação do cadastro de estoque inválida.'));
    }

    try {
        const resultado = await executarTransacao(pool, async conexao => {
            // O saldo do produto serializa todas as alterações dos seus registros de estoque.
            const [[produto]] = await conexao.execute(
                'SELECT quantidade, medida FROM Produto WHERE id_produto = ? FOR UPDATE',
                [produtoId]
            );
            if (!produto) return produtoInexistente();

            if (produto.medida === 'UNIDADE' && quantidade % ESCALA_QUANTIDADE !== 0) {
                return falha(400, 'Informe uma quantidade inteira para produtos medidos em unidades.');
            }

            let quantidadeAnterior = 0;
            if (cadastrando) {
                const [[existente]] = await conexao.execute(
                    'SELECT id_estoque FROM Estoque WHERE fk_id_produto = ? AND chave_registro = ?',
                    [produtoId, chave]
                );
                if (existente) return { status: 200, dados: { success: true } };
            } else {
                const [[registro]] = await conexao.execute(
                    `SELECT quantidade, versao FROM Estoque
                     WHERE fk_id_produto = ? AND id_estoque = ? AND excluido_em IS NULL`,
                    [produtoId, registroId]
                );
                if (!registro) return falha(404, 'Registro de estoque não encontrado.');
                if (registro.versao !== versao) {
                    return falha(409, 'O registro foi alterado. Confira os dados atuais antes de tentar novamente.');
                }
                quantidadeAnterior = quantidadeEmMilesimos(registro.quantidade);
            }

            const saldo = quantidadeEmMilesimos(produto.quantidade) - quantidadeAnterior + quantidade;
            if (saldo < 0 || saldo > MAXIMO_QUANTIDADE * ESCALA_QUANTIDADE) {
                return falha(409, 'A alteração deixaria o saldo do produto fora do limite permitido.');
            }

            if (quantidade < quantidadeAnterior) {
                const [[{ comprometida }]] = await conexao.execute(
                    `SELECT ${quantidadeComprometidaSql} AS comprometida FROM Produto p WHERE p.id_produto = ?`,
                    [produtoId]
                );
                if (saldo < quantidadeEmMilesimos(comprometida)) {
                    return falha(409, 'A alteração deixaria o estoque abaixo da quantidade já comprometida em vendas.');
                }
            }

            const quantidadeSql = (quantidade / ESCALA_QUANTIDADE).toFixed(3);
            if (cadastrando) {
                await conexao.execute(
                    `INSERT INTO Estoque (fk_id_produto, quantidade, data_entrada, local, chave_registro)
                     VALUES (?, ?, ?, ?, ?)`,
                    [produtoId, quantidadeSql, dataEntrada, local, chave]
                );
            } else if (excluindo) {
                await conexao.execute(
                    'UPDATE Estoque SET excluido_em = CURRENT_TIMESTAMP WHERE id_estoque = ?',
                    [registroId]
                );
            } else {
                await conexao.execute(
                    `UPDATE Estoque SET quantidade = ?, data_entrada = ?, local = ?, versao = versao + 1
                     WHERE id_estoque = ?`,
                    [quantidadeSql, dataEntrada, local, registroId]
                );
            }

            await conexao.execute(
                'UPDATE Produto SET quantidade = ? WHERE id_produto = ?',
                [(saldo / ESCALA_QUANTIDADE).toFixed(3), produtoId]
            );
            return { status: cadastrando ? 201 : 200, dados: { success: true } };
        });

        return responder(res, resultado);
    } catch (erro) {
        console.error('Erro ao alterar estoque:', erro);
        return responder(res, falha(500, 'Não foi possível salvar a alteração de estoque.'));
    }
}
