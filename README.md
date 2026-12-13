# Sistema de Reconciliação Financeira

<div align="center">

![Deploy Frontend](https://img.shields.io/github/actions/workflow/status/biasantana-dev/sistema-reconciliacao-financeira/deploy-pages.yml?branch=main&label=Deploy%20Frontend&style=for-the-badge&logo=githubpages)
![Deploy API Azure](https://img.shields.io/github/actions/workflow/status/biasantana-dev/sistema-reconciliacao-financeira/main_api-recon-bia.yml?branch=main&label=Deploy%20API%20Azure&style=for-the-badge&logo=githubactions)
![Licença MIT](https://img.shields.io/github/license/biasantana-dev/sistema-reconciliacao-financeira?style=for-the-badge&color=6B75DB)

**Automação de conferência entre vendas do sistema e extratos bancários, com visão consolidada ou filtrada por lote.**

[Acessar o Sistema Online](https://biasantana-dev.github.io/sistema-reconciliacao-financeira/) · [Reportar Problema](https://github.com/biasantana-dev/sistema-reconciliacao-financeira/issues)

</div>

---

## Sobre o projeto

Conferir se tudo o que foi vendido no sistema realmente caiu certo na conta bancária é uma tarefa repetitiva e fácil de dar erro quando feita na mão em planilhas. 

Este projeto automatiza esse processo de ponta a ponta: você sobe o arquivo `.csv` das vendas e o `.csv` do extrato bancário, e o sistema cruza os registros em lote em poucos segundos — mostrando o que bateu certinho, onde houve diferença de valor ou prazo e quais lançamentos estão faltando de um lado ou do outro.

---

## Tecnologias e ferramentas

**Frontend** 
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)

**Backend & Banco de Dados**
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white)

**Infraestrutura & Deploy**
![Microsoft Azure](https://img.shields.io/badge/Microsoft_Azure-0078D4?style=for-the-badge)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?style=for-the-badge&logo=githubpages&logoColor=white)

---

## Arquitetura em produção

Frontend e backend funcionam de forma desacoplada, com deploy automático via **GitHub Actions** a cada push na branch `main`:

```text
┌────────────────────┐      HTTPS       ┌──────────────────────────┐
│     Navegador      │ ───────────────▶ │       GitHub Pages       │
│  (Interface Web)   │                  │  (Frontend Vanilla JS)   │
└────────────────────┘                  └──────────────────────────┘
                                                     │
                                             Fetch API (JSON)
                                                     ▼
┌────────────────────┐   Conexão SSL    ┌──────────────────────────┐
│   Azure Database   │ ◀─────────────── │    Azure App Service     │
│      (MySQL)       │                  │   (API Node.js/Express)  │
└────────────────────┘                  └──────────────────────────┘
```

* **Frontend (`frontend/`):** Interface dark mode responsiva feita com HTML5, CSS3, JavaScript puro (ES Modules) e **Chart.js**, publicada no **GitHub Pages**.
* **Backend (`backend/`):** API REST em **Node.js** e **Express**, usando `multer` para receber os arquivos e `csv-parser` para leitura dos dados, hospedada no **Azure App Service**.
* **Banco de Dados (`database/`):** **MySQL** no **Azure Database for MySQL**, estruturado em 4 tabelas relacionais (`lotes_reconciliacao`, `vendas_sistema`, `extrato_bancario` e `resultado_reconciliacao`).

---

## O que dá para fazer no sistema

### 1. Importação e validação de arquivos
Arraste e solte os arquivos `.csv` de vendas e extrato bancário. Antes mesmo de enviar para o servidor, a tela já valida o formato dos arquivos e confere se todas as colunas obrigatórias estão presentes.

### 2. Cruzamento automático por lote
Cada importação cria um **lote de conciliação** no banco e classifica automaticamente cada registro em um destes 5 cenários:

| Classificação | O que significa na prática |
| :--- | :--- |
| **Match Perfeito** | Pedido encontrado no banco com a mesma data e o mesmo valor. |
| **Divergência de Valor** | Pedido encontrado na mesma data, mas o valor recebido foi diferente do esperado (ex.: taxas descontadas). |
| **Divergência de Data** | O valor bateu, mas a compensação no banco caiu em outra data. |
| **Ausente no Banco** | Venda registrada no sistema, mas sem pagamento correspondente no extrato. |
| **Ausente no Sistema** | Valor entrou no extrato bancário, mas não existe pedido vinculado no sistema. |

### 3. Análise, relatórios e gestão de lotes

* **Dashboard Executivo:** Mostra volume conciliado, taxa de conformidade, divergências abertas, impacto financeiro, gráfico diário (*Vendas vs. Extrato*), distribuição por status e as 5 maiores divergências.
* **Relatórios Gerenciais:** Separa **perdas a apurar** (faltou receber), **sobras não identificadas** (entrou sem venda) e **pendências de prazo**, com filtro por tipo e exportação em `.csv`.
* **Filtro por Lote ou Consolidado:** Tanto no Dashboard quanto nos Relatórios, dá para alternar entre a visão geral (somando todas as importações) ou isolar um lote específico.
* **Histórico e Exclusão em Cascata:** Lista todas as transações já cruzadas e permite excluir lotes antigos — apagando automaticamente vendas, extratos e resultados vinculados àquela remessa (`ON DELETE CASCADE`).

---

## Principais rotas da API

| Método | Rota | O que faz |
| :--- | :--- | :--- |
| `POST` | `/api/reconciliacao` | Recebe os dois CSVs, cria o lote e salva vendas e extratos no MySQL |
| `POST` | `/api/executar-reconciliacao` | Roda o motor de cruzamento nos registros pendentes e grava os resultados |
| `GET` | `/api/dashboard?loteId=` | Retorna KPIs, série diária, distribuição e top 5 divergências (geral ou por lote) |
| `GET` | `/api/relatorios?loteId=` | Retorna balanço de perdas/sobras, categorias e lista detalhada de divergências |
| `GET` | `/api/historico` | Lista todo o histórico de transações já cruzadas no sistema |
| `GET` | `/api/lotes` | Lista todos os lotes importados com total de cruzamentos e divergências |
| `DELETE` | `/api/lotes/:id` | Exclui um lote específico e apaga seus registros vinculados em cascata |

---

## Estrutura de pastas

```text
sistema-reconciliacao-financeira/
├── .github/workflows/       # Esteiras de CI/CD (GitHub Pages e Azure Web App)
├── backend/
│   ├── src/
│   │   ├── config/db.js     # Pool de conexão com o MySQL (suporte a SSL)
│   │   └── services/        # Queries SQL (dbService) e regras de cruzamento (reconciliacaoService)
│   ├── server.js            # Rotas da API REST e configuração de CORS
│   └── package.json
├── database/
│   └── schema.sql           # Script de criação das tabelas e chaves estrangeiras
└── frontend/
    ├── css/                 # Estilização modular da interface
    ├── js/
    │   ├── ui/              # Lógica de Dashboard, Relatórios e Histórico
    │   ├── app.js           # Upload, stepper, filtros e navegação
    │   └── config.js        # Alternância automática entre localhost e API no Azure
    └── index.html
```

---

## Formato dos arquivos CSV para teste

Para testar o sistema online ou localmente, os arquivos `.csv` devem usar vírgula como separador e seguir estes cabeçalhos:

**1. Arquivo de Vendas (`vendas.csv`)**
```csv
id_pedido,data_venda,valor_esperado
PED-201,2026-12-10,450.00
PED-202,2026-12-11,300.00
PED-203,2026-12-12,520.00
```

**2. Arquivo de Extrato Bancário (`extrato.csv`)**
```csv
codigo_transacao_banco,data_compensacao,valor_recebido
BNC-9001,2026-12-10,450.00
BNC-9002,2026-12-11,285.00
BNC-9003,2026-12-13,340.00
```

---

## Como rodar na sua máquina

### Pré-requisitos
* **Node.js** (v18 ou superior)
* **MySQL** rodando localmente (ou instância na nuvem)

### Passo a passo

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/biasantana-dev/sistema-reconciliacao-financeira.git
   cd sistema-reconciliacao-financeira
   ```

2. **Crie o banco de dados:**
   Execute o script `database/schema.sql` no seu MySQL para criar o banco e as 4 tabelas com os relacionamentos.

3. **Configure as variáveis de ambiente do backend:**
   Entre na pasta `backend`, crie um arquivo `.env` baseado no `.env.example` e preencha os dados do seu banco:
   ```env
   PORT=3000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=seu_usuario
   DB_PASSWORD=sua_senha
   DB_NAME=reconciliacao_financeira
   DB_SSL=false
   FRONTEND_URL=http://127.0.0.1:5500
   ```

4. **Instale as dependências e suba a API:**
   ```bash
   cd backend
   npm install
   npm start
   ```

5. **Abra o frontend:**
   Abra o arquivo `frontend/index.html` usando uma extensão como o **Live Server** no VS Code. Quando roda em `localhost` ou `127.0.0.1`, o `config.js` aponta automaticamente para `http://localhost:3000`.

---

## Autora

Feito por **Beatriz Santana** — [GitHub](https://github.com/biasantana-dev)
