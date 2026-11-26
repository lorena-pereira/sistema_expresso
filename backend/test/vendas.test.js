import test from 'node:test';
import assert from 'node:assert/strict';
import { validarVenda } from '../src/validators/vendas.validator.js';

const pedido = {
    clienteId: 1, valorBruto: '1.234,56', desconto: '0,57', status: 'PENDENTE',
    dataVenda: '2026-11-26', itens: [{ produtoId: 7, quantidade: '2,491' }]
};

test('calcula o valor líquido em centavos e mantém quantidades em milésimos', () => {
    const venda = validarVenda(pedido);
    assert.equal(venda.valor, '1233.99');
    assert.equal(venda.itens[0].quantidade, 2.491);
    assert.equal(venda.dataEntrega, null);
});

test('valida datas reais, ordem de entrega, descontos e limites de valor', () => {
    for (const alteracao of [
        { dataVenda: '2026-02-30' }, { dataEntrega: '2026-11-25' }, { desconto: 'abc' },
        { valorBruto: '' }, { valorBruto: '100000.00', desconto: 0 }, { desconto: '2000' }
    ]) assert.throws(() => validarVenda({ ...pedido, ...alteracao }));
});

test('exige cliente e produtos e reserva o status Excluída para a operação de exclusão', () => {
    for (const alteracao of [
        { clienteId: 0 }, { itens: [] }, { itens: [pedido.itens[0], pedido.itens[0]] },
        { itens: [{ produtoId: 7, quantidade: 0 }] }, { status: 'EXCLUIDA' }
    ]) assert.throws(() => validarVenda({ ...pedido, ...alteracao }));
});
