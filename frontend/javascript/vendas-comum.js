export const situacoes = {
    PENDENTE: 'Pendente',
    EM_ANDAMENTO: 'Em andamento',
    CONCLUIDO: 'Concluída',
    CANCELADO: 'Cancelada',
    EXCLUIDA: 'Excluída'
};

export function preencherStatus(select, incluirExcluidas = false) {
    for (const [valor, rotulo] of Object.entries(situacoes)) {
        if (valor !== 'EXCLUIDA' || incluirExcluidas) select.add(new Option(rotulo, valor));
    }
}

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = valor => formato.format(valor);

export async function requisitar(url, metodo = 'GET', corpo) {
    const resposta = await fetch(url, {
        method: metodo,
        cache: 'no-store',
        headers: corpo ? { 'Content-Type': 'application/json' } : {},
        body: corpo ? JSON.stringify(corpo) : undefined
    });
    if (resposta.status === 401) window.location.replace('/html/login.html');
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.message || 'Não foi possível concluir a operação.');
    return dados;
}

export function mensagem(texto, erro = false) {
    const aviso = document.getElementById('mensagem');
    aviso.textContent = texto;
    aviso.hidden = !texto;
    aviso.classList.toggle('erro', erro);
    if (erro) aviso.scrollIntoView({ block: 'nearest' });
}
