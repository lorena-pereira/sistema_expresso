# Sistema Expresso

Sistema web para gerenciamento de uma carpintaria, desenvolvido para facilitar o cadastro e a administração de informações relacionadas às atividades da empresa.

## Tecnologias utilizadas

**Frontend**
- HTML5
- CSS3
- JavaScript

**Backend**
- Node.js
- Express.js
- MySQL
- mysql2
- bcrypt
- express-session

**Banco de dados**
- MySQL

## Pré-requisitos

Antes de executar o projeto, instale:

- [Node.js](https://nodejs.org/)
- [MySQL](https://dev.mysql.com/downloads/)
- [Git](https://git-scm.com/)

Também é recomendado utilizar o Visual Studio Code para editar o projeto.

## Instalação e configuração

### 1. Clonar o repositório

Abra o terminal e execute:

```bash
git clone URL_DO_REPOSITORIO
```

Entre na pasta do projeto:

```bash
cd NOME_DA_PASTA
```

Substitua `URL_DO_REPOSITORIO` pelo endereço do repositório no GitHub e `NOME_DA_PASTA` pelo nome da pasta criada.

### 2. Configurar o banco de dados

Inicie o servidor MySQL e crie o banco de dados do projeto.

O nome utilizado pelo sistema é:

```sql
CREATE DATABASE IF NOT EXISTS carpintaria;
```

Depois, selecione o banco:

```sql
USE carpintaria;
```

Execute o script SQL de criação das tabelas do projeto antes de iniciar o backend.

**Importante:** o banco precisa conter as tabelas utilizadas pelo sistema, incluindo `Funcionario`, `Telefone_Funcionario`, `Usuario` e `Perfil_Acesso`.

### 3. Instalar as dependências

No terminal, entre na pasta do backend:

```bash
cd backend
```

Instale as dependências:

```bash
npm install
```

Esse comando instalará automaticamente as bibliotecas necessárias com base no `package.json`.

### 4. Configurar as variáveis de ambiente

Dentro da pasta `backend`, crie um arquivo chamado `.env`, utilizando o arquivo `.env.example` como referência.

Configure as credenciais do banco de dados:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=SUA_SENHA_MYSQL
DB_NAME=carpintaria
SESSION_SECRET=SUA_CHAVE_SECRETA
```

#### Como gerar o SESSION_SECRET?

O `SESSION_SECRET` é uma chave utilizada pelo `express-session` para assinar os cookies de sessão dos usuários.

**Cada desenvolvedor deve gerar sua própria chave secreta.** Não é necessário solicitar essa chave a outro integrante da equipe.

Para gerar uma chave segura, abra o terminal e execute:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

O comando retornará uma sequência aleatória de 64 caracteres hexadecimais, semelhante a:

```text
a4f8c2e9b73d1056f0a82c4d91e5b637...
```

Copie o resultado completo e substitua `SUA_CHAVE_SECRETA` no arquivo `.env`:

```env
SESSION_SECRET=COLE_AQUI_A_CHAVE_GERADA
```

Salve o arquivo.

**Importante:**
- Não compartilhe sua chave secreta no GitHub.
- Nunca envie o arquivo `.env` para o repositório.
- Utilize uma chave aleatória e diferente para cada ambiente.
- Mantenha a mesma chave entre reinicializações do servidor para preservar a validade das assinaturas dos cookies de sessão.
- Alterar a chave invalida os cookies de sessão assinados com a chave anterior, exigindo que os usuários façam login novamente.

Após configurar o `.env`, continue para a próxima etapa de instalação.
### 5. Criar os usuários administradores iniciais

Após configurar o banco de dados e o `.env`, execute:

```bash
node --env-file=.env scripts/criar-admin.js
```

Esse script cria as contas administrativas iniciais para o ambiente de desenvolvimento.

### 6. Criar um usuário funcionário para testes (opcional)

Para criar uma conta de funcionário destinada aos testes de permissões, execute:

```bash
node --env-file=.env scripts/criar-funcionario-teste.js
```

Esse script utiliza um funcionário previamente cadastrado no banco de dados. Portanto, o registro correspondente precisa existir antes de sua execução.

A criação manual de usuários por scripts não é necessária para o funcionamento normal do cadastro: o sistema já permite criar uma conta de acesso junto com o cadastro de um novo funcionário.

### 7. Iniciar o servidor

Ainda dentro da pasta `backend`, execute:

```bash
node --watch --env-file=.env src/server.js
```

A opção `--watch` reinicia automaticamente o servidor quando arquivos monitorados são alterados.

Depois que o servidor iniciar, abra no navegador o endereço local configurado pelo projeto.

Por exemplo, se estiver utilizando a porta 3000:

```text
http://localhost:3000
```

## Autenticação e controle de acesso

O sistema utiliza autenticação baseada em sessões.

As senhas são armazenadas no banco de dados utilizando hash gerado com `bcrypt`, evitando o armazenamento de senhas em texto puro.

Existem dois perfis de acesso:

| Perfil | Permissões |
|---|---|
| Administrador | Acesso às operações administrativas, incluindo gerenciamento de funcionários e clientes |
| Funcionário | Acesso às operações de clientes autorizadas pelo backend |

As permissões são verificadas pelo servidor antes da execução das operações protegidas.

## Cadastro de funcionários

O cadastro de funcionários permite:

- Registrar informações pessoais e profissionais.
- Registrar telefone e endereço.
- Definir salário, comissão e data de admissão.
- Criar opcionalmente uma conta de acesso ao sistema.
- Definir login e senha durante a criação da conta.
- Editar informações cadastrais de funcionários existentes.

Ao selecionar **Criar usuário de acesso ao sistema**, o formulário solicita login e senha.

Caso a opção seja desmarcada, o funcionário será cadastrado normalmente, mas sem uma conta para acessar o sistema.

O backend utiliza transações MySQL para garantir a consistência dos registros envolvidos no cadastro.

## Estrutura principal do projeto

```text
Sistema-Expresso/
├── backend/
│   ├── db/
│   │   └── db.js
│   ├── scripts/
│   │   ├── criar-admin.js
│   │   └── criar-funcionario-teste.js
│   ├── src/
│   │   ├── controllers/
│   │   ├── middlewares/
│   │   ├── routes/
│   │   └── server.js
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── frontend/
│   ├── css/
│   ├── html/
│   └── javascript/
├── .gitignore
└── README.md
```

## Observações importantes

- Não envie arquivos `.env` ao repositório.
- Não envie a pasta `node_modules`.
- Mantenha `package.json` e `package-lock.json` versionados.
- Execute `npm install` após clonar o projeto.
- Configure o banco de dados antes de iniciar o servidor.
- Os scripts de criação de usuários iniciais são destinados ao ambiente de desenvolvimento.
- Em produção, utilize HTTPS, credenciais seguras e uma configuração apropriada para armazenamento de sessões.

## Status do projeto

**Em desenvolvimento.**

Funcionalidades já implementadas incluem cadastro e gerenciamento de clientes e funcionários, autenticação por sessões, controle de permissões nas APIs e criação opcional de contas de acesso para funcionários.

## Sprint 2 — RF021: Cadastrar Produto

O módulo **Produtos e Estoque** abre a listagem de produtos, com acesso ao formulário **Cadastrar Produto**. Tipo, modelo, custo e preço sugerido são obrigatórios. A madeira pode ficar em branco quando não se aplica, e o saldo inicial é opcional.

A estrutura atual da tabela `Produto` também define `nome` e `medida` como `NOT NULL`. Por isso, o formulário solicita adicionalmente **Nome do produto** e **Unidade de medida** para que o cadastro seja compatível com o banco existente.

### Rotas adicionadas

- `GET /api/modelos-produto`: carrega os modelos cadastrados para o campo Modelo.
- `GET /api/produtos?pagina=1`: apresenta a listagem básica de produtos em páginas de 10 registros.
- `POST /api/produtos`: valida os dados e cadastra o produto no MySQL.

As rotas exigem sessão autenticada e permitem os perfis `Administrador` e `Funcionario`, conforme os perfis já utilizados pelo projeto.

### Preparação do banco de dados

A funcionalidade utiliza as tabelas `Produto` e `Modelo` já presentes no `backend/schema.sql`. É necessário que a tabela `Modelo` contenha registros para preencher o seletor de modelos.

Foi incluída a migração opcional `backend/migrations/2026-11-10-produto-unico.sql`, que cria uma restrição para impedir duplicidade de produto com o mesmo nome, tipo, madeira e modelo. Execute-a **uma única vez** no banco `carpintaria`, depois de verificar que a consulta inicial do arquivo não retorna duplicidades. A rotina da API também verifica duplicidade antes da inserção.

**Atenção:** o `backend/schema.sql` começa com `DROP DATABASE IF EXISTS carpintaria`. Não execute esse arquivo sobre um banco que contenha dados que devam ser preservados.

### Testes

Na pasta `backend`, execute:

```bash
npm test
```

Os testes automatizados validam regras de entrada e controladores usando um banco simulado, sem exigir conexão MySQL. A gravação real deve ser conferida localmente com o banco configurado no arquivo `backend/.env`.

## Gerenciar estoque

Em **Produtos**, selecione um produto e abra **Ações → Gerenciar estoque** nos detalhes. A tela mostra o saldo total e permite cadastrar entradas com quantidade, data e local, pesquisar registros, editar e excluir com confirmação.

- Cada registro usa a unidade de medida definida no produto. O saldo inicial informado no cadastro aparece como um registro próprio.
- Quantidades em metros aceitam até três casas decimais. Quantidades em unidades são inteiras. A unidade de medida de um produto pode ser alterada quando o total das entradas está zerado.
- A quantidade dos produtos existentes é importada como **Saldo inicial**, com data e local em branco. Ao editar esse registro, informe a data e o local correspondentes.
- As telas de produtos e estoque exibem o saldo disponível para vendas. Alterações nas entradas precisam preservar as quantidades já comprometidas. A desativação de um produto exige que o estoque físico esteja zerado, incluindo as quantidades reservadas. Os perfis `Administrador` e `Funcionario` usam as mesmas permissões do módulo de Produtos.

Para um banco existente, aplique `backend/migrations/2026-11-15-estoque.sql` e depois `backend/migrations/2026-11-15-quantidade-decimal.sql` antes de iniciar a nova versão. Se a tabela `Produto` ainda não tiver a coluna `status`, aplique também `backend/migrations/2026-11-12-status-produto.sql`.

Em instalações novas, `backend/schema.sql` já inclui a estrutura e os saldos de exemplo.

## Vendas (RF013 a RF016)

No painel inicial, **Vendas** permite cadastrar, editar, pesquisar e excluir pedidos com os perfis Administrador e Funcionário. A pesquisa combina cliente, produto, valor líquido, desconto, data da venda, entrega prevista e status. Cada página exibe até dez pedidos.

O cadastro sugere o valor bruto a partir dos preços e quantidades dos produtos e permite informar um valor negociado. O desconto é em reais e o pedido armazena o valor líquido. Pedidos pendentes ou em andamento reservam estoque. A conclusão mantém a quantidade indisponível para outras vendas. Cancelar ou excluir o pedido libera a quantidade que ele comprometeu. Ao editar um pedido, o saldo disponível limita a quantidade adicional.

A exclusão exige confirmação e marca o pedido como **Excluída**, preservando itens e parcelas. Para consultar esses pedidos, selecione o status **Excluída** na pesquisa. Como a tabela `Parcela` registra recebimentos, uma venda com pagamentos iniciados e soma recebida inferior ao valor líquido tem pagamento pendente e sua exclusão é bloqueada.

Para ativar a integração em um banco existente, aplique uma vez a migração `backend/migrations/2026-12-02-vendas-estoque.sql`. Se a migração `backend/migrations/2026-11-26-vendas.sql` ainda não foi aplicada, execute-a primeiro. A integração preserva o saldo já registrado e passa a contabilizar os itens novos e os acréscimos nas vendas antigas. Instalações novas já incluem essas alterações em `backend/schema.sql`.
