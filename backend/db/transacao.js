export async function executarTransacao(pool, executar, { leituraConfirmada = false } = {}) {
    const conexao = await pool.getConnection();

    try {
        if (leituraConfirmada) {
            await conexao.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        }
        await conexao.beginTransaction();
        const resultado = await executar(conexao);
        await conexao.commit();
        return resultado;
    } catch (erro) {
        await conexao.rollback();
        throw erro;
    } finally {
        conexao.release();
    }
}
