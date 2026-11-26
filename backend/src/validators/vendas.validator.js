import { decimalMonetario, quantidadeEmMilesimos, validarId } from './produtos.validator.js';

export class ErroVenda extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

const STATUS = ['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO'];

export function validarStatus(status, consulta = false) {
    if (!STATUS.includes(status) && !(consulta && status === 'EXCLUIDA')) {
        throw new ErroVenda('Status da venda inválido.');
    }
    return status;
}

export function dataValida(valor) {
    if (typeof valor !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(valor) ||
        !Number.isFinite(Date.parse(valor)) || new Date(valor).toISOString().slice(0, 10) !== valor) {
        throw new ErroVenda('Informe uma data válida.');
    }
    return valor;
}

export function moeda(valor, campo, limite = 99999.99) {
    const decimal = decimalMonetario(valor, limite);
    if (decimal === null) throw new ErroVenda(campo === 'desconto' ? 'Desconto inválido!' : 'Valor inválido!');
    return decimal;
}

export function validarVenda(dados) {
    const clienteId = validarId(dados?.clienteId);
    if (!clienteId || dados.valorBruto == null || dados.valorBruto === '' ||
        !Array.isArray(dados.itens) || !dados.itens.length) {
        throw new ErroVenda('Preencha todos os campos obrigatórios!');
    }

    const bruto = moeda(dados.valorBruto, 'valor', 199999.98);
    const desconto = moeda(dados.desconto || 0, 'desconto');
    const centavos = Math.round(Number(bruto) * 100) - Math.round(Number(desconto) * 100);
    if (centavos < 0) throw new ErroVenda('O desconto não pode superar o valor bruto.');
    const valor = moeda((centavos / 100).toFixed(2), 'valor');
    const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const dataVenda = dataValida(dados.dataVenda || hoje);
    const dataEntrega = dados.dataEntrega ? dataValida(dados.dataEntrega) : null;
    if (dataEntrega && dataEntrega < dataVenda) throw new ErroVenda('A entrega deve ocorrer a partir da data da venda.');

    const produtos = new Set();
    const itens = dados.itens.map(item => {
        const produtoId = validarId(item?.produtoId);
        const milesimos = quantidadeEmMilesimos(item?.quantidade);
        if (!produtoId || !milesimos) throw new ErroVenda('Informe produto e quantidade válida em cada item.');
        if (produtos.has(produtoId)) throw new ErroVenda('Informe cada produto uma única vez.');
        produtos.add(produtoId);
        return { produtoId, quantidade: milesimos / 1000 };
    });
    return { clienteId, valor, desconto, dataVenda, dataEntrega, status: validarStatus(dados.status ?? 'PENDENTE'), itens };
}
