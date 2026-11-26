import { preencherStatus, reais, requisitar, situacoes, mensagem } from './vendas-comum.js';

const filtros = document.querySelector('#filtros');
const lista = document.querySelector('#lista');
const estado = document.querySelector('#estado-lista');
const anterior = document.querySelector('#anterior');
const proxima = document.querySelector('#proxima');
const confirmacao = document.querySelector('#confirmacao');
let pagina = 1;
let consulta = new URLSearchParams();
let ultimaBusca = 0;
let selecionada;

preencherStatus(filtros.elements.status, true);

function data(iso) {
    return iso ? iso.split('-').reverse().join('/') : '—';
}

function mostrarLinha(venda) {
    const linha = lista.insertRow();
    for (const texto of ['#' + venda.id, venda.cliente || '—', data(venda.dataVenda),
        data(venda.dataEntrega), reais(venda.valor)]) {
        linha.insertCell().textContent = texto;
    }
    const badge = document.createElement('span');
    badge.className = 'situacao ' + (venda.status || '');
    badge.textContent = situacoes[venda.status] || 'Sem status';
    linha.insertCell().append(badge);
    const acoes = linha.insertCell();
    if (venda.status === 'EXCLUIDA') {
        acoes.textContent = '—';
        return;
    }
    const editar = document.createElement('a');
    editar.href = '/html/cadastro-venda.html?id=' + venda.id;
    editar.textContent = 'Editar';
    const excluir = document.createElement('button');
    excluir.type = 'button';
    excluir.textContent = 'Excluir';
    excluir.className = 'link-excluir';
    excluir.addEventListener('click', () => {
        selecionada = venda;
        document.querySelector('#resumo-exclusao').textContent = 'Pedido #' + venda.id + ' · ' + venda.cliente + ' · ' + reais(venda.valor);
        confirmacao.returnValue = '';
        confirmacao.showModal();
    });
    acoes.append(editar, excluir);
}

async function carregar(destino = 1) {
    const busca = ++ultimaBusca;
    const parametros = new URLSearchParams(consulta);
    parametros.set('pagina', destino);
    anterior.disabled = proxima.disabled = true;
    lista.replaceChildren();
    estado.hidden = false;
    estado.textContent = 'Carregando vendas…';
    const contagem = document.querySelector('#contagem');
    contagem.textContent = '';
    try {
        const dados = await requisitar('/api/vendas?' + parametros);
        if (busca !== ultimaBusca) return;
        pagina = dados.pagina;
        dados.vendas.forEach(mostrarLinha);
        estado.hidden = dados.total > 0;
        estado.textContent = 'Nenhuma venda encontrada!';
        contagem.textContent = dados.total + (dados.total === 1 ? ' venda' : ' vendas') + ' · Página ' + pagina + ' de ' + dados.paginas;
        anterior.disabled = pagina <= 1;
        proxima.disabled = pagina >= dados.paginas;
    } catch (erro) {
        if (busca !== ultimaBusca) return;
        estado.textContent = erro.message;
    }
}

confirmacao.addEventListener('close', async () => {
    if (confirmacao.returnValue !== 'excluir' || !selecionada) return;
    const venda = selecionada;
    selecionada = null;
    try {
        await requisitar('/api/vendas/' + venda.id, 'DELETE', { versao: venda.versao });
        mensagem('Venda excluída com sucesso!');
    } catch (erro) {
        mensagem(erro.message, true);
    }
    await carregar(pagina);
});

anterior.addEventListener('click', () => carregar(pagina - 1));
proxima.addEventListener('click', () => carregar(pagina + 1));
filtros.addEventListener('submit', evento => {
    evento.preventDefault();
    mensagem('');
    consulta = new URLSearchParams(new FormData(filtros));
    carregar();
});
filtros.addEventListener('reset', () => {
    mensagem('');
    consulta = new URLSearchParams();
    carregar();
});

const aviso = sessionStorage.getItem('aviso-venda');
if (aviso) {
    mensagem(aviso);
    sessionStorage.removeItem('aviso-venda');
}
carregar();
