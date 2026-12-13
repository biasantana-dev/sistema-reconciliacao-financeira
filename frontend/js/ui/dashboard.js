let chartEvolucao = null;
let chartStatus = null;

import { API_BASE_URL } from '../config.js';

const formatarMoeda = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const mapaBadges = {
   DIFERENCA_VALOR: { texto: 'Divergência de Valor', classe: 'aviso' },
   DIFERENCA_DATA: { texto: 'Divergência de Data', classe: 'prazo' },
   NAO_ENCONTRADO_NO_BANCO: { texto: 'Ausente no Banco', classe: 'alerta' },
   NAO_ENCONTRADO_NO_SISTEMA: { texto: 'Ausente no Sistema', classe: 'indigo' }
};

// exportar dashboard pra o arquivo app.js
export async function carregarDashboard() {
   try {
      const loteId = document.getElementById('filtro-lote-dashboard')?.value || 'TODOS';
      const query = loteId !== 'TODOS' ? `?loteId=${encodeURIComponent(loteId)}` : '';

      const resposta = await fetch(`${API_BASE_URL}/api/dashboard${query}`);
      if (!resposta.ok) throw new Error('Falha ao buscar métricas.');

      const dados = await resposta.json();
      atualizarKPIs(dados.kpis);
      renderizarGraficosEvolucao(dados.evolucao_diaria);
      renderizarGraficoStatus(dados.distribuicao);
      renderizarTabelaDivergencias(dados.maiores_divergencias);

   } catch (erro) {
      console.log('Erro no Dashboard:', erro);
   }
}

export function inicializarEventosDashboard() {
   const dropdown = document.getElementById('dropdown-lote-dashboard');
   const btnTrigger = document.getElementById('btn-dropdown-lote-dashboard');
   const menu = document.getElementById('menu-dropdown-lote-dashboard');
   const inputHidden = document.getElementById('filtro-lote-dashboard');
   const textoSelecionado = document.getElementById('texto-dropdown-lote-dashboard');

   if(!dropdown || !btnTrigger || !menu) return; // verifica se os elementos existem antes de adicionar eventos

   btnTrigger.addEventListener('click', e => {
      e.stopPropagation();
      const estaAberto = !menu.classList.contains('oculto');
      menu.classList.toggle('oculto', estaAberto); // alterna a visibilidade do menu
      dropdown.classList.toggle('aberto', !estaAberto); 
      btnTrigger.setAttribute('aria-expanded', String(!estaAberto));
   });

   menu.addEventListener('click', async e => {
      const item = e.target.closest('.dropdown-item'); // verifica se o clique foi em um item do dropdown
      if (!item) return;

      const valor = item.dataset.value;
      
      if (inputHidden) inputHidden.value = valor;
      if (textoSelecionado) textoSelecionado.textContent = item.textContent.trim(); // atualiza o texto do btn com o item selecionado

      menu.querySelectorAll('.dropdown-item').forEach(el => {
         const ativo = el === item; // verifica se o item atual é o selecionado
         el.classList.toggle('active', ativo); 
         el.setAttribute('aria-selected', String(ativo));
      });

      menu.classList.add('oculto'); // fecha o menu
      dropdown.classList.remove('aberto');
      btnTrigger.setAttribute('aria-expanded', 'false');

      await carregarDashboard(); // recarrega o dashboard com novo filtro
   });

   document.addEventListener('click', e => {
      // fecha o dropdown se clicar fora dele
      if (!dropdown.contains(e.target)) { 
         menu.classList.add('oculto');
         dropdown.classList.remove('aberto');
         btnTrigger.setAttribute('aria-expanded', 'false');
      }
   });
}  

// ataualizar os kpis de forma dinamica
function atualizarKPIs(kpis) {
   document.querySelector('#dash-kpi-volume').textContent = formatarMoeda(kpis.volume_conciliado);
   document.querySelector('#dash-kpi-volume-sub').textContent = `${kpis.total_match} de ${kpis.total_transacoes} transações validadas`;
   document.querySelector('#dash-kpi-taxa').textContent = `${kpis.taxa_conformidade}%`;
   document.querySelector('#dash-kpi-divergencias').textContent = kpis.total_divergencias;
   document.querySelector('#dash-kpi-impacto').textContent = formatarMoeda(kpis.impacto_divergente);
}

// montar os graficos do dashboard
function renderizarGraficosEvolucao(serie) {
   const ctx = document.querySelector('#grafico-evolucao').getContext('2d');
   if (chartEvolucao) chartEvolucao.destroy();

   chartEvolucao = new Chart(ctx, {
      type: 'bar',
      data: {
         labels: serie.map(item => item.data),
         datasets: [
            {
               label: 'Vendas (Sistema)',
               data: serie.map(item => item.vendas),
               backgroundColor: '#6B75DB',
               hoverBackgroundColor: '#858EE8',
               borderRadius: 6,
            },

            {
               label: 'Extrato (Banco)',
               data: serie.map(item => item.extrato),
               backgroundColor: '#6AB88A',
               hoverBackgroundColor: '#7ED49E',
               borderRadius: 6,
            }
         ]
      },
      options: {
         responsive: true,
         maintainAspectRatio: false,
         plugins: { legend: { display: false } },
         scales: {
            x: {
               grid: { display: false },
               ticks: { color: '#94a3b8', font: { size: 11 } }
            },

            y: {
               grid: { color: 'rgba(255, 255, 255, 0.05)' },
               ticks: { color: '#94a3b8', font: { size: 11 } }
            }
         }
      }
   });
}

function renderizarGraficoStatus(dist) {
   const ctx = document.querySelector('#grafico-status').getContext('2d');
   if (chartStatus) chartStatus.destroy();

   chartStatus = new Chart(ctx, {
      type: 'doughnut',
      data: {
         labels: ['Match Perfeito', 'Dif. Data', 'Dif. Valor', 'Ausente Banco', 'Ausente Sistema'],
         datasets: [{
            data: [
               dist.MATCH_PERFEITO,
               dist.DIFERENCA_DATA,
               dist.DIFERENCA_VALOR,
               dist.NAO_ENCONTRADO_NO_BANCO,
               dist.NAO_ENCONTRADO_NO_SISTEMA
            ],
            backgroundColor: ['#6AB88A', '#7CAEC9', '#D9B472', '#D88C90', '#7E87DC'],
            borderColor: '#1F2432',
            borderWidth: 2
         }]
      },

      options: {
         responsive: true,
         maintainAspectRatio: false,
         cutout: '68%',
         plugins: {
            legend: {
               position: 'right',
               labels: { color: '#CBD5E1', boxWidth: 10, padding: 12, font: { size: 11 } }
            }
         }
      }
   });
}

// montar tabela de divergencia
function renderizarTabelaDivergencias(lista) {
   const tbody = document.querySelector('#dash-tabela-divergencias');
   tbody.innerHTML = '';

   if (!lista || lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; opacity: 0.6; padding: 18px"> Nenhuma divergência registrada até o momento.</td></tr>';
      return;
   }

   lista.forEach(item => {
      const info = mapaBadges[item.tipo_resultado] || { texto: item.tipo_resultado, classe: 'aviso' };
      const idPrincipal = item.id_pedido || item.codigo_transacao_banco || 'Sem identificação';
      const idSecundario = item.id_pedido
         ? (item.codigo_transacao_banco || 'Sem transação')
         : 'Sem pedido';

      const diferencaAbsoluta = Math.abs(Number(item.valor_diferenca || 0));
      const tr = document.createElement('tr');
      tr.innerHTML = `
      <td>
         <div class="celula-ids">
            <span class="id-principal">${idPrincipal}</span>
            <span class="id-secundario">${idSecundario}</span>
         </div>
      </td>
      <td><span class="badge-status ${info.classe}">${info.texto}</span></td>
      <td class="col-numero">${formatarMoeda(item.valor_esperado)}</td>
      <td class="col-numero ${item.tipo_resultado === 'DIFERENCA_VALOR' ? 'valor-destaque celula-aviso' : ''}">${formatarMoeda(item.valor_recebido)}</td>
      <td class="col-numero valor-destaque">${formatarMoeda(diferencaAbsoluta)}</td>
   `;

      tbody.appendChild(tr);
   });
}