let itensCache = [];

import { API_BASE_URL } from '../config.js';

const formatarMoeda = (valor) => {
   return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const formatarDataBR = (dataISO) => {
   if (!dataISO) return '—';
   const parteData = String(dataISO).split('T')[0];
   const [ano, mes, dia] = parteData.split('-');
   if (!ano || !mes || !dia) return '—';
   return `${dia}/${mes}/${ano}`;
};

const renderizarDataCelula = (dataISO) => {
   const formatada = formatarDataBR(dataISO);
   return formatada === '—' ? '<span class="data-vazia">—</span>' : formatada;
};

const obterInfoCategoria = (tipo) => {
   const mapa = {
      NAO_ENCONTRADO_NO_BANCO: { texto: 'Ausente no Banco', classe: 'alerta' },
      DIFERENCA_VALOR: { texto: 'Diferença de Valor', classe: 'aviso' },
      NAO_ENCONTRADO_NO_SISTEMA: { texto: 'Ausente no Sistema', classe: 'indigo' },
      DIFERENCA_DATA: { texto: 'Diferença de Data', classe: 'prazo' }
   };

   return mapa[tipo] || { texto: tipo, classe: 'prazo' };
};

const aplicarFiltro = (valorFiltro) => {
   const inputHidden = document.getElementById('filtro-tipo-relatorio');
   const textoSelecionado = document.getElementById('texto-dropdown-relatorio');
   const itensMenu = document.querySelectorAll('#menu-dropdown-relatorio .dropdown-item');
   const barrasCategoria = document.querySelectorAll('.categoria-barra-item');

   if (inputHidden) inputHidden.value = valorFiltro;

   itensMenu.forEach(el => {
      const ativo = el.dataset.value === valorFiltro;
      el.classList.toggle('active', ativo);
      el.setAttribute('aria-selected', String(ativo));
      if (ativo && textoSelecionado) {
         textoSelecionado.textContent = el.textContent.trim();
      }
   });

   barrasCategoria.forEach(barra => {
      barra.classList.toggle('ativa', barra.dataset.tipo === valorFiltro);
   });

   renderizarTabelaItens(obterItensFiltrados());
};

const renderizarBalancoRelatorio = (resumo = {}) => {
   const perdas = Number(resumo.perdas_a_apurar || 0);
   const sobras = Number(resumo.sobras_nao_identificadas || 0);
   const prazo = Number(resumo.pendencias_prazo || 0);
   const liquido = Number((perdas - sobras).toFixed(2));

   document.getElementById('rel-balanco-perdas').textContent = formatarMoeda(perdas);
   document.getElementById('rel-balanco-sobras').textContent = formatarMoeda(sobras);
   document.getElementById('rel-balanco-prazo').textContent = formatarMoeda(prazo);

   const elLiquido = document.getElementById('rel-balanco-liquido');
   const sinal = liquido > 0 ? '+' : '';
   elLiquido.textContent = `${sinal}${formatarMoeda(liquido)}`;

   [
      document.getElementById('rel-balanco-perdas'),
      document.getElementById('rel-balanco-sobras'),
      document.getElementById('rel-balanco-prazo'),
      elLiquido
   ].forEach(el => {
      if (!el) return;
      el.classList.remove('animar-entrada');
      void el.offsetWidth;
      el.classList.add('animar-entrada');
   });
};

const renderizarBarrasCategorias = (categorias) => {
   const container = document.getElementById('rel-lista-categorias');
   if (!categorias || categorias.length === 0) {
      container.innerHTML = '<p class="texto-vazio">Nenhuma divergência consolidada até o momento.</p>';
      return;
   }

   const totalOcorrencias = categorias.reduce((acc, cat) => acc + Number(cat.quantidade || 0), 0);
   const filtroAtual = document.getElementById('filtro-tipo-relatorio')?.value || 'TODOS';

   container.innerHTML = categorias.map(cat => {
      const info = obterInfoCategoria(cat.tipo_resultado);
      const percentual = totalOcorrencias > 0 ? Math.round((cat.quantidade / totalOcorrencias) * 100) : 0;
      const valorExibicao = cat.tipo_resultado === 'DIFERENCA_DATA'
         ? formatarMoeda(cat.total_esperado)
         : formatarMoeda(cat.impacto_absoluto);
      const classeAtiva = filtroAtual === cat.tipo_resultado ? 'ativa' : '';

      return `
         <div class="categoria-barra-item ${classeAtiva}" data-tipo="${cat.tipo_resultado}" title="Clique para filtrar por ${info.texto}">
            <div class="categoria-barra-topo">
               <span class="categoria-barra-nome">${info.texto}</span>
               <span class="categoria-barra-meta">
                  <strong>${cat.quantidade}</strong> (${percentual}%) · ${valorExibicao}
               </span>
            </div>
            <div class="categoria-barra-trilho">
               <div class="categoria-barra-preenchimento" style="width: 0%" data-width="${percentual}%"></div>
            </div>
         </div>
      `;
   }).join('');

   container.querySelectorAll('.categoria-barra-item').forEach(barra => {
      barra.addEventListener('click', () => {
         const filtroAtual = document.getElementById('filtro-tipo-relatorio')?.value || 'TODOS';
         const novoFiltro = filtroAtual === barra.dataset.tipo ? 'TODOS' : barra.dataset.tipo;
         aplicarFiltro(novoFiltro);
      });
   });

   // requestAnimationFrame pra garantir que a animaçao de preenchimento da barra seja aplicada depois da renderizaçao do DOM
   requestAnimationFrame(() => {
      container.querySelectorAll('.categoria-barra-preenchimento').forEach(barra => {
         barra.style.width = barra.dataset.width;
      });
   });
};

const renderizarTabelaItens = (lista) => {
   const tbody = document.getElementById('tbody-relatorio-itens');
   const contador = document.getElementById('rel-contador-itens');

   if (contador) {
      contador.textContent = `Exibindo ${lista.length} ${lista.length === 1 ? 'ocorrência divergente' : 'ocorrências divergentes'}`;
   }

   if (!lista || lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="texto-vazio">Nenhuma ocorrência encontrada para o filtro selecionado.</td></tr>';
      return;
   }

   tbody.innerHTML = lista.map((item, index) => {
      const info = obterInfoCategoria(item.tipo_resultado);

      const idPrincipal = item.id_pedido || item.codigo_transacao_banco || 'Sem identificação';
      const idSecundario = item.id_pedido
         ? (item.codigo_transacao_banco || 'Sem transação')
         : 'Sem pedido';

      const diferencaAbsoluta = Math.abs(Number(item.valor_diferenca || 0));
      const classeDiferenca = diferencaAbsoluta > 0 ? 'col-numero valor-destaque' : 'col-numero';
      const classeDataBanco = item.tipo_resultado === 'DIFERENCA_DATA' ? 'celula-prazo' : '';
      const classeValorRecebido = item.tipo_resultado === 'DIFERENCA_VALOR' ? 'valor-destaque celula-aviso' : '';
      const atraso = Math.min(index * 22, 240);

      return `
         <tr class="animar-entrada" style="animation-delay: ${atraso}ms">
            <td>
               <div class="celula-ids">
                  <span class="id-principal">${idPrincipal}</span>
                  <span class="id-secundario">${idSecundario}</span>
               </div>
            </td>
            <td class="col-data">${renderizarDataCelula(item.data_venda)}</td>
            <td class="col-data ${classeDataBanco}">${renderizarDataCelula(item.data_compensacao)}</td>
            <td>
               <span class="badge-status ${info.classe}">${info.texto}</span>
            </td>
            <td class="col-numero">${formatarMoeda(item.valor_esperado)}</td>
            <td class="col-numero ${classeValorRecebido}">${formatarMoeda(item.valor_recebido)}</td>
            <td class="${classeDiferenca}">${formatarMoeda(diferencaAbsoluta)}</td>
         </tr>
      `;
   }).join('');
};

const obterItensFiltrados = () => {
   const filtro = document.getElementById('filtro-tipo-relatorio')?.value || 'TODOS';
   if (filtro === 'TODOS') return itensCache;
   return itensCache.filter(item => item.tipo_resultado === filtro);
};

const escaparCampoCSV = (valor) => {
   const str = String(valor ?? '');
   if (/[;"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
   }
   return str;
};

export const exportarDivergenciasCSV = () => {
   const lista = obterItensFiltrados();
   if (!lista.length) {
      alert('Não há divergências exibidas para exportar.');
      return;
   }

   const cabecalho = [
      'ID_Cruzamento',
      'ID_Pedido_Sistema',
      'Data_Venda',
      'Codigo_Transacao_Banco',
      'Data_Compensacao',
      'Tipo_Divergencia',
      'Valor_Esperado',
      'Valor_Recebido',
      'Valor_Diferenca'
   ];

   const linhas = lista.map(item => [
      item.id,
      item.id_pedido || '',
      item.data_venda ? String(item.data_venda).split('T')[0] : '',
      item.codigo_transacao_banco || '',
      item.data_compensacao ? String(item.data_compensacao).split('T')[0] : '',
      item.tipo_resultado,
      Number(item.valor_esperado || 0).toFixed(2).replace('.', ','),
      Number(item.valor_recebido || 0).toFixed(2).replace('.', ','),
      Number(item.valor_diferenca || 0).toFixed(2).replace('.', ',')
   ].map(escaparCampoCSV));

   const conteudoCSV = '\uFEFF' + [
      cabecalho.join(';'),
      ...linhas.map(linha => linha.join(';'))
   ].join('\n');

   const blob = new Blob([conteudoCSV], { type: 'text/csv;charset=utf-8;' });
   const url = URL.createObjectURL(blob);
   const link = document.createElement('a');
   const dataHoje = new Date().toISOString().split('T')[0];

   const loteId = document.getElementById('filtro-lote-relatorio')?.value || 'TODOS';
   const sufixoLote = loteId !== 'TODOS' ? `-lote-${loteId}` : ''; // 

   link.href = url;
   link.setAttribute('download', `recon-divergencias${sufixoLote}-${dataHoje}.csv`);
   document.body.appendChild(link);
   link.click();
   document.body.removeChild(link);
   URL.revokeObjectURL(url);
};

export async function carregarRelatorios() {
   try {
      const loteId = document.getElementById('filtro-lote-relatorio')?.value || 'TODOS';
      const query = loteId !== 'TODOS' ? `?loteId=${encodeURIComponent(loteId)}` : '';

      const resposta = await fetch(`${API_BASE_URL}/api/relatorios`);
      if (!resposta.ok) throw new Error('Falha ao buscar relatório gerencial.');

      const dados = await resposta.json();
      itensCache = dados.itens || [];

      renderizarBalancoRelatorio(dados.resumo_gerencial);
      renderizarBarrasCategorias(dados.categorias);
      renderizarTabelaItens(obterItensFiltrados());
   } catch (erro) {
      console.error('Erro ao carregar Relatórios:', erro);
   }
}

export function inicializarEventosRelatorios() {
   const dropdown = document.getElementById('dropdown-filtro-relatorio');
   const btnTrigger = document.getElementById('btn-dropdown-relatorio');
   const menu = document.getElementById('menu-dropdown-relatorio');
   const itensMenu = document.querySelectorAll('#menu-dropdown-relatorio .dropdown-item');

   const dropdownLote = document.getElementById('dropdown-lote-relatorio');
   const btnTriggerLote = document.getElementById('btn-dropdown-lote-relatorio');
   const menuLote = document.getElementById('menu-dropdown-lote-relatorio');
   const inputLote = document.getElementById('filtro-lote-relatorio');
   const textoLote = document.getElementById('texto-dropdown-lote-relatorio');

   const btnExportar = document.getElementById('btn-exportar-csv');

   if (btnTrigger && menu && dropdown) {
      btnTrigger.addEventListener('click', e => {
         e.stopPropagation();
         const estaAberto = !menu.classList.contains('oculto');
         menu.classList.toggle('oculto', estaAberto);
         dropdown.classList.toggle('aberto', !estaAberto);
         btnTrigger.setAttribute('aria-expanded', String(!estaAberto));
      });

      itensMenu.forEach(item => {
         item.addEventListener('click', () => {
            menu.classList.add('oculto');
            dropdown.classList.remove('aberto');
            btnTrigger.setAttribute('aria-expanded', 'false');

            aplicarFiltro(item.dataset.value);
         });
      });

      document.addEventListener('click', e => {
         if (!dropdown.contains(e.target)) {
            menu.classList.add('oculto');
            dropdown.classList.remove('aberto');
            btnTrigger.setAttribute('aria-expanded', 'false');
         }
      });
   }

   if (btnTriggerLote && menuLote && dropdownLote) {
      btnTriggerLote.addEventListener('click', e => {
         e.stopPropagation();
         const estaAberto = !menuLote.classList.contains('oculto');
         menuLote.classList.toggle('oculto', estaAberto);
         dropdownLote.classList.toggle('aberto', !estaAberto);
         btnTriggerLote.setAttribute('aria-expanded', String(!estaAberto));
      });

      menuLote.addEventListener('click', async e => {
         const item = e.target.closest('.dropdown-item');
         if (!item) return;

         const valor = item.dataset.value;
      
         if (inputLote) inputLote.value = valor;
         if (textoLote) textoLote.textContent = item.textContent.trim();

         menuLote.querySelectorAll('.dropdown-item').forEach(el => {
            const ativo = el === item;
            el.classList.toggle('active', ativo);
            el.setAttribute('aria-selected', String(ativo));
         });

         menuLote.classList.add('oculto');
         dropdownLote.classList.remove('aberto');
         btnTriggerLote.setAttribute('aria-expanded', 'false');

         await carregarRelatorios();

         document.addEventListener('click', e => {
            if (!dropdownLote.contains(e.target)) {
               menuLote.classList.add('oculto');
               dropdownLote.classList.remove('aberto');
               btnTriggerLote.setAttribute('aria-expanded', 'false');
            }
         });
      });
   }

   if (btnExportar) btnExportar.addEventListener('click', exportarDivergenciasCSV);
}