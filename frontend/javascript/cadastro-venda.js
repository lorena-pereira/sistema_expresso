import { preencherStatus, reais, requisitar, mensagem } from './vendas-comum.js';

const form = document.querySelector('#form-venda');
const campos = form.elements;
const cliente = document.querySelector('#cliente');
const itens = document.querySelector('#itens');
const salvar = document.querySelector('#salvar');
const id = new URLSearchParams(location.search).get('id');
const clientesPorNome = new Map();
const produtos = new Map();
const precosOriginais = new Map();
const formatoQuantidade = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const chave = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
let versao;
let valorAutomatico = true;

function precoProduto(produtoId) {
    return Number(precosOriginais.get(produtoId) ?? produtos.get(produtoId)?.precoSugerido ?? 0);
}

function somaItens() {
    let centavos = 0;
    for (const linha of itens.children) {
        const produtoId = Number(linha.querySelector('.produto').value);
        const quantidade = Number(linha.querySelector('.quantidade').value);
        const precoCentavos = Math.round(precoProduto(produtoId) * 100);
        centavos += Math.round(precoCentavos * Math.round(quantidade * 1000) / 1000);
    }
    return centavos / 100;
}

function atualizarValor() {
    if (valorAutomatico) campos.valorBruto.value = somaItens().toFixed(2);
    const liquido = Math.round(Number(campos.valorBruto.value) * 100) - Math.round(Number(campos.desconto.value) * 100);
    document.querySelector('#liquido').textContent = reais(liquido / 100);
    campos.desconto.setCustomValidity(liquido < 0 ? 'O desconto não pode superar o valor bruto.' : '');
}

function adicionarItem(item) {
    const linha = document.querySelector('#modelo-item').content.firstElementChild.cloneNode(true);
    const select = linha.querySelector('.produto');
    const quantidade = linha.querySelector('.quantidade');
    for (const produto of produtos.values()) {
        if (produto.status === 'Ativo' || produto.id === item?.produtoId) {
            select.add(new Option(produto.nome + ' · #' + produto.id, produto.id));
        }
    }
    if (item) {
        select.value = item.produtoId;
        quantidade.value = Number(item.quantidade);
    }
    function atualizarProduto() {
        const produto = produtos.get(Number(select.value));
        const metros = produto?.medida === 'METROS';
        linha.querySelector('.rotulo-quantidade').textContent = metros ? 'Quantidade (m) *' : 'Quantidade (un.) *';
        linha.querySelector('.saldo-item').textContent = produto
            ? `· Saldo de ${formatoQuantidade.format(produto.quantidade)} ${metros ? 'm' : 'un.'}`
            : '';
        quantidade.min = quantidade.step = metros ? '0.001' : '1';
        linha.querySelector('.preco-item strong').textContent = produto ? reais(precoProduto(produto.id)) : '—';
        atualizarValor();
    }
    select.addEventListener('change', atualizarProduto);
    quantidade.addEventListener('input', atualizarValor);
    linha.querySelector('.remover').addEventListener('click', () => {
        linha.remove();
        if (!itens.children.length) adicionarItem();
        atualizarValor();
    });
    itens.append(linha);
    atualizarProduto();
}

async function iniciar() {
    preencherStatus(campos.status);
    try {
        if (id !== null && !/^[1-9]\d*$/.test(id)) throw new Error('Identificação da venda inválida.');
        const [listaClientes, catalogo, venda] = await Promise.all([
            requisitar('/api/clientes'), requisitar('/api/produtos'), id ? requisitar('/api/vendas/' + id) : null
        ]);
        if (venda?.status === 'EXCLUIDA') throw new Error('Esta venda já foi excluída.');
        const opcoes = document.querySelector('#clientes');
        for (const pessoa of listaClientes) {
            if (pessoa.status !== 'Ativo' && pessoa.id !== venda?.clienteId) continue;
            const nome = pessoa.nome + ' · ' + (pessoa.cpfCnpj || '#' + pessoa.id);
            if (clientesPorNome.has(nome)) continue;
            clientesPorNome.set(nome, pessoa.id);
            opcoes.append(new Option(nome, nome));
            if (pessoa.id === venda?.clienteId) cliente.value = nome;
        }
        for (const produto of catalogo.produtos) produtos.set(produto.id, produto);
        if (venda) {
            document.title = 'Editar venda | Sistema Expresso';
            document.querySelector('#titulo').textContent = 'Editar venda #' + venda.id;
            salvar.textContent = 'Salvar alterações';
            versao = venda.versao;
            campos.status.value = venda.status || 'PENDENTE';
            campos.dataVenda.value = venda.dataVenda;
            campos.dataEntrega.value = venda.dataEntrega || '';
            campos.desconto.value = venda.desconto;
            valorAutomatico = false;
            for (const item of venda.itens) {
                precosOriginais.set(item.produtoId, item.preco);
                adicionarItem(item);
            }
            campos.valorBruto.value = (Number(venda.valor) + Number(venda.desconto)).toFixed(2);
            valorAutomatico = Number(campos.valorBruto.value) === somaItens();
        } else {
            campos.dataVenda.value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        }
        if (!itens.children.length) adicionarItem();
        atualizarValor();
        campos.campos.disabled = false;
    } catch (erro) {
        mensagem(erro.message, true);
    }
}

campos.valorBruto.addEventListener('input', () => {
    valorAutomatico = false;
    atualizarValor();
});
campos.desconto.addEventListener('input', atualizarValor);
cliente.addEventListener('input', () => cliente.setCustomValidity(''));
document.querySelector('#adicionar').addEventListener('click', () => {
    adicionarItem();
    itens.lastElementChild.querySelector('select').focus();
});

form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const clienteId = clientesPorNome.get(cliente.value);
    if (!clienteId) {
        cliente.setCustomValidity('Selecione um cliente da lista.');
        cliente.reportValidity();
        return;
    }
    const produtosVenda = Array.from(itens.children, linha => ({
        produtoId: Number(linha.querySelector('.produto').value),
        quantidade: linha.querySelector('.quantidade').value
    }));
    const venda = { clienteId, itens: produtosVenda, dataVenda: campos.dataVenda.value,
        dataEntrega: campos.dataEntrega.value, status: campos.status.value,
        desconto: campos.desconto.value, valorBruto: campos.valorBruto.value, versao, chave };
    campos.campos.disabled = true;
    try {
        await requisitar(id ? '/api/vendas/' + id : '/api/vendas', id ? 'PUT' : 'POST', venda);
        sessionStorage.setItem('aviso-venda', id ? 'Operação realizada com sucesso!' : 'Cadastro concluído com sucesso!');
        location.assign('/html/vendas.html');
    } catch (erro) {
        mensagem(erro.message, true);
        campos.campos.disabled = false;
    }
});
iniciar();
