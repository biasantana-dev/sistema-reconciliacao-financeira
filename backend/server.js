// importaçao das bibliotecas (dependências)
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const csv = require('csv-parser');
const { Readable } = require('stream'); // módulo nativo do node
const db = require('./src/config/db');
const { inserirVendas, inserirExtrato, inserirResultados, obterDadosDashboard, obterDadosRelatorio, obterHistoricoReconciliacoes, criarLote, excluirLote, listarLotes } = require('./src/services/dbService');
const { executarReconciliacao } = require('./src/services/reconciliacaoService');

// inicialização do app
const app = express();
const PORT = process.env.PORT || 3000; // porta onde o servidor vai rodar localmente

// middleware (seguranças e tradutores da api)
const origensPermitidas = (process.env.FRONTEND_URL || 'http://127.0.0.1:5500')
   .split(',') //  
   .map(url => url.trim())
   .filter(Boolean);


app.use(cors({
   origin: function (origin, callback) {

      //permite chamadas sem Origin (Azure, curl, Postman) ou origens autorizadas
      if (!origin || origensPermitidas.includes(origin)) {
         return callback(null, true); 
      }

      return callback(new Error(`Origem não permitida pelo CORS: ${origin}`));
   }
}));

// configuração do multer pra guardar os arquivos na memoria ram
const upload = multer({
   storage: multer.memoryStorage(), // armazena os arquivos na memoria
   limits: { fileSize: 5 * 1024 * 1024 }, // limite de 5MB por arquivo
});

// função pra transformar o buffer da memória em array de objs JS
const lerCSV = (buffer) => {
   return new Promise((resolve, reject) => {
      const resultados = [];
      const stream = Readable.from(buffer); // transforma a memória num fluxo de dados

      stream.pipe(csv()) // passa os dados pelo tradutor CSV 
         .on('data', (linha) => {
            const temDados = Object.values(linha).some(valor => valor && valor.trim() !== '');
            if (temDados) resultados.push(linha);
         }) // a cada linha lida, guarda no array
         .on('end', () => resolve(resultados)) // quando terminar, devolve o array
         .on('error', (erro) => reject(erro)); // se der erro avisa
   });
}

// rota de teste 
app.get('/', (req, res) => {
   res.status(200).json({
      status: 'Online',
      msg: 'API de Reconciliação Financeira rodando com sucesso!'
   });
});

// rota POST: onde o upload acontece
// upload.fields bloqueia arquivos não solicitados e espera nomes especificos
app.post('/api/reconciliacao', upload.fields([
   { name: 'vendas', maxCount: 1 },
   { name: 'extrato', maxCount: 1 }
]), async (req, res) => {

   // validação de segurança: o usuário mandou os dois arquivos???
   if (!req.files || !req.files.vendas || !req.files.extrato) {
      return res.status(400).json({
         erro: 'Por favor, envie os dois arquivos CSV: "vendas" e "extrato".'
      });
   }

   try {
      //pegar os buffers 
      const vendasBuffer = req.files.vendas[0].buffer;
      const extratoBuffer = req.files.extrato[0].buffer;

      // mandar pra função ler e esperar await o resultado
      const arrayVendas = await lerCSV(vendasBuffer);
      const arrayExtrato = await lerCSV(extratoBuffer);

      const idLote = await criarLote({
         arquivoVendas: req.files.vendas[0].originalname,
         arquivoExtrato: req.files.extrato[0].originalname,
         totalVendas: arrayVendas.length,
         totalExtrato: arrayExtrato.length
      });

      // dispara as duas gravações ao mesmo tempo no mySQL
      await Promise.all([
         inserirVendas(arrayVendas, idLote),
         inserirExtrato(arrayExtrato, idLote)
      ]);

      // confirmando gravação
      res.status(200).json({
         msg: 'Arquivos processados e salvos no banco de dados com sucesso!',
         totalVendas: arrayVendas.length,
         totalExtrato: arrayExtrato.length,
         idLote: idLote
      });

   } catch (erro) {
      console.error(erro);
      res.status(500).json({ erro: 'Falha ao processar a leitura dos arquivos CSV.' })
   }
});

// rota POST: pra disparar o cruzamento de dados
app.post('/api/executar-reconciliacao', async (req, res) => {
   try {
      const resultadosProntos = await executarReconciliacao();

      if (!resultadosProntos || resultadosProntos.length === 0) {
         return res.status(400).json({ erro: 'Nenhum dado encontrado para cruzar.' }); // pra ter certeza que o resultadosProntos tem algo pra adicionar no inserirResultado
      }

      // mandando os resultados pro banco de dados
      await inserirResultados(resultadosProntos);

      const itensDivergentes = resultadosProntos.filter(item => item.tipo_resultado !== 'MATCH_PERFEITO')

      res.status(200).json({
         msg: 'Reconciliação executada com sucesso!',
         totalCruzamentos: resultadosProntos.length,
         totalDivergencias: itensDivergentes.length,
         divergencias: itensDivergentes,
         resultados: resultadosProntos
      });

   } catch (erro) {
      console.error(erro);
      res.status(500).json({ erro: 'Falha ao executar motor de reconciliação.' });
   }
});


// função auxiliar pra extrair o id do lote da query string
function extrairIdLote (loteId) {
   if (!loteId || loteId === 'TODOS') return null; // se não tiver id ou for "TODOS", retorna null pra pegar todos os lotes

   const id = Number(loteId);

   if (!Number.isInteger(id) || id <=0) return NaN; // se não for numero inteiro positivo, retorna NaN

   return id;
}

// rota get: dados consolidados no dashboard
app.get('/api/dashboard', async (req, res) => {
   try {
      const idLote = extrairIdLote(req.query.loteId); // pega o id do lote da query string

      if (Number.isNaN(idLote)) return res.status(400).json({ erro: 'O parâmetro loteId deve ser um inteiro positivo.' });

      const dados = await obterDadosDashboard(idLote); // se idLote for null, pega todos os lotes
      res.status(200).json(dados);

   } catch (erro) {
      console.error('Erro ao buscar dados do dashboard:', erro);
      res.status(500).json({ erro: 'Falha ao carregar indicadores do dashboard.' });
   }
});

// rota get: relatório gerencial de perdas, pendencias e divergencias
app.get('/api/relatorios', async (req, res) => {
   try {
      const idLote = extrairIdLote(req.query.loteId);

      if (Number.isNaN(idLote)) return res.status(400).json({ erro: 'O parâmetro loteId deve ser um inteiro positivo.' });

      const relatorio = await obterDadosRelatorio(idLote);
      res.status(200).json(relatorio);

   } catch (erro) {
      console.error('Erro ao gerar relatório gerencial:', erro);
      res.status(500).json({ erro: 'Falha ao carregar relatório gerencial.' });
   }
});

// rota get: histórico completo de reconciliacoes
app.get('/api/historico', async (req, res) => {
   try {
      const historico = await obterHistoricoReconciliacoes();
      res.status(200).json(historico);

   } catch (erro) {
      console.error('Erro ao buscar histórico de reconciliações:', erro);
      res.status(500).json({ erro: 'Falha ao carregar histórico.' });
   }
});

// rota get: listar lotes de reconciliação
app.get('/api/lotes', async (req, res) => {
   try {
      const lotes = await listarLotes();
      res.status(200).json(lotes);

   } catch (erro) {
      console.error('Erro ao listar lotes de reconciliação:', erro);
      res.status(500).json({ erro: 'Falha ao listar lotes.' });
   }
});

// rota delete: excluir lote de reconciliação
app.delete('/api/lotes/:id', async (req, res) => {
   const id = Number(req.params.id);

   if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ erro: 'ID de lote inválido.' });
   }

   try {
      const excluiu = await excluirLote(id);

      if (!excluiu) {
         return res.status(404).json({ erro: 'Lote não encontrado.' });
      }

      res.status(200).json({ msg: 'Lote e registros vinculados removidos com sucesso.' });

   } catch (erro) {
      console.error('Erro ao excluir lote de reconciliação:', erro);
      res.status(500).json({ erro: 'Falha ao excluir lote.' });
   }
});

// ligando o motor
app.listen(PORT, () => {
   console.log(`Servidor rodando na porta ${PORT}`);
   console.log(`Acesse: http://localhost:${PORT}`);
});