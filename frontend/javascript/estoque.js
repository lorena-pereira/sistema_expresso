const elemento = id => document.getElementById(id);
const idProduto = new URLSearchParams(location.search).get('id');
const rota = `/api/produtos/${encodeURIComponent(idProduto)}/estoque`;
const formulario = elemento('form-estoque');
const campos = elemento('campos-estoque');
const quantidade = elemento('estoque-quantidade');
const dataEntrada = elemento('estoque-data');
const local = elemento('estoque-local');
const busca = elemento('estoque-busca');
const lista = elemento('estoque-registros');
const novaEntrada = elemento('novo-registro-estoque');
const recarregar = elemento('estoque-recarregar');
const confirmacao = elemento('confirmar-exclusao-estoque');
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

let produto;
let registros = [];
let registroEmEdicao;
let registroParaExcluir;
let tentativaCadastro;
let ocupado = false;

function informar(mensagem, tipo = 'erro') {
    const aviso = elemento('estoque-mensagem');
    aviso.textContent = mensagem;
    aviso.className = `produto-mensagem ${tipo}`;
    aviso.hidden = !mensagem;
}

function unidade() {
    return produto.medida === 'METROS' ? 'm' : 'un.';
}

function formatarQuantidade(valor) {
    return `${numero.format(valor)} ${unidade()}`;
}

function formatarData(data) {
    return data ? data.split('-').reverse().join('/') : '—';
}

function normalizar(texto) {
    return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function renderizarRegistros() {
    const termo = normalizar(busca.value.trim());
    const linhas = document.createDocumentFragment();

    for (const registro of registros) {
        const dados = [
            formatarQuantidade(registro.quantidade),
            formatarData(registro.dataEntrada),
            registro.local ?? 'Saldo inicial'
        ];
        if (!normalizar([...dados, registro.quantidade, registro.dataEntrada].join(' ')).includes(termo)) continue;

        const linha = document.createElement('tr');
        for (const dado of dados) {
            linha.insertCell().textContent = dado;
        }

        const acoes = document.createElement('div');
        acoes.className = 'estoque-acoes';
        for (const [acao, rotulo] of [['editar', 'Editar'], ['excluir', 'Excluir']]) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.dataset.acao = acao;
            botao.dataset.id = registro.id;
            botao.textContent = rotulo;
            acoes.append(botao);
        }
        linha.insertCell().append(acoes);
        linhas.append(linha);
    }

    const vazio = elemento('estoque-lista-vazia');
    vazio.hidden = linhas.childElementCount > 0;
    vazio.textContent = termo ? 'Nenhum registro corresponde à busca.' : 'Nenhum registro de estoque cadastrado.';
    lista.replaceChildren(linhas);
}

async function carregarEstoque() {
    novaEntrada.disabled = true;
    campos.disabled = true;
    recarregar.hidden = true;

    try {
        const resposta = await fetch(rota, { cache: 'no-store' });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.success) throw new Error(dados.message);

        produto = dados.produto;
        registros = dados.registros;
        const emMetros = produto.medida === 'METROS';
        quantidade.inputMode = emMetros ? 'decimal' : 'numeric';
        quantidade.pattern = emMetros ? '[0-9]+([.,][0-9]{1,3})?' : '[0-9]+';
        elemento('rotulo-quantidade-estoque').textContent = `Quantidade (${unidade()})`;
        elemento('estoque-produto').textContent = produto.nome;
        elemento('estoque-saldo').textContent = formatarQuantidade(produto.saldo);
        renderizarRegistros();
        elemento('estoque-conteudo').hidden = false;
        novaEntrada.disabled = false;
        campos.disabled = false;
    } catch (erro) {
        elemento('estoque-conteudo').hidden = true;
        recarregar.hidden = false;
        informar(erro.message || 'Não foi possível carregar o estoque.');
    }
}

function abrirFormulario(registro) {
    registroEmEdicao = registro;
    tentativaCadastro = null;
    quantidade.value = String(registro?.quantidade ?? '').replace('.', ',');
    dataEntrada.value = registro ? registro.dataEntrada ?? '' : new Date().toLocaleDateString('sv-SE');
    local.value = registro?.local ?? '';
    elemento('titulo-form-estoque').textContent = registro ? 'Editar registro' : 'Cadastrar entrada';
    elemento('salvar-estoque').textContent = registro ? 'Salvar alterações' : 'Cadastrar';
    informar('');
    formulario.hidden = false;
    quantidade.focus();
}

function fecharFormulario() {
    formulario.hidden = true;
    registroEmEdicao = null;
    tentativaCadastro = null;
    novaEntrada.focus();
}

async function salvar(method, registro, dados, mensagem) {
    ocupado = true;
    campos.disabled = true;
    novaEntrada.disabled = true;
    informar('');

    try {
        const resposta = await fetch(registro ? `${rota}/${registro.id}` : rota, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados)
        });
        const resultado = await resposta.json();
        if (!resposta.ok || !resultado.success) {
            if (resposta.status === 404 || resposta.status === 409) await carregarEstoque();
            informar(resultado.message || 'Não foi possível salvar a alteração.');
            return;
        }

        const fechar = method !== 'DELETE' || registroEmEdicao?.id === registro.id;
        if (fechar) fecharFormulario();
        informar(mensagem, 'sucesso');
        await carregarEstoque();
        if (fechar || method === 'DELETE') novaEntrada.focus();
    } catch (erro) {
        informar('Não foi possível confirmar a alteração. Tente novamente.');
    } finally {
        ocupado = false;
        novaEntrada.disabled = !recarregar.hidden;
        campos.disabled = !recarregar.hidden;
    }
}

novaEntrada.addEventListener('click', () => abrirFormulario());
elemento('cancelar-estoque').addEventListener('click', fecharFormulario);
recarregar.addEventListener('click', () => {
    informar('');
    carregarEstoque();
});
busca.addEventListener('input', renderizarRegistros);

lista.addEventListener('click', evento => {
    const botao = evento.target.closest('button[data-id]');
    if (!botao || ocupado) return;

    const registro = registros.find(item => item.id === Number(botao.dataset.id));
    if (botao.dataset.acao === 'editar') {
        abrirFormulario(registro);
        return;
    }

    registroParaExcluir = registro;
    elemento('texto-excluir-estoque').textContent =
        `Deseja excluir este registro? Serão retirados do saldo ${formatarQuantidade(registro.quantidade)}.`;
    confirmacao.returnValue = '';
    confirmacao.showModal();
});

confirmacao.addEventListener('close', () => {
    if (confirmacao.returnValue === 'excluir') {
        salvar('DELETE', registroParaExcluir, { versao: registroParaExcluir.versao }, 'Registro excluído.');
    }
});

formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    if (ocupado) return;

    const dados = {
        quantidade: quantidade.value,
        dataEntrada: dataEntrada.value,
        local: local.value.trim()
    };

    if (registroEmEdicao) {
        salvar('PUT', registroEmEdicao, { ...dados, versao: registroEmEdicao.versao }, 'Registro atualizado.');
        return;
    }

    const conteudo = JSON.stringify(dados);
    if (tentativaCadastro?.conteudo !== conteudo) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        tentativaCadastro = {
            conteudo,
            chave: Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
        };
    }
    salvar('POST', null, { ...dados, chave: tentativaCadastro.chave }, 'Entrada cadastrada.');
});

if (/^[1-9]\d*$/.test(idProduto ?? '') && Number(idProduto) <= 4294967295) {
    elemento('voltar-estoque').href = `/html/produtos.html?produto=${idProduto}`;
    informar('Carregando estoque…', '');
    carregarEstoque().then(() => {
        if (produto) informar('');
    });
} else {
    informar('Selecione um produto para gerenciar o estoque.');
}
