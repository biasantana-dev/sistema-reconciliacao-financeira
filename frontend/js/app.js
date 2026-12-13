// importando o arquivo de dashboard 
import { carregarDashboard, inicializarEventosDashboard } from "./ui/dashboard.js";
import { carregarRelatorios, inicializarEventosRelatorios } from './ui/relatorios.js';
import { carregarHistorico, inicializarEventosHistorico } from './ui/historico.js';
import { API_BASE_URL } from './config.js';

document.addEventListener('DOMContentLoaded', () => {
   // selecão dos elementos do DOM
   const form = document.querySelector('#formReconciliacao');
   const inputVendas = document.querySelector('#input-vendas');
   const inputExtrato = document.querySelector('#input-extrato');
   const uploadVendas = document.querySelector('.upload-vendas');
   const uploadExtrato = document.querySelector('.upload-extrato');
   const btnExecutar = document.querySelector('.btn-executar');
   const requisitosValidacao = document.querySelectorAll('.requisitos-validacao li');
   const passosStepper = document.querySelectorAll('.step');
   const etapaProcessando = document.querySelector('#etapa-processando');
   const etapaResultado = document.querySelector('#etapa-resultados');
   const btnNovaReconciliacao = document.querySelector('#btn-nova-reconciliacao');
   const kpiTotal = document.querySelector('#kpi-total');
   const kpiTaxa = document.querySelector('#kpi-taxa');
   const kpiDivergencias = document.querySelector('#kpi-divergencias');
   const tabelaBody = document.querySelector('#tabela-resultado-body');
   const btnAtualizarDashboard = document.querySelector('#btn-atualizar-dashboard');
   const btnAtualizarRelatorio = document.querySelector('#btn-atualizar-relatorio');
   const btnAtualizarHistorico = document.querySelector('#btn-atualizar-historico');

   // objeto pra armazenar o estado dos arquivos selecionados
   const estadoArquivos = { vendas: null, extrato: null };

   // função auxiliar de formatação de tamanho
   function formatarTamanho(bytes) {
      if (bytes === 0) return '0 Bytes';

      if (bytes < (1024 * 1024)) {
         const KB = bytes / 1024;
         return KB.toFixed(2) + 'KB';
      } else {
         const MB = bytes / (1024 * 1024);
         return MB.toFixed(2) + 'MB';
      }
   }

   // ouvintes de evento nos inputs
   inputVendas.addEventListener('change', e => {
      const arquivo = e.target.files[0];

      if (arquivo) {
         estadoArquivos.vendas = arquivo;

         // chama a função pra atualizar o card na tela
         atualizarStatusCard(uploadVendas, arquivo, 'vendas');
      }
   });

   inputExtrato.addEventListener('change', e => {
      const arquivo = e.target.files[0];

      if (arquivo) {
         estadoArquivos.extrato = arquivo;

         // chama a função pra atualizar o card na tela
         atualizarStatusCard(uploadExtrato, arquivo, 'extrato');
      }
   });

   // função pra atualizar o visual do card
   function atualizarStatusCard(cardElement, arquivo, tipo) {
      const fileStatus = cardElement.querySelector('.file-status');
      const fileName = cardElement.querySelector('.file-name');
      const fileSize = cardElement.querySelector('.file-size');

      if (arquivo) {
         fileName.textContent = arquivo.name; // adicionar nome do arquivo na tela
         if (fileSize) fileSize.textContent = formatarTamanho(arquivo.size); // adicionar tamanho do arquivo na tela
         fileStatus.classList.add('sucesso');

         estadoArquivos[tipo] = arquivo; // adiciona o 'tipo' no obj com o valor do arquivo
      } else {
         fileName.textContent = 'Nenhum arquivo';
         fileSize.textContent = '-';
         fileStatus.classList.remove('sucesso');

         estadoArquivos[tipo] = null; // adicionar o 'tipo' no obj com o valor nulo
      }

      // chamar a validação do checklist sempre que o card mudar
      validarRequisitos();
   }

   // colunas que o sistema espera encontrar na primeira linha do CSV
   const colunasVendasEsperadas = ['id_pedido', 'data_venda', 'valor_esperado'];
   const colunasExtratoEsperadas = ['codigo_transacao_banco', 'data_compensacao', 'valor_recebido'];

   // função pra validar a checklist de requisitos
   async function validarRequisitos() {
      // valida o formato .csv
      const vendasValido = estadoArquivos.vendas && estadoArquivos.vendas.name.toLowerCase().endsWith('.csv');
      const extratoValido = estadoArquivos.extrato && estadoArquivos.extrato.name.toLowerCase().endsWith('.csv');

      if (vendasValido && extratoValido) {
         requisitosValidacao[0].classList.add('requisitos-ok');
      } else {
         requisitosValidacao[0].classList.remove('requisitos-ok');
      }

      // validas colunas obrigatórias
      if (estadoArquivos.vendas && estadoArquivos.extrato) {
         const vendasOk = await verificarColunasCSV(estadoArquivos.vendas, colunasVendasEsperadas);
         const extratoOk = await verificarColunasCSV(estadoArquivos.extrato, colunasExtratoEsperadas);

         if (vendasOk && extratoOk) {
            requisitosValidacao[1].classList.add('requisitos-ok');
         } else {
            requisitosValidacao[1].classList.remove('requisitos-ok');
         }
      } else {
         requisitosValidacao[1].classList.remove('requisitos-ok');
      }

      const tudoPronto = vendasValido && extratoValido && requisitosValidacao[1].classList.contains('requisitos-ok');
      btnExecutar.classList.toggle('pronto', Boolean(tudoPronto));
   }

   // função pra configurar drag e drop 
   function configurarDragAndDrop(cardElement, inputElement, tipo) {
      // previnir o comportamento padrão do navegador ao arrastar sobre a caixa
      ['dragenter', 'dragover'].forEach(eventName => {
         cardElement.addEventListener(eventName, e => {
            e.preventDefault();
            e.stopPropagation();

            cardElement.classList.add('dragover');
         });
      });

      // previnir o comportamento e remover o destaque visual ao sair ou soltar
      ['dragleave', 'drop'].forEach(eventName => {
         cardElement.addEventListener(eventName, e => {
            e.preventDefault();
            e.stopPropagation();

            cardElement.classList.remove('dragover');
         });
      });

      // capturar o arquivo solto na caixa
      cardElement.addEventListener('drop', e => {
         const arquivo = e.dataTransfer.files[0];

         if (arquivo) {
            inputElement.files = e.dataTransfer.files;
            atualizarStatusCard(cardElement, arquivo, tipo)
         }
      });
   }

   configurarDragAndDrop(uploadVendas, inputVendas, 'vendas');
   configurarDragAndDrop(uploadExtrato, inputExtrato, 'extrato');

   form.addEventListener('submit', async e => {
      e.preventDefault();

      if (!estadoArquivos.vendas || !estadoArquivos.extrato) {
         alert('Por favor, selecione os dois arquivos (.csv) antes de executar.');
         return;
      }

      const formData = new FormData();
      formData.append('vendas', estadoArquivos.vendas);
      formData.append('extrato', estadoArquivos.extrato);

      // aplicar o estado de carregamento no botao
      const textoOriginalBotao = btnExecutar.innerHTML;
      btnExecutar.disabled = true;
      btnExecutar.innerHTML = '<span>Cruzando dados...</span>';

      // avança o stepper pra etapa 2 (cruzamento de dados)
      irParaEtapa(2);

      try {
         // garantir que o usuário veja o spinner por pelo menos 1.5 segundo
         const tempoMinimoLoading = new Promise(resolve => setTimeout(resolve, 2600));

         // enviar os arquivos csv pra serem salvos no mySQL
         const processarNoServidor = async () => {
            const resUpload = await fetch(`${API_BASE_URL}/api/reconciliacao`, {
               method: 'POST',
               body: formData
            });
            if (!resUpload.ok) throw new Error(`Erro no upload: ${resUpload.status}`);

            // dispara o motor de cruzamento
            const resMotor = await fetch(`${API_BASE_URL}/api/executar-reconciliacao`, {
               method: 'POST'
            });
            if (!resMotor.ok) throw new Error(`Erro no cruzamento: ${resMotor.status}`);

            return resMotor.json();
         }

         // executa o servidor e o cronômetro em paralelo e pega o retorno do servidor
         const [dados] = await Promise.all([processarNoServidor(), tempoMinimoLoading]);

         renderizarResultados(dados);
         await carregarOpcoesLotes();
         irParaEtapa(3);

      } catch (erro) {
         console.error('Erro na requisição', erro);
         alert('Falha ao processar os arquivos no servidor.');

         // em caso de erro, volta pra etapa 1
         irParaEtapa(1);

      } finally {
         btnExecutar.disabled = false;
         btnExecutar.innerHTML = textoOriginalBotao;
      }
   });

   //função pra verificação de colunas obrigatórias
   function verificarColunasCSV(arquivo, colunasEsperadas) {
      return new Promise((resolve) => {
         const leitor = new FileReader();

         leitor.onload = e => {
            const texto = e.target.result;

            // pega a primeira linha e limpa espaços/quebras 
            const primeiraLinha = texto.split('\n')[0].toLowerCase();

            // verifica se TODAS as colunas esperadas estão presente na primeira linha
            const temTodasColunas = colunasEsperadas.every(coluna => primeiraLinha.includes(coluna.toLowerCase()));

            resolve(temTodasColunas);
         }

         // pra ler só o início do arquivo em texto
         leitor.readAsText(arquivo);
      });
   }

   // função pra atualizar as etapas 
   function irParaEtapa(numeroEtapa) {
      passosStepper.forEach((passo, index) => {
         const numeroDoPasso = index + 1; // como o index começa com 0, somar mais um pra ficar: 1, 2 e 3
         const badge = passo.querySelector('.step-badge');

         if (numeroDoPasso < numeroEtapa) {
            passo.classList.add('completed');
            passo.classList.remove('active');
            if (badge) badge.textContent = '✓';

         } else if (numeroDoPasso === numeroEtapa) {
            passo.classList.add('active');
            passo.classList.remove('completed');
            if (badge) badge.textContent = numeroDoPasso;

         } else {
            passo.classList.remove('active', 'completed');
            if (badge) badge.textContent = numeroDoPasso;
         }
      });


      form.classList.add('oculto');
      etapaProcessando.classList.add('oculto');
      etapaResultado.classList.add('oculto');

      if (numeroEtapa === 1) {
         form.classList.remove('oculto');
      } else if (numeroEtapa === 2) {
         etapaProcessando.classList.remove('oculto');
      } else {
         etapaResultado.classList.remove('oculto');
      }
   }

   /// função pra formatar as datas
   function formatarDataBR(data) {
      if (!data) return '—';
      const d = new Date(data);
      if (isNaN(d.getTime()) || d.getUTCFullYear() < 1970) return '—';
      return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
   }

   function renderizarDataCelula(data) {
      const formatada = formatarDataBR(data);
      return formatada === '—' ? '<span class="data-vazia">—</span>' : formatada;
   }

   // traduzir o enum pra um texto e classe de cor
   const mapaStatusUI = {
      MATCH_PERFEITO: { texto: 'Match Perfeito', classe: 'match' },
      DIFERENCA_VALOR: { texto: 'Divergência de Valor', classe: 'aviso' },
      DIFERENCA_DATA: { texto: 'Divergência de Data', classe: 'prazo' },
      NAO_ENCONTRADO_NO_BANCO: { texto: 'Ausente no Banco', classe: 'alerta' },
      NAO_ENCONTRADO_NO_SISTEMA: { texto: 'Ausente no Sistema', classe: 'indigo' }
   };

   //função pra renderizar na tela o resultado do cruzamento
   function renderizarResultados(dados) {
      const lista = dados.resultados || [];
      const totalItens = lista.length;
      const acertos = lista.filter(item => item.tipo_resultado === 'MATCH_PERFEITO').length;
      const qtdDivergencias = dados.totalDivergencias ?? (totalItens - acertos);

      const btnTodos = document.querySelector('.filtro-pill[data-filtro="TODOS"]');
      const btnDivergencias = document.querySelector('.filtro-pill[data-filtro="DIVERGENCIAS"]');
      const btnMatch = document.querySelector('.filtro-pill[data-filtro="MATCH"]');

      if (btnTodos) {
         btnTodos.classList.add('active');
         btnTodos.textContent = `Todos (${totalItens})`;
      }

      if (btnDivergencias) {
         btnDivergencias.classList.remove('active');
         btnDivergencias.textContent = `Divergências (${qtdDivergencias})`;
      }

      if (btnMatch) {
         btnMatch.classList.remove('active');
         btnMatch.textContent = `Conciliados (${acertos})`;
      }

      // soma o valor recebido dos itens com MATCH_PERFEITO
      const totalReconciliacao = lista.filter(item => item.tipo_resultado === 'MATCH_PERFEITO').reduce((acc, item) => acc + Number(item.valor_recebido || 0), 0);

      const taxaMatch = totalItens > 0 ? ((acertos / totalItens) * 100).toFixed(1) : '0.0';

      // atualiza kpis
      kpiTotal.textContent = totalReconciliacao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      kpiDivergencias.textContent = qtdDivergencias;
      kpiTaxa.textContent = `${taxaMatch}%`;
      kpiTaxa.parentElement.style.setProperty('--taxa', `${taxaMatch}%`);

      // subtitulos e cor das divergencias 
      const subTotal = document.querySelector('#kpi-total-sub');
      const subDiv = document.querySelector('#kpi-div-sub');
      const subTaxa = document.querySelector('#kpi-taxa-sub');
      const contadorEl = document.querySelector('#contador-registros');

      if (subTotal) subTotal.textContent = `${acertos} de ${totalItens} transações validadas`;
      if (subTaxa) subTaxa.textContent = taxaMatch === '100.0' ? 'Conciliação integral sem perdas' : 'Baseado no volume cruzado';
      if (contadorEl) contadorEl.textContent = `${totalItens} ${totalItens === 1 ? 'registro' : 'registros'}`;

      if (qtdDivergencias > 0) {
         kpiDivergencias.classList.add('alerta');
         kpiDivergencias.classList.remove('sucesso');
         if (subDiv) subDiv.textContent = 'Requer revisão manual';
      } else {
         kpiDivergencias.classList.remove('alerta');
         kpiDivergencias.classList.add('sucesso');
         if (subDiv) subDiv.textContent = 'Nenhuma inconsistência detectada';
      }

      // reseta o visual dos botões de filtro pra 'Todos' a cada nova reconciliação
      document.querySelectorAll('.filtro-pill').forEach(btn => {
         btn.classList.toggle('active', btn.dataset.filtro === 'TODOS');
      })

      // Renderiza linhas da tabela
      tabelaBody.innerHTML = '';

      lista.forEach(item => {
         const tr = document.createElement('tr');
         tr.dataset.status = item.tipo_resultado;

         const dataVendaHTML = renderizarDataCelula(item.data_venda);
         const dataExtratoHTML = renderizarDataCelula(item.data_compensacao);
         const valorEsperadoFormatado = Number(item.valor_esperado || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
         const valorRecebidoFormatado = Number(item.valor_recebido || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

         const statusInfo = mapaStatusUI[item.tipo_resultado] || { texto: item.tipo_resultado, classe: 'aviso' };

         // pra destacar o campo que divergiu entre sistema e banco
         const idPrincipal = item.id_pedido || item.codigo_transacao_banco || 'Sem identificação';
         const idSecundario = item.id_pedido ? (item.codigo_transacao_banco || 'Sem transação') : 'Sem pedido';

         // pra destacar o campo que divergiu entre sistema e banco
         const classeDataExtrato = item.tipo_resultado === 'DIFERENCA_DATA' ? 'celula-prazo' : '';
         const classeValorRecebido = item.tipo_resultado === 'DIFERENCA_VALOR' ? 'celula-aviso' : '';

         // injetar os dados na tabela
         tr.innerHTML = `
              <td>
                  <div class="celula-ids">
                     <span class="id-principal">${idPrincipal}</span>
                     <span class="id-secundario">${idSecundario}</span>
                  </div>
               </td>
               <td class="col-data">${dataVendaHTML}</td>
               <td class="col-data ${classeDataExtrato}">${dataExtratoHTML}</td>
               <td class="col-numero">${valorEsperadoFormatado}</td>
               <td class="col-numero valor-destaque ${classeValorRecebido}">${valorRecebidoFormatado}</td>
               <td class="col-status">
                  <span class="badge-status ${statusInfo.classe}">${statusInfo.texto}</span>
               </td>
         `;

         tabelaBody.appendChild(tr);
      });
   }

   async function atualizarComFeedback(botao, funcaoCarregar, seletorAlvo) {
      if (!botao) return;

      // adiciona a classe de carregamento e desabilita o botão
      botao.classList.add('atualizando');
      botao.disabled = true;

      try {
         const tempoMinimo = new Promise(resolve => setTimeout(resolve, 400));
         await Promise.all([funcaoCarregar(), tempoMinimo]);

      } finally {
         botao.classList.remove('atualizando');
         botao.disabled = false;
      }
   }

   // função pra carregar as opções de lotes no select
   async function carregarOpcoesLotes() {
      try {
         const resposta = await fetch(`${API_BASE_URL}/api/lotes`);
         if (!resposta.ok) return;

         const dados = await resposta.json();
         const lotes = Array.isArray(dados) ? dados : (dados.lotes || []); // garantir que seja um array

         // atualizar os selects de lote no dashboard e relatorio
         const seletores = [
            {
               menu: document.getElementById('menu-dropdown-lote-dashboard'),
               input: document.getElementById('filtro-lote-dashboard'),
               texto: document.getElementById('texto-dropdown-lote-dashboard')
            },
            {
               menu: document.getElementById('menu-dropdown-lote-relatorio'),
               input: document.getElementById('filtro-lote-relatorio'),
               texto: document.getElementById('texto-dropdown-lote-relatorio')
            }
         ];

         seletores.forEach(({ menu, input, texto }) => {
            if (!menu || !input || !texto) return;


            const valorAtual = input.value || 'TODOS';
            const loteAindaExiste = valorAtual === 'TODOS' || lotes.some(l => String(l.id) === valorAtual) // verifica se o valor atual ainda existe na lista de lotes
            const selecionado = loteAindaExiste ? valorAtual : 'TODOS';

            if (!loteAindaExiste) {
               input.value = 'TODOS';
               texto.textContent = 'Todos os lotes (Consolidado)';
            }

            menu.innerHTML = `
               <li class="dropdown-item ${selecionado === 'TODOS' ? 'active' : ''}"
                  data-value="TODOS" role="option" aria-selected="${selecionado === 'TODOS'}">
                  Todos os lotes (Consolidado)
               </li>
            `;

            lotes.forEach(lote => {
               const [dataParte] = String(lote.criado_em || '').split(' ');
               const [ano, mes, dia] = dataParte.split('-');
               const dataFormatada = `${dia}/${mes}/${ano}`;
               const label = dataFormatada ? `Lote #${lote.id} (${dataFormatada})` : `Lote #${lote.id}`; // se nao tiver data, mostra só o id do lote
               const ativo = String(lote.id) === selecionado;

               const li = document.createElement('li');
               li.className = `dropdown-item ${ativo ? 'active' : ''}`;
               li.dataset.value = String(lote.id);
               li.setAttribute('role', 'option');
               li.setAttribute('aria-selected', String(ativo));
               li.textContent = label;
               menu.appendChild(li);
            });
         });
      } catch (erro) {
         console.error('Erro ao carregar opções de lotes:', erro);
      }
   }

   // ouvintes de evento nos botoes de atualizar
   btnAtualizarDashboard?.addEventListener('click', () => 
      atualizarComFeedback(btnAtualizarDashboard, async () => {
         await carregarOpcoesLotes();
         await carregarDashboard();
      })
   );

   btnAtualizarRelatorio?.addEventListener('click', () => 
      atualizarComFeedback(btnAtualizarRelatorio, async () => {
         await carregarOpcoesLotes();
         await carregarRelatorios();
      })
   );

   btnAtualizarHistorico?.addEventListener('click', () => atualizarComFeedback(btnAtualizarHistorico, carregarHistorico));

   // ouvinte dos botoes de filtro 
   document.querySelectorAll('.filtro-pill').forEach(botao => {
      botao.addEventListener('click', () => {
         document.querySelectorAll('.filtro-pill').forEach(b => b.classList.remove('active'));
         botao.classList.add('active');

         const filtro = botao.dataset.filtro;
         const linhas = tabelaBody.querySelectorAll('tr');
         let visiveis = 0;

         linhas.forEach(tr => {
            const isMatch = tr.dataset.status === 'MATCH_PERFEITO';
            const mostrar =
               filtro === 'TODOS' ||
               (filtro === 'MATCH' && isMatch) ||
               (filtro === 'DIVERGENCIAS' && !isMatch);

            tr.style.display = mostrar ? '' : 'none';
            if (mostrar) visiveis++;
         });

         const contadorEl = document.querySelector('#contador-registros');
         if (contadorEl) {
            contadorEl.textContent = `${visiveis} ${visiveis === 1 ? 'registro' : 'registros'}`;
         }
      });
   });

   // ouvinte de evencto no btnNovaReconciliacao 
   btnNovaReconciliacao.addEventListener('click', () => {
      form.reset();

      atualizarStatusCard(uploadVendas, null, 'vendas');
      atualizarStatusCard(uploadExtrato, null, 'extrato');

      irParaEtapa(1);
   });

   // navegação entre abas na sidebar
   document.querySelectorAll('.nav-sidebar a[data-view]').forEach(link => {
      link.addEventListener('click', async e => {
         e.preventDefault();
         if (link.classList.contains('active')) return;
         const viewAlvo = link.dataset.view;

         document.querySelectorAll('.nav-sidebar a').forEach(a => a.classList.remove('active'));
         link.classList.add('active');

         // rolar a tela pro topo da página
         window.scrollTo({ top: 0, behavior: 'instant' });

         document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('oculto'));
         document.querySelector(`#view-${viewAlvo}`).classList.remove('oculto');

         if (viewAlvo === 'dashboard') {
            await carregarOpcoesLotes();
            await carregarDashboard();
         } 

         if (viewAlvo === 'relatorios') {
            await carregarOpcoesLotes();
            await carregarRelatorios();
         } 

         if (viewAlvo === 'historico') await carregarHistorico();
      });
   });

   inicializarEventosDashboard();
   inicializarEventosRelatorios();
   inicializarEventosHistorico();
   carregarOpcoesLotes();
});