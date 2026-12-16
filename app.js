/* Julieta Depil — agendamento */
(function () {
  'use strict';

  var api = window.criarApi((window.JD_CONFIG || {}).apiUrl);
  var $ = function (s) { return document.querySelector(s); };
  var MSG_DUVIDA = 'Olá, Julieta! Vim pelo Instagram e queria tirar uma dúvida.';
  var ENDERECO = 'Rua Ariston Melo, 15A - Petrolina, PE';

  var estado = {
    servicos: [],
    whatsapp: '5587988321134',
    selecionados: [],
    disp: null,
    dispChave: '',
    dia: null,
    hora: null,
    agendamento: null,
    cliente: null,
    passo: 'inicio',
  };

  // ---------- Formatação ----------
  function reais(n) {
    var p = Number(n).toFixed(2).split('.');
    return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
  }
  function tempo(min) {
    var h = Math.floor(min / 60);
    var m = min % 60;
    if (!h) return m + ' min';
    return h + 'h' + (m ? String(m).padStart(2, '0') : '');
  }
  var utc = function (iso) { return new Date(iso + 'T12:00:00Z'); };
  var fmtLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  var fmtSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  var fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
  var dataLonga = function (iso) { return fmtLonga.format(utc(iso)); };
  var semana = function (iso) { return fmtSemana.format(utc(iso)).replace('.', ''); };
  var mes = function (iso) { return fmtMes.format(utc(iso)).replace('.', ''); };
  var maiuscula = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  function escapar(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function linkWhatsApp(msg) { return 'https://wa.me/' + estado.whatsapp + '?text=' + encodeURIComponent(msg); }

  function digitos(v) { return String(v || '').replace(/\D/g, ''); }
  function telefoneNacional(v) {
    var d = digitos(v);
    if (d.length === 13 && d.indexOf('55') === 0) d = d.slice(2);
    return d;
  }
  function telefoneValido(v) { var d = telefoneNacional(v); return d.length === 11 && d[2] === '9' && d[0] !== '0'; }
  function mascaraTelefone(v) {
    var d = telefoneNacional(v).slice(0, 11);
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 3) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 3) + ' ' + d.slice(3);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 3) + ' ' + d.slice(3, 7) + '-' + d.slice(7);
  }
  function nomeValido(v) {
    var n = String(v || '').replace(/\s+/g, ' ').trim();
    return n.length >= 2 && n.length <= 60 && /[a-zA-ZÀ-ÿ]/.test(n) ? n : null;
  }

  // ---------- Avisos ----------
  var temporizadorToast;
  function toast(texto) {
    var t = $('#toast');
    t.textContent = texto;
    t.hidden = false;
    clearTimeout(temporizadorToast);
    temporizadorToast = setTimeout(function () { t.hidden = true; }, 4200);
  }

  // ---------- Passo 1: serviços ----------
  var ICONE_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function renderServicos() {
    var lista = $('#lista-servicos');
    var categorias = [];
    var porCategoria = {};
    estado.servicos.forEach(function (s) {
      if (!porCategoria[s.categoria]) { porCategoria[s.categoria] = []; categorias.push(s.categoria); }
      porCategoria[s.categoria].push(s);
    });
    lista.innerHTML = categorias.map(function (c) {
      return '<div class="categoria"><h3>' + escapar(c) + '</h3></div><div class="grupo">' +
        porCategoria[c].map(function (s) {
          var marcado = estado.selecionados.indexOf(s.id) !== -1;
          return '<button type="button" class="servico" role="checkbox" aria-checked="' + marcado + '" data-id="' + escapar(s.id) + '">' +
            '<span class="servico__marca">' + ICONE_CHECK + '</span>' +
            '<span class="servico__texto"><span class="servico__nome">' + escapar(s.nome) + '</span>' +
            '<span class="servico__tempo">' + tempo(s.duracao) + '</span></span>' +
            '<span class="servico__pontos" aria-hidden="true"></span>' +
            '<span class="servico__preco">' + reais(s.preco) + '</span></button>';
        }).join('') + '</div>';
    }).join('');
    lista.setAttribute('aria-busy', 'false');
  }

  function renderFalhaServicos() {
    var lista = $('#lista-servicos');
    lista.setAttribute('aria-busy', 'false');
    lista.innerHTML = '<div class="falha"><p>Não conseguimos carregar os serviços agora.</p>' +
      '<button type="button" class="btn btn--ouro" data-acao="recarregar">Tentar de novo</button>' +
      '<a class="btn btn--contorno" href="' + linkWhatsApp(MSG_DUVIDA) + '" target="_blank" rel="noopener">Falar no WhatsApp</a></div>';
  }

  function pedido() {
    var itens = estado.servicos.filter(function (s) { return estado.selecionados.indexOf(s.id) !== -1; });
    return {
      ids: itens.map(function (s) { return s.id; }),
      itens: itens,
      total: itens.reduce(function (t, s) { return t + s.preco; }, 0),
      duracao: itens.reduce(function (t, s) { return t + s.duracao; }, 0),
    };
  }

  function alternarServico(id) {
    var i = estado.selecionados.indexOf(id);
    if (i === -1) estado.selecionados.push(id); else estado.selecionados.splice(i, 1);
    var botao = document.querySelector('.servico[data-id="' + id + '"]');
    if (botao) botao.setAttribute('aria-checked', String(i === -1));
    estado.hora = null;
    atualizarBarra();
  }

  function atualizarBarra() {
    var p = pedido();
    var visivel = p.itens.length > 0 && estado.passo === 'inicio';
    var barra = $('#barra');
    barra.classList.toggle('visivel', visivel);
    barra.setAttribute('aria-hidden', String(!visivel));
    document.body.classList.toggle('com-barra', p.itens.length > 0);
    if (!p.itens.length) return;
    $('#barra-qtd').textContent = (p.itens.length === 1 ? p.itens[0].nome : p.itens.length + ' serviços') + ' · ' + tempo(p.duracao);
    $('#barra-total').textContent = reais(p.total);
  }

  // ---------- Navegação entre passos ----------
  var paineis = { horario: $('#painel-horario'), dados: $('#painel-dados'), pronto: $('#painel-pronto') };
  var titulos = { horario: '#titulo-horario', dados: '#titulo-dados', pronto: '#titulo-pronto' };

  function mostrar(passo) {
    estado.passo = passo;
    Object.keys(paineis).forEach(function (k) { paineis[k].hidden = k !== passo; });
    document.body.classList.toggle('travado', passo !== 'inicio');
    atualizarBarra();
    if (titulos[passo]) {
      var corpo = paineis[passo].querySelector('.painel__corpo');
      if (corpo) corpo.scrollTop = 0;
      setTimeout(function () { $(titulos[passo]).focus({ preventScroll: true }); }, 60);
    }
  }

  function irPara(passo, substituir) {
    var st = { passo: passo };
    if (substituir) history.replaceState(st, '', '#' + passo); else history.pushState(st, '', '#' + passo);
    mostrar(passo);
  }

  function voltarAoInicio() {
    estado.selecionados = [];
    estado.disp = null;
    estado.dia = null;
    estado.hora = null;
    estado.agendamento = null;
    history.replaceState({ passo: 'inicio' }, '', location.pathname + location.search);
    renderServicos();
    mostrar('inicio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  window.addEventListener('popstate', function (e) {
    var passo = (e.state && e.state.passo) || 'inicio';
    if (estado.agendamento) { voltarAoInicio(); return; }
    if (passo !== 'inicio' && !estado.selecionados.length) passo = 'inicio';
    if (passo === 'dados' && !estado.hora) passo = 'horario';
    mostrar(passo);
    if (passo === 'horario') carregarHorarios();
  });

  // ---------- Passo 2: dia e hora ----------
  function renderResumoPedido() {
    var p = pedido();
    $('#resumo-horario').innerHTML = '<strong>' + p.itens.map(function (s) { return escapar(s.nome); }).join(' + ') +
      '</strong> · ' + tempo(p.duracao) + ' · ' + reais(p.total);
  }

  function esqueletoHorarios() {
    $('#dias').innerHTML = Array.from({ length: 6 }, function () {
      return '<div class="dia esqueleto" style="height:86px;margin:0"></div>';
    }).join('');
    $('#dia-titulo').textContent = '';
    $('#horarios').innerHTML = '<div class="esqueleto" style="height:48px"></div><div class="esqueleto" style="height:48px"></div>';
    $('#btn-continuar').disabled = true;
  }

  async function carregarHorarios(forcar) {
    renderResumoPedido();
    var p = pedido();
    var chave = p.ids.slice().sort().join(',');
    if (!forcar && estado.disp && estado.dispChave === chave) { renderDias(); renderHorarios(); return; }
    esqueletoHorarios();
    try {
      var r = await api.disponibilidade(p.ids);
      if (!r || !r.ok) throw new Error((r && r.erro) || 'falha');
      estado.disp = r;
      estado.dispChave = chave;
      var diaAtual = estado.dia && r.dias.filter(function (d) { return d.data === estado.dia && d.horarios.length; })[0];
      if (!diaAtual) {
        var primeiro = r.dias.filter(function (d) { return d.horarios.length; })[0];
        estado.dia = primeiro ? primeiro.data : null;
      }
      if (estado.hora && !(diaAtual && diaAtual.horarios.indexOf(estado.hora) !== -1)) estado.hora = null;
      renderDias();
      renderHorarios();
    } catch (err) {
      $('#dias').innerHTML = '';
      $('#horarios').innerHTML = '<div class="vazio"><p>Não conseguimos ver a agenda agora.</p>' +
        '<button type="button" class="btn btn--ouro" data-acao="recarregar-horarios">Tentar de novo</button></div>';
    }
  }

  function renderDias() {
    $('#dias').innerHTML = estado.disp.dias.map(function (d, i) {
      var livre = !d.fechado && d.horarios.length > 0;
      var rotulo = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : semana(d.data);
      var info = d.fechado ? 'fechado' : !d.horarios.length ? 'lotado' : '';
      return '<button type="button" class="dia" role="radio" data-dia="' + d.data + '" aria-checked="' + (d.data === estado.dia) + '"' +
        (livre ? '' : ' disabled') + ' aria-label="' + escapar(dataLonga(d.data)) + (info ? ', ' + info : '') + '">' +
        '<span class="dia__semana">' + rotulo + '</span>' +
        '<span class="dia__num">' + Number(d.data.slice(8)) + '</span>' +
        '<span class="dia__mes">' + mes(d.data) + '</span>' +
        '<span class="dia__info">' + info + '</span></button>';
    }).join('');
    var sel = document.querySelector('.dia[aria-checked="true"]');
    if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function renderHorarios() {
    var alvo = $('#horarios');
    var dia = estado.disp.dias.filter(function (d) { return d.data === estado.dia; })[0];
    $('#btn-continuar').disabled = !estado.hora;
    if (!dia) {
      $('#dia-titulo').textContent = '';
      alvo.innerHTML = '<div class="vazio"><p>A agenda das próximas semanas está cheia para esse tempo de atendimento.</p>' +
        '<a class="btn btn--ouro" href="' + linkWhatsApp('Olá, Julieta! Queria um horário, mas não achei vaga no site. Tem encaixe?') +
        '" target="_blank" rel="noopener">Pedir encaixe no WhatsApp</a></div>';
      return;
    }
    $('#dia-titulo').textContent = maiuscula(dataLonga(dia.data));
    var turnos = [['Manhã', 0, 720], ['Tarde', 720, 1080], ['Noite', 1080, 1440]];
    alvo.innerHTML = turnos.map(function (t) {
      var hs = dia.horarios.filter(function (h) {
        var m = Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
        return m >= t[1] && m < t[2];
      });
      if (!hs.length) return '';
      return '<p class="turno">' + t[0] + '</p><div class="grade" role="radiogroup" aria-label="' + t[0] + '">' +
        hs.map(function (h) {
          return '<button type="button" class="hora" role="radio" data-hora="' + h + '" aria-checked="' + (h === estado.hora) + '">' + h + '</button>';
        }).join('') + '</div>';
    }).join('');
  }

  // ---------- Passo 3: dados ----------
  function htmlResumo(ag) {
    return '<p class="cartao-resumo__quando"><span>' + maiuscula(dataLonga(ag.data)) + '</span>às ' + ag.hora + ' · ' + tempo(ag.duracao) + '</p>' +
      ag.itens.map(function (s) {
        return '<div class="linha-item"><span>' + escapar(s.nome) + '</span><span>' + reais(s.preco) + '</span></div>';
      }).join('') +
      '<div class="linha-item linha-item--total"><span>Total</span><span>' + reais(ag.total) + '</span></div>';
  }

  function prepararDados() {
    var p = pedido();
    $('#cartao-resumo').innerHTML = htmlResumo({ data: estado.dia, hora: estado.hora, duracao: p.duracao, itens: p.itens, total: p.total });
    $('#aviso-dados').hidden = true;
  }

  function marcarErro(campo, msg) {
    var el = $('#' + campo);
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    $('#erro-' + campo).textContent = msg || '';
  }

  function aviso(html) {
    var a = $('#aviso-dados');
    a.innerHTML = html;
    a.hidden = false;
    a.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function confirmar(e) {
    e.preventDefault();
    var nome = nomeValido($('#nome').value);
    var telOk = telefoneValido($('#telefone').value);
    marcarErro('nome', nome ? '' : 'Escreva seu nome.');
    marcarErro('telefone', telOk ? '' : 'Confira o número: DDD + 9 dígitos, como (87) 9 8832-1134.');
    if (!nome) { $('#nome').focus(); return; }
    if (!telOk) { $('#telefone').focus(); return; }

    var botao = $('#btn-confirmar');
    botao.disabled = true;
    botao.classList.add('carregando');
    botao.textContent = 'Confirmando';
    $('#aviso-dados').hidden = true;
    var telefone = telefoneNacional($('#telefone').value);
    try {
      var r = await api.agendar({
        servicos: pedido().ids, data: estado.dia, hora: estado.hora,
        nome: nome, telefone: telefone, site: $('#site').value,
      });
      if (r && r.ok) {
        estado.agendamento = r.agendamento;
        estado.cliente = { nome: nome, telefone: telefone };
        $('#form-dados').reset();
        renderPronto();
        irPara('pronto', true);
        return;
      }
      tratarErro(r && r.erro);
    } catch (err) {
      tratarErro('rede');
    } finally {
      botao.disabled = false;
      botao.classList.remove('carregando');
      botao.textContent = 'Confirmar agendamento';
    }
  }

  function tratarErro(erro) {
    var whats = '<a class="btn btn--contorno" href="' + linkWhatsApp(MSG_DUVIDA) + '" target="_blank" rel="noopener">Falar com a Julieta no WhatsApp</a>';
    if (erro === 'horario_indisponivel') {
      estado.hora = null;
      estado.disp = null;
      toast('Esse horário acabou de ser reservado. Escolha outro, por favor.');
      history.back();
      return;
    }
    if (erro === 'limite_telefone') {
      aviso('Este número já tem 2 horários marcados pelo site. Para marcar mais, fale direto com a Julieta.' + whats);
      return;
    }
    if (erro === 'dados_invalidos') {
      aviso('Confira seu nome e seu WhatsApp e tente de novo.');
      return;
    }
    if (erro === 'servico_invalido') {
      toast('A tabela de serviços foi atualizada. Escolha de novo, por favor.');
      voltarAoInicio();
      carregarServicos();
      return;
    }
    aviso('Não conseguimos confirmar agora. Tente de novo em instantes ou fale com a Julieta.' + whats);
  }

  // ---------- Pronto ----------
  function dataGoogle(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }

  function renderPronto() {
    var ag = estado.agendamento;
    var nomes = ag.itens.map(function (s) { return s.nome; }).join(' + ');
    $('#pronto-cartao').innerHTML = htmlResumo(ag);
    var msg = 'Olá, Julieta! Acabei de agendar pelo site:\n\n' +
      maiuscula(dataLonga(ag.data)) + ' às ' + ag.hora + '\n' + nomes + '\nTotal: ' + reais(ag.total) +
      '\n\nNome: ' + estado.cliente.nome;
    $('#btn-confirmar-whatsapp').href = linkWhatsApp(msg);
    var ini = Date.parse(ag.data + 'T' + ag.hora + ':00-03:00');
    var fim = ini + ag.duracao * 60000;
    var q = new URLSearchParams({
      action: 'TEMPLATE',
      text: 'Julieta Depil — ' + nomes,
      dates: dataGoogle(ini) + '/' + dataGoogle(fim),
      details: 'Agendado pelo site. Pagamento no salão: Pix, dinheiro ou cartão.\nWhatsApp: https://wa.me/' + estado.whatsapp,
      location: ENDERECO,
    });
    $('#btn-salvar-agenda').href = 'https://calendar.google.com/calendar/render?' + q.toString();
  }

  // ---------- Início ----------
  async function carregarServicos() {
    try {
      var r = await api.config();
      if (!r || !r.ok) throw new Error('falha');
      estado.servicos = r.servicos;
      estado.whatsapp = r.whatsapp || estado.whatsapp;
      estado.selecionados = estado.selecionados.filter(function (id) {
        return r.servicos.some(function (s) { return s.id === id; });
      });
      document.querySelectorAll('[data-whatsapp="duvida"]').forEach(function (a) { a.href = linkWhatsApp(MSG_DUVIDA); });
      renderServicos();
      atualizarBarra();
    } catch (err) {
      renderFalhaServicos();
    }
  }

  function avisoDemonstracao() {
    if (!api.demo) return;
    var faixa = document.createElement('div');
    faixa.className = 'faixa-demo';
    faixa.textContent = 'Modo demonstração: nenhum horário é gravado de verdade.';
    document.body.prepend(faixa);
    var medir = function () { document.documentElement.style.setProperty('--faixa', faixa.offsetHeight + 'px'); };
    medir();
    window.addEventListener('resize', medir);
  }

  // ---------- Eventos ----------
  document.addEventListener('click', function (e) {
    var alvo = e.target.closest('button, a');
    if (!alvo) return;
    if (alvo.classList.contains('servico')) { alternarServico(alvo.dataset.id); return; }
    if (alvo.classList.contains('dia')) {
      estado.dia = alvo.dataset.dia;
      estado.hora = null;
      document.querySelectorAll('.dia').forEach(function (b) { b.setAttribute('aria-checked', String(b === alvo)); });
      renderHorarios();
      return;
    }
    if (alvo.classList.contains('hora')) {
      estado.hora = alvo.dataset.hora;
      document.querySelectorAll('.hora').forEach(function (b) { b.setAttribute('aria-checked', String(b === alvo)); });
      $('#btn-continuar').disabled = false;
      return;
    }
    switch (alvo.dataset.acao || alvo.id) {
      case 'btn-escolher-horario':
        irPara('horario');
        carregarHorarios();
        break;
      case 'btn-continuar':
        if (!estado.hora) return;
        prepararDados();
        irPara('dados');
        break;
      case 'voltar':
        history.back();
        break;
      case 'inicio':
        voltarAoInicio();
        break;
      case 'recarregar':
        $('#lista-servicos').innerHTML = '<div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div>';
        carregarServicos();
        break;
      case 'recarregar-horarios':
        carregarHorarios(true);
        break;
      default:
    }
  });

  $('#telefone').addEventListener('input', function (e) {
    e.target.value = mascaraTelefone(e.target.value);
    if (e.target.getAttribute('aria-invalid') === 'true' && telefoneValido(e.target.value)) marcarErro('telefone', '');
  });
  $('#nome').addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid') === 'true' && nomeValido(e.target.value)) marcarErro('nome', '');
  });
  $('#form-dados').addEventListener('submit', confirmar);

  history.replaceState({ passo: 'inicio' }, '', location.pathname + location.search);
  avisoDemonstracao();
  carregarServicos();
})();
