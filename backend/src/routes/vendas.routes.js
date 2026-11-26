import { Router } from 'express';
import { permitirPerfis } from '../middlewares/auth.middleware.js';
import { validarId } from '../validators/produtos.validator.js';
import { ErroVenda } from '../validators/vendas.validator.js';
import { listarVendas, obterVenda, salvarVenda, excluirVenda } from '../controllers/vendas.controller.js';

const router = Router();
router.use(permitirPerfis('Administrador', 'Funcionario'));
router.param('id', (req, res, next, valor) => {
    req.vendaId = validarId(valor);
    if (!req.vendaId) return next(new ErroVenda('Identificação da venda inválida.'));
    next();
});

router.get('/', listarVendas);
router.post('/', salvarVenda);
router.get('/:id', obterVenda);
router.put('/:id', salvarVenda);
router.delete('/:id', excluirVenda);

router.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    if (erro instanceof ErroVenda) return res.status(erro.status).json({ success: false, message: erro.message });
    if (erro.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, message: 'Esta venda já foi cadastrada. Consulte a listagem.' });
    }
    if (erro.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({ success: false, message: 'Um produto vinculado a uma troca precisa permanecer na venda.' });
    }
    console.error('Erro no módulo de Vendas:', erro);
    res.status(500).json({ success: false, message: 'Não foi possível concluir a operação de venda.' });
});

export default router;
