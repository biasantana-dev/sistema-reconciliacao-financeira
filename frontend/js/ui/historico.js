let historicoCache = [];

import { API_BASE_URL } from '../config.js';

const formatarMoeda = (valor) => {
   return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const formatarDataBR = (dataISO) => {
   if (!dataISO) return '-';
   const parteData = String(dataISO).split('T')[0];
   const [ano, mes, dia] = parteData.split('-');
   return `${dia}/${mes}/${ano}`;
};

const mapaStatusHistorico = {
   MATCH_PERFEITO: { texto: 'Match Perfeito', classe: 'match' },
   NAO_ENCONTRADO_NO_BANCO: { texto: 'Ausente no Banco', classe: 'alerta' },
   DIFERENCA_VALOR: { texto: 'Diferença de Valor', classe: 'aviso' },
   NAO_ENCONTRADO_NO_SISTEMA: { texto: 'Ausente no Sistema', classe: 'indigo' },
   DIFERENCA_DATA: { texto: 'Diferença de Data', classe: 'prazo' }
};

// função pra obter os registros filtrados com base nos filtros aplicados
const obterRegistrosFiltrados = () => {
   const termo = (document.getElementById('busca-historico')?.value || '').toLowerCase();
   const status = document.getElementById('filtro-status-historico')?.value || 'TODOS';
   const dataSelecionada = document.getElementById('filtro-data-historico')?.value || '';

   const btnLimpar = document.getElementById('btn-limpar-filtros-historico');
   if (btnLimpar) {
      const temFiltroAtivo = termo !== '' || status !== 'TODOS' || dataSelecionada !== '';
      btnLimpar.classList.toggle('oculto', !temFiltroAtivo);
   }

   return historicoCache.filter((item) => {
      const bateStatus = status === 'TODOS' || item.tipo_resultado === status;

      const pedido = (item.id_pedido || '').toLowerCase();
      const transacao = (item.codigo_transacao_banco || '').toLowerCase();
      const idReg = String(item.id || '');

      // verifica se o termo de busca bate com algum dos campos relevantes
      const bateBusca = termo === '' || pedido.includes(termo) || transacao.includes(termo) || idReg.includes(termo);


      const dataVenda = item.data_venda ? String(item.data_venda).split('T')[0] : '';
      const dataBanco = item.data_compensacao ? String(item.data_compensacao).split('T')[0] : '';

      // verifica se a data selecionada bate com a data de venda ou a data do banco
      const bateData = dataSelecionada === '' || dataVenda === dataSelecionada || dataBanco === dataSelecionada;

      return bateStatus && bateBusca && bateData;
   });
};

const renderizarTabelaHistorico = (lista) => {
   const tbody = document.getElementById('tbody-historico-itens');
   const contador = document.getElementById('hist-contador-registros');
   const resumoVolume = document.getElementById('hist-resumo-volume');

   const volumeTotal = lista.reduce((acc, item) => {
      const base = item.valor_recebido > 0 ? item.valor_recebido : item.valor_esperado;
      return acc + Number(base || 0);
   }, 0);

   if (contador) contador.textContent = `${lista.length} ${lista.length === 1 ? 'registro encontrado' : 'registros encontrados'}`;
   if (resumoVolume) resumoVolume.textContent = `Volume movimentado: ${formatarMoeda(volumeTotal)}`;
   if (!lista || lista.length === 0) {
      tbody.innerHTML = '<tr><td class="texto-vazio" colspan="8">Nenhum registro encontrado para os filtros aplicados.</td></tr>';
      return;
   }

   tbody.innerHTML = lista.map((item, index) => {
      const statusInfo = mapaStatusHistorico[item.tipo_resultado] || { texto: item.tipo_resultado, classe: 'aviso' };

      // determina os identificadores principais e secundarios pra exibiçao
      const idPrincipal = item.id_pedido || item.codigo_transacao_banco || 'Sem identificação';
      const idSecundario = item.id_pedido ? (item.codigo_transacao_banco || 'Sem transação') : 'Sem pedido';

      const diferencaAbsoluta = Math.abs(Number(item.valor_diferenca || 0));
      const classeDiferenca = diferencaAbsoluta > 0 ? 'col-numero valor-destaque' : 'col-numero';
      const classeDataBanco = item.tipo_resultado === 'DIFERENCA_DATA' ? 'celula-prazo' : '';
      const classeValorRecebido = item.tipo_resultado === 'DIFERENCA_VALOR' ? 'valor-destaque celula-aviso' : '';
      const codigoRegistro = `#${String(item.id).padStart(3, '0')}`;
      const atraso = Math.min(index * 18, 240);

      const renderizarDataCelula = (dataISO) => {
         const formatada = formatarDataBR(dataISO);
         return formatada === '-' ? '<span class="data-vazia">—</span>' : formatada;
      };

      return `
         <tr class="animar-entrada" style="animation-delay: ${atraso}ms">
            <td><span class="id-registro-tag">${codigoRegistro}</span></td>
            <td>
               <div class="celula-ids">
                  <span class="id-principal">${idPrincipal}</span>
                  <span class="id-secundario">${idSecundario}</span>
               </div>
            </td>
            <td class="col-data">${renderizarDataCelula(item.data_venda)}</td>
<td class="col-data ${classeDataBanco}">${renderizarDataCelula(item.data_compensacao)}</td>
            <td class="col-numero">${formatarMoeda(item.valor_esperado)}</td>
            <td class="col-numero ${classeValorRecebido}">${formatarMoeda(item.valor_recebido)}</td>
            <td class="${classeDiferenca}">${formatarMoeda(diferencaAbsoluta)}</td>
            <td class="col-status">
               <span class="badge-status ${statusInfo.classe}">${statusInfo.texto}</span>
            </td>
         </tr>
      `;
   }).join('');
};

const atualizarListaFiltrada = () => {
   renderizarTabelaHistorico(obterRegistrosFiltrados());
};

async function carregarLotes() {
   const container = document.getElementById('lista-lotes-container');
   if (!container) return;

   container.innerHTML = '<p class="texto-vazio">Carregando lotes...</p>';

   try {
      const resposta = await fetch(`${API_BASE_URL}/api/lotes`);
      if (!resposta.ok) throw new Error('Falha ao buscar lotes');

      const lotes = await resposta.json();

      if (!lotes || lotes.length === 0) {
         container.innerHTML = '<p class="texto-vazio">Nenhum lote importado até o momento.</p>';
         return;
      }

      container.innerHTML = lotes.map(lote => `
         <div class="lote-item">
            <div class="lote-info">
               <span class="lote-titulo">Lote #${lote.id} · ${lote.arquivo_vendas} + ${lote.arquivo_extrato}</span>
               <span class="lote-meta">
                  Importado em ${lote.criado_em} · ${lote.total_cruzamentos} registros (${lote.total_divergencias} divergências)
               </span>
            </div>
            <button type="button" class="btn-excluir-lote" data-id="${lote.id}">
               Excluir
            </button>
         </div>
      `).join('');

   } catch (erro) {
      console.error('Erro ao carregar lotes:', erro);
      container.innerHTML = '<p class="texto-vazio">Não foi possível carregar os lotes.</p>';
   }
}

// função pra excluir lote e atualizar a lista de lotes na tela
async function excluirLoteUI(id, botao) {
   const confirmou = window.confirm(`Tem certeza que deseja excluir o Lote #${id}? Todos os registros vinculados a essa importação serão removidos.`);

   if (!confirmou) return;

   // desabilita o botao e mostra feedback visual
   if (botao) {
      botao.disabled = true;
      botao.textContent = 'Excluindo...';
   }

   try {
      const resposta = await fetch(`${API_BASE_URL}/api/lotes/${id}`, { method: 'DELETE' });

      if (!resposta.ok) {
         // 
         const erroDados = await resposta.json().catch(() => ({}));
         throw new Error(erroDados.erro || 'Falha ao excluir lote.');
      }

      await Promise.all([
         carregarLotes(),
         carregarHistorico()
      ]);

   } catch (erro) {
      console.error('Erro ao excluir lote:', erro);
      alert(erro.message);

      if (botao) {
         botao.disabled = false;
         botao.textContent = 'Excluir';
      }
   }
}

export async function carregarHistorico() {
   try {
      const resposta = await fetch(`${API_BASE_URL}/api/historico`);
      if (!resposta.ok) throw new Error('Falha ao buscar histórico de reconciliações.');

      // atualiza o cache com os dados recebidos da API
      historicoCache = await resposta.json();
      atualizarListaFiltrada();
   } catch (erro) {
      console.log('Erro ao carregar histórico:', erro);
   }
}

// funçao pra inicializar os eventos do historico
export function inicializarEventosHistorico() {
   const inputBusca = document.getElementById('busca-historico');
   const inputData = document.getElementById('filtro-data-historico');
   const btnLimpar = document.getElementById('btn-limpar-filtros-historico');

   const dropdown = document.getElementById('dropdown-filtro-historico');
   const btnTrigger = document.getElementById('btn-dropdown-historico');
   const menu = document.getElementById('menu-dropdown-historico');
   const textoSelecionado = document.getElementById('texto-dropdown-historico');
   const inputHidden = document.getElementById('filtro-status-historico');
   const itensMenu = document.querySelectorAll('#menu-dropdown-historico .dropdown-item');

   const modalLotes = document.getElementById('modal-lotes');
   const btnAbrirModal = document.getElementById('btn-abrir-modal');
   const btnFecharModal = document.getElementById('btn-fechar-modal');
   const listaLotesContainer = document.getElementById('lista-lotes-container');

   if (inputBusca) inputBusca.addEventListener('input', atualizarListaFiltrada);
   if (inputData) inputData.addEventListener('change', atualizarListaFiltrada);
   if (btnTrigger && menu && dropdown) {
      btnTrigger.addEventListener('click', e => {
         e.stopPropagation();

         const estaAberto = !menu.classList.contains('oculto');
         menu.classList.toggle('oculto', estaAberto);
         dropdown.classList.toggle('aberto', !estaAberto);
         btnTrigger.setAttribute('aria-expanded', String(!estaAberto));
      });

      // fecha o dropdown se clicar fora dele
      itensMenu.forEach(item => {
         // adiciona evento de clique em cada item do menu
         item.addEventListener('click', () => {
            itensMenu.forEach(el => {
               el.classList.remove('active');
               el.setAttribute('aria-selected', 'false');
            });

            item.classList.add('active');
            item.setAttribute('aria-selected', 'true');

            if (inputHidden) inputHidden.value = item.dataset.value;
            if (textoSelecionado) textoSelecionado.textContent = item.textContent.trim(); // atualiza o texto do botao com o item selecionado

            menu.classList.add('oculto');
            dropdown.classList.remove('aberto');
            btnTrigger.setAttribute('aria-expanded', 'false');

            atualizarListaFiltrada();
         });
      });

      // fecha o dropdown se clicar fora dele
      document.addEventListener('click', e => {
         if (!dropdown.contains(e.target)) {
            menu.classList.add('oculto');
            dropdown.classList.remove('aberto');
            btnTrigger.setAttribute('aria-expanded', 'false');
         }
      });
   }

   if (btnLimpar) {
      btnLimpar.addEventListener('click', () => {
         if (inputBusca) inputBusca.value = '';
         if (inputData) inputData.value = '';
         if (inputHidden) inputHidden.value = 'TODOS';
         if (textoSelecionado) textoSelecionado.textContent = 'Todos os status';

         itensMenu.forEach(el => {
            const todos = el.dataset.value === 'TODOS';
            el.classList.toggle('active', todos);
            el.setAttribute('aria-selected', String(todos));
         });

         atualizarListaFiltrada();
      });
   }

   if (modalLotes && btnAbrirModal && btnFecharModal && listaLotesContainer) {
      const fecharModal = () => modalLotes.classList.add('oculto');

      // abre modal e sempre busca a lista atualizada do banco
      btnAbrirModal.addEventListener('click', async () => {
         modalLotes.classList.remove('oculto');
         await carregarLotes();
      });

      // fecha no botao X
      btnFecharModal.addEventListener('click', fecharModal);

      // fecha ao clicar no fundo escuro fora da caixa do modal
      modalLotes.addEventListener('click', e => {
         if (e.target === modalLotes) fecharModal();
      });

      // fecha ao apertar ESC
      document.addEventListener('keydown', e => {
         if (e.key === 'Escape' && !modalLotes.classList.contains('oculto')) fecharModal();
      });

      listaLotesContainer.addEventListener('click', async e => {
         const btnExcluir = e.target.closest('.btn-excluir-lote');
         if (!btnExcluir) return;

         const idLote = btnExcluir.dataset.id;
         await excluirLoteUI(idLote, btnExcluir);
      });
   }
}