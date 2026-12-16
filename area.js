/* Área da Julieta: telas do painel (entrar, início, fechar/abrir dia, semana, serviços, senha). */
(function () {
  'use strict';

  var R = window.PainelRegras;
  var api = window.criarApiArea((window.JD_CONFIG || {}).apiUrl || '');
  var CHAVE_LOCAL = api.demo ? 'jd-area-chave-demo' : 'jd-area-chave';
  var TELAS = ['carregando', 'entrar', 'inicio', 'fechar', 'abrir', 'semana', 'servicos', 'senha'];

  var estado = {
    chave: lerChave(),
    dados: null,
    tela: null,
    semana: [],
    servicos: [],
    sujo: { semana: false, servicos: false },
    pendente: null,
    depoisDoModal: null,
  };

  // ---------- Utilidades ----------
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function escapar(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function copia(x) { return JSON.parse(JSON.stringify(x)); }
  function lerChave() { try { return localStorage.getItem(CHAVE_LOCAL) || ''; } catch (e) { return ''; } }
  function guardarChave(c) {
    estado.chave = c || '';
    try { if (c) localStorage.setItem(CHAVE_LOCAL, c); else localStorage.removeItem(CHAVE_LOCAL); } catch (e) { /* modo privado */ }
  }
  function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
  function dataCurta(iso) { return R.dataPorExtenso(iso).split(',')[0].replace('-feira', '') + ', ' + ddmm(iso); }
  function formatarPreco(v) {
    if (typeof v === 'number') return v.toFixed(2).replace('.', ',');
    return String(v == null ? '' : v);
  }
  function formatarTempo(min) {
    min = Number(min) || 0;
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60);
    var m = min % 60;
    return h + 'h' + (m ? ('0' + m).slice(-2) : '');
  }

  var temporizadorToast;
  function toast(texto) {
    var t = $('#toast');
    t.textContent = texto;
    t.hidden = false;
    clearTimeout(temporizadorToast);
    temporizadorToast = setTimeout(function () { t.hidden = true; }, 4500);
  }
  function avisar(seletor, texto) {
    var el = $(seletor);
    if (!el) { toast(texto); return; }
    el.textContent = texto;
    el.hidden = !texto;
    if (texto) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function ocupado(botao, sim) {
    if (!botao) return;
    botao.disabled = sim;
    botao.classList.toggle('carregando', sim);
  }

  // ---------- Conversa com o servidor ----------
  // salvando: a mudança pedida não chegou a ser gravada se a resposta for erro
  async function chamar(promessa, salvando) {
    var r;
    try {
      r = await promessa;
    } catch (e) {
      toast(salvando ? 'Sem conexão: não foi salvo. Confira a internet e tente de novo.' : 'Sem conexão. Confira a internet e tente de novo.');
      return null;
    }
    if (r && r.ok) return r;
    var erro = r && r.erro;
    if (erro === 'sessao_invalida') { sessaoExpirada(salvando); return null; }
    if (erro === 'tente_de_novo') { toast('O sistema está ocupado. Tente de novo em alguns segundos.'); return null; }
    if (['dados_invalidos', 'tem_compromissos', 'senha_errada', 'bloqueado', 'sem_senha'].indexOf(erro) === -1) {
      toast('Algo deu errado. Tente de novo.');
      return null;
    }
    return r;
  }

  async function carregarDados() {
    var r = await chamar(api.dados(estado.chave));
    if (!r) { estado.desatualizado = true; return false; }
    estado.dados = r;
    estado.desatualizado = false;
    return true;
  }

  // Início em dia: depois de uma recarga que falhou, ou quando o app volta para a frente
  async function atualizarInicio() {
    if (!estado.chave || !estado.dados) return;
    if (await carregarDados() && estado.tela === 'inicio') renderDias();
  }

  function sessaoExpirada(salvando) {
    guardarChave('');
    estado.dados = null;
    estado.sujo.semana = estado.sujo.servicos = false;
    fecharModal();
    history.replaceState({ tela: 'entrar' }, '', location.pathname + location.search);
    mostrar('entrar');
    avisar('#aviso-entrar', salvando
      ? 'A mudança NÃO foi salva. Entre de novo com a sua senha e faça outra vez.'
      : 'Entre de novo com a sua senha.');
  }

  // ---------- Telas e navegação ----------
  function mostrar(tela) {
    TELAS.forEach(function (t) { $('#tela-' + t).hidden = t !== tela; });
    estado.tela = tela;
    window.scrollTo(0, 0);
    var h = $('#tela-' + tela + ' .a-titulo');
    if (h) h.focus({ preventScroll: true });
  }

  // Serviços e semana sempre começam do que está salvo agora (outro aparelho, ou uma recarga que falhou)
  async function ir(tela, botao) {
    if (tela === 'semana' || tela === 'servicos') {
      ocupado(botao, true);
      var ok = await carregarDados();
      ocupado(botao, false);
      if (!ok || estado.tela !== 'inicio') return;
    }
    preparar(tela);
    history.pushState({ tela: tela }, '', '#' + tela);
    mostrar(tela);
  }

  function voltarInicio() {
    if (history.state && history.state.tela && history.state.tela !== 'inicio') history.back();
    else { preparar('inicio'); mostrar('inicio'); }
  }

  function temMudancaSemSalvar() {
    return (estado.tela === 'semana' && estado.sujo.semana) || (estado.tela === 'servicos' && estado.sujo.servicos);
  }

  window.addEventListener('popstate', function (e) {
    if (!estado.chave || !estado.dados) { mostrar('entrar'); return; }
    if (!$('#modal-conflitos').hidden) fecharModal();
    if (temMudancaSemSalvar() && !confirm('Sair sem salvar as mudanças?')) {
      history.pushState({ tela: estado.tela }, '', '#' + estado.tela);
      return;
    }
    estado.sujo.semana = estado.sujo.servicos = false;
    var tela = (e.state && e.state.tela) || 'inicio';
    if (TELAS.indexOf(tela) === -1 || tela === 'entrar' || tela === 'carregando') tela = 'inicio';
    preparar(tela);
    mostrar(tela);
    if (tela === 'inicio' && estado.desatualizado) atualizarInicio();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && estado.tela === 'inicio') atualizarInicio();
  });

  window.addEventListener('beforeunload', function (e) {
    if (temMudancaSemSalvar()) { e.preventDefault(); e.returnValue = ''; }
  });

  function preparar(tela) {
    var hoje = estado.dados ? estado.dados.hoje : R.hojeRecife(Date.now());
    var limite = R.somarDias(hoje, 365);
    $$('#tela-' + tela + ' .aviso').forEach(function (a) { a.hidden = true; });
    if (tela === 'inicio') renderDias();
    if (tela === 'fechar' || tela === 'abrir') {
      $$('#tela-' + tela + ' input[type="date"]').forEach(function (i) { i.value = ''; i.min = hoje; i.max = limite; });
      if (tela === 'abrir') { $('#abrir-abre').value = '08:00'; $('#abrir-fecha').value = '12:00'; }
      atualizarResumo(tela);
    }
    if (tela === 'semana') { estado.semana = copia(estado.dados.semana); estado.sujo.semana = false; renderSemana(); }
    if (tela === 'servicos') { estado.servicos = copia(estado.dados.servicos); estado.sujo.servicos = false; renderServicos(); }
    if (tela === 'senha') $('#form-senha').reset();
  }

  async function abrirPainel() {
    mostrar('carregando');
    $('#carregando-texto').textContent = 'Carregando…';
    $('#btn-tentar').hidden = true;
    var ok = await carregarDados();
    if (!ok) {
      if (!estado.chave) return; // voltou para "Entrar"
      $('#carregando-texto').textContent = 'Não consegui carregar os seus dados.';
      $('#btn-tentar').hidden = false;
      return;
    }
    history.replaceState({ tela: 'inicio' }, '', location.pathname + location.search);
    preparar('inicio');
    mostrar('inicio');
  }

  // ---------- Entrar / sair / senha ----------
  $('#form-entrar').addEventListener('submit', async function (e) {
    e.preventDefault();
    var senha = $('#senha').value;
    if (!senha) { avisar('#aviso-entrar', 'Digite a senha.'); return; }
    var botao = $('#btn-entrar');
    ocupado(botao, true);
    var r = await chamar(api.entrar(senha));
    ocupado(botao, false);
    if (!r) return;
    if (r.ok) {
      guardarChave(r.chave);
      $('#senha').value = '';
      avisar('#aviso-entrar', '');
      await abrirPainel();
      return;
    }
    if (r.erro === 'senha_errada') {
      avisar('#aviso-entrar', 'Senha errada.' + (r.restam ? ' Você tem mais ' + r.restam + (r.restam === 1 ? ' tentativa' : ' tentativas') + ' antes de precisar esperar 15 minutos.' : ''));
    } else if (r.erro === 'bloqueado') {
      avisar('#aviso-entrar', 'Muitas tentativas erradas. Espere ' + r.minutos + ' minutos e tente de novo.');
    } else if (r.erro === 'sem_senha') {
      avisar('#aviso-entrar', 'A senha do painel ainda não foi criada nas configurações do script.');
    }
  });

  $$('[data-olho]').forEach(function (b) {
    b.addEventListener('click', function () {
      var campo = $('#' + b.getAttribute('data-olho'));
      var mostrando = campo.type === 'text';
      campo.type = mostrando ? 'password' : 'text';
      b.textContent = mostrando ? 'Mostrar' : 'Esconder';
      b.setAttribute('aria-pressed', String(!mostrando));
    });
  });

  $('#btn-sair').addEventListener('click', function () {
    if (!confirm('Sair da Área da Julieta? Para entrar de novo, vai precisar da senha.')) return;
    var chave = estado.chave;
    guardarChave('');
    estado.dados = null;
    api.sair(chave).catch(function () {});
    history.replaceState({ tela: 'entrar' }, '', location.pathname + location.search);
    mostrar('entrar');
  });

  $('#btn-tentar').addEventListener('click', abrirPainel);

  $('#form-senha').addEventListener('submit', async function (e) {
    e.preventDefault();
    var atual = $('#senha-atual').value;
    var nova = $('#senha-nova').value;
    if (!atual) { avisar('#aviso-senha', 'Digite a senha atual.'); return; }
    if (nova.length < 6) { avisar('#aviso-senha', 'A senha nova precisa ter pelo menos 6 letras ou números.'); return; }
    if (nova !== $('#senha-repetida').value) { avisar('#aviso-senha', 'As duas senhas novas não estão iguais.'); return; }
    var botao = $('#form-senha button[type="submit"]');
    ocupado(botao, true);
    var r = await chamar(api.trocarSenha(estado.chave, atual, nova), true);
    ocupado(botao, false);
    if (!r) return;
    if (r.ok) {
      guardarChave(r.chave);
      toast('Pronto! Senha trocada.');
      voltarInicio();
    } else if (r.erro === 'senha_errada') avisar('#aviso-senha', 'A senha atual está errada.');
    else if (r.erro === 'bloqueado') avisar('#aviso-senha', 'Muitas tentativas erradas. Espere ' + r.minutos + ' minutos.');
    else avisar('#aviso-senha', r.mensagem || 'Confira as senhas.');
  });

  // ---------- Salvar (com aviso de clientes que ficam de fora) ----------
  async function salvarComAviso(fazer, opcoes) {
    ocupado(opcoes.botao, true);
    var r = await chamar(fazer(false), true);
    ocupado(opcoes.botao, false);
    if (!r) return;
    if (r.ok) { await concluir(opcoes, false); return; }
    if (r.erro === 'tem_compromissos') { abrirModal(r.compromissos, opcoes, fazer); return; }
    avisar(opcoes.aviso, r.mensagem || 'Confira os dados.');
  }

  async function concluir(opcoes, comLista) {
    estado.sujo.semana = estado.sujo.servicos = false;
    await carregarDados();
    toast(opcoes.sucesso);
    if (comLista) estado.depoisDoModal = opcoes.aoSalvar;
    else if (opcoes.aoSalvar) opcoes.aoSalvar();
  }

  function linkWhatsApp(c) {
    var msg = 'Olá' + (c.nome ? ', ' + c.nome : '') + '! Aqui é a Julieta, do Julieta Depil. ' +
      'Precisei mudar meu horário e não vou conseguir te atender ' + dataCurta(c.data) + ' às ' + c.hora + '. Podemos remarcar?';
    return 'https://wa.me/' + encodeURIComponent(c.telefone) + '?text=' + encodeURIComponent(msg);
  }

  function abrirModal(compromissos, opcoes, fazer) {
    estado.pendente = { opcoes: opcoes, fazer: fazer, compromissos: compromissos };
    var n = compromissos.length;
    $('#conflitos-titulo').textContent = 'Atenção';
    $('#conflitos-texto').textContent = (n === 1
      ? 'Tem 1 compromisso marcado que vai ficar fora do horário.'
      : 'Tem ' + n + ' compromissos marcados que vão ficar fora do horário.') +
      ' Eles não são desmarcados sozinhos: avise as clientes e desmarque no Google Agenda.';
    $('#lista-conflitos').innerHTML = compromissos.map(function (c) {
      return '<li class="a-compromisso"><span class="a-compromisso__texto">' +
        '<span class="a-compromisso__quando">' + escapar(dataCurta(c.data) + ' às ' + c.hora) + '</span>' +
        '<span class="a-compromisso__titulo">' + escapar(c.titulo) + '</span></span>' +
        (c.telefone ? '<a class="a-zap" href="' + escapar(linkWhatsApp(c)) + '" target="_blank" rel="noopener">Avisar no WhatsApp</a>' : '') +
        '</li>';
    }).join('');
    $('#btn-conflitos-salvar').hidden = false;
    $('#btn-conflitos-voltar').textContent = 'Voltar sem salvar';
    $('#modal-conflitos').hidden = false;
    document.body.classList.add('travado');
    $('#conflitos-titulo').focus();
  }

  function fecharModal() {
    $('#modal-conflitos').hidden = true;
    document.body.classList.remove('travado');
    estado.pendente = null;
    var depois = estado.depoisDoModal;
    estado.depoisDoModal = null;
    return depois;
  }

  $('#btn-conflitos-salvar').addEventListener('click', async function () {
    var p = estado.pendente;
    if (!p) return;
    var botao = this;
    ocupado(botao, true);
    var r = await chamar(p.fazer(true), true);
    ocupado(botao, false);
    if (!r) return;
    if (!r.ok) { fecharModal(); avisar(p.opcoes.aviso, r.mensagem || 'Confira os dados.'); return; }
    var algumZap = p.compromissos.some(function (c) { return c.telefone; });
    await concluir(p.opcoes, algumZap);
    if (algumZap) {
      $('#conflitos-titulo').textContent = 'Salvo!';
      $('#conflitos-texto').textContent = 'Agora avise as clientes pelo WhatsApp e desmarque no Google Agenda.';
      botao.hidden = true;
      $('#btn-conflitos-voltar').textContent = 'Pronto';
    } else {
      var depois = fecharModal();
      if (depois) depois();
    }
  });

  $('#btn-conflitos-voltar').addEventListener('click', function () {
    var depois = fecharModal();
    if (depois) depois();
  });

  // ---------- Início: dias diferentes ----------
  function renderDias() {
    var grupos = R.agruparDias(estado.dados.diasDiferentes || []);
    var lista = $('#lista-dias');
    if (!grupos.length) {
      lista.innerHTML = '<li class="a-dias__vazio">Nenhum dia diferente. A página segue o horário da semana.</li>';
      return;
    }
    lista.innerHTML = grupos.map(function (g) {
      var quando = g.de === g.ate ? dataCurta(g.de) : ddmm(g.de) + ' a ' + ddmm(g.ate) + ' (' + g.datas.length + ' dias)';
      var como = g.abre ? 'Aberto das ' + g.abre + ' às ' + g.fecha : 'Fechado';
      return '<li class="a-dia' + (g.abre ? '' : ' a-dia--fechado') + '"><span class="a-dia__texto">' +
        '<span class="a-dia__quando">' + escapar(quando) + '</span><span class="a-dia__como">' + escapar(como) + '</span></span>' +
        '<button class="a-dia__desfazer" type="button" data-desfazer="' + escapar(g.datas.join(',')) + '">Desfazer</button></li>';
    }).join('');
  }

  $('#lista-dias').addEventListener('click', function (e) {
    var b = e.target.closest('[data-desfazer]');
    if (!b) return;
    var datas = b.getAttribute('data-desfazer').split(',');
    var texto = datas.length > 1 ? 'Desfazer e voltar ao horário de sempre nesses ' + datas.length + ' dias?' : 'Desfazer e voltar ao horário de sempre nesse dia?';
    if (!confirm(texto)) return;
    salvarComAviso(function (confirmar) { return api.desfazerDia(estado.chave, datas, confirmar); }, {
      botao: b, aviso: null, sucesso: 'Pronto! Voltou ao horário de sempre.', aoSalvar: renderDias,
    });
  });

  // ---------- Fechar / abrir um dia ----------
  function atualizarResumo(tela) {
    var data = $('#' + tela + '-data').value;
    var ate = $('#' + tela + '-ate').value;
    var el = $('#' + tela + '-resumo');
    if (!data) { el.hidden = true; return; }
    var quando = ate && ate > data
      ? 'de ' + R.dataPorExtenso(data) + ' até ' + R.dataPorExtenso(ate)
      : R.dataPorExtenso(data);
    if (tela === 'fechar') {
      el.textContent = 'Vai fechar ' + quando + '.';
    } else {
      var abre = $('#abrir-abre').value;
      var fecha = $('#abrir-fecha').value;
      el.textContent = 'Em ' + quando + ', a página vai mostrar horários das ' + (abre || '--:--') + ' às ' + (fecha || '--:--') +
        ', sem pausa para almoço.';
    }
    el.hidden = false;
  }

  ['fechar', 'abrir'].forEach(function (tela) {
    var form = $('#form-' + tela);
    form.addEventListener('input', function () { atualizarResumo(tela); });
    form.addEventListener('change', function () { atualizarResumo(tela); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var dia = {
        data: $('#' + tela + '-data').value,
        ate: $('#' + tela + '-ate').value || '',
        aberto: tela === 'abrir',
      };
      if (tela === 'abrir') { dia.abre = $('#abrir-abre').value; dia.fecha = $('#abrir-fecha').value; }
      if (!dia.data) { avisar('#aviso-' + tela, 'Escolha o dia.'); return; }
      var v = R.validarDia(dia, estado.dados.hoje);
      if (!v.ok) { avisar('#aviso-' + tela, v.mensagem); return; }
      avisar('#aviso-' + tela, '');
      var varios = v.dias.length > 1;
      salvarComAviso(function (confirmar) { return api.salvarDia(estado.chave, dia, confirmar); }, {
        botao: form.querySelector('button[type="submit"]'),
        aviso: '#aviso-' + tela,
        sucesso: tela === 'fechar' ? (varios ? 'Pronto! Dias fechados.' : 'Pronto! Dia fechado.') : 'Pronto! Horário salvo.',
        aoSalvar: voltarInicio,
      });
    });
  });

  // ---------- Horário da semana ----------
  function chave(campo, marcado, texto) {
    return '<label class="a-chave"><input type="checkbox" data-campo="' + campo + '"' + (marcado ? ' checked' : '') + '>' +
      '<span class="a-chave__trilho" aria-hidden="true"></span><span>' + texto + '</span></label>';
  }
  function campoHora(campo, rotulo, valor) {
    return '<label class="campo"><span class="campo__rotulo">' + rotulo + '</span>' +
      '<input class="campo__entrada" type="time" step="300" data-campo="' + campo + '" value="' + escapar(valor) + '"></label>';
  }
  function htmlDiaSemana(d) {
    var nome = R.NOMES_DIAS[d.dia];
    return '<div class="a-diasem" data-dia="' + d.dia + '">' +
      '<div class="a-diasem__topo"><h2 class="a-diasem__nome">' + nome + '</h2>' + chave('aberto', d.aberto, d.aberto ? 'Aberto' : 'Fechado') + '</div>' +
      (d.aberto
        ? '<div class="a-diasem__corpo"><div class="a-duas">' + campoHora('abre', 'Abre às', d.abre) + campoHora('fecha', 'Fecha às', d.fecha) + '</div>' +
          '<div class="a-almoco">' + chave('almoco', d.almoco, 'Pausa para almoço') +
          (d.almoco ? '<div class="a-duas">' + campoHora('almocoInicio', 'Das', d.almocoInicio) + campoHora('almocoFim', 'Até', d.almocoFim) + '</div>' : '') +
          '</div></div>'
        : '<p class="a-diasem__fechado">Fechado o dia todo.</p>') +
      '</div>';
  }
  function renderSemana() {
    $('#lista-semana').innerHTML = estado.semana.map(htmlDiaSemana).join('');
  }

  $('#lista-semana').addEventListener('change', function (e) {
    var campo = e.target.getAttribute('data-campo');
    var cartao = e.target.closest('[data-dia]');
    if (!campo || !cartao) return;
    var d = estado.semana.filter(function (x) { return String(x.dia) === cartao.getAttribute('data-dia'); })[0];
    estado.sujo.semana = true;
    if (campo === 'aberto' || campo === 'almoco') {
      d[campo] = e.target.checked;
      if (d.aberto && !d.abre) { d.abre = '08:00'; d.fecha = '18:00'; }
      if (d.almoco && !d.almocoInicio) { d.almocoInicio = '12:00'; d.almocoFim = '13:30'; }
      cartao.outerHTML = htmlDiaSemana(d);
      var novo = $('#lista-semana [data-dia="' + d.dia + '"] [data-campo="' + campo + '"]');
      if (novo) novo.focus();
    } else {
      d[campo] = e.target.value;
    }
  });

  $('#btn-salvar-semana').addEventListener('click', function () {
    var v = R.validarSemana(estado.semana);
    if (!v.ok) { avisar('#aviso-semana', v.mensagem); return; }
    avisar('#aviso-semana', '');
    salvarComAviso(function (confirmar) { return api.salvarSemana(estado.chave, v.semana, confirmar); }, {
      botao: this, aviso: '#aviso-semana', sucesso: 'Pronto! Horário da semana salvo.', aoSalvar: voltarInicio,
    });
  });

  // ---------- Serviços ----------
  function htmlServico(s, i) {
    return '<div class="a-servico' + (s.ativo ? '' : ' a-servico--escondido') + '" data-i="' + i + '">' +
      (s.novo
        ? '<label class="campo"><span class="campo__rotulo">Categoria</span>' +
          '<input class="campo__entrada" data-campo="categoria" list="categorias" maxlength="40" value="' + escapar(s.categoria) + '" placeholder="Ex.: Depilação"></label>' +
          '<label class="campo"><span class="campo__rotulo">Nome do serviço</span>' +
          '<input class="campo__entrada a-servico__nome" data-campo="nome" maxlength="60" value="' + escapar(s.nome) + '" placeholder="Ex.: Buço"></label>'
        : '<label class="campo"><span class="campo__rotulo">Nome</span>' +
          '<input class="campo__entrada a-servico__nome" data-campo="nome" maxlength="60" value="' + escapar(s.nome) + '"></label>') +
      '<div class="a-servico__linha">' +
        '<label class="campo"><span class="campo__rotulo">Preço</span><span class="a-preco"><span>R$</span>' +
          '<input class="campo__entrada" data-campo="preco" inputmode="decimal" autocomplete="off" value="' + escapar(formatarPreco(s.preco)) + '"></span></label>' +
        '<div class="campo"><span class="campo__rotulo">Tempo</span><div class="a-tempo">' +
          '<button type="button" data-tempo="-5" aria-label="Menos 5 minutos">−</button>' +
          '<output aria-live="polite">' + formatarTempo(s.duracao) + '</output>' +
          '<button type="button" data-tempo="5" aria-label="Mais 5 minutos">+</button></div></div>' +
      '</div>' +
      '<div class="a-servico__rodape">' + chave('ativo', s.ativo, 'Aparece na página') +
        '<button class="a-apagar" type="button" data-apagar>Apagar</button></div>' +
    '</div>';
  }

  function renderServicos() {
    var ordem = [];
    var grupos = {};
    estado.servicos.forEach(function (s, i) {
      var cat = s.novo ? 'Serviços novos' : s.categoria;
      if (!grupos[cat]) { grupos[cat] = []; ordem.push(cat); }
      grupos[cat].push(htmlServico(s, i));
    });
    var categorias = [];
    estado.servicos.forEach(function (s) { if (!s.novo && categorias.indexOf(s.categoria) === -1) categorias.push(s.categoria); });
    $('#lista-servicos-painel').innerHTML =
      '<datalist id="categorias">' + categorias.map(function (c) { return '<option value="' + escapar(c) + '">'; }).join('') + '</datalist>' +
      ordem.map(function (cat) {
        return '<div class="a-categoria"><h2>' + escapar(cat) + '</h2></div><div class="a-servicos">' + grupos[cat].join('') + '</div>';
      }).join('');
  }

  function servicoDoEvento(e) {
    var cartao = e.target.closest('[data-i]');
    return cartao ? { cartao: cartao, s: estado.servicos[Number(cartao.getAttribute('data-i'))], i: Number(cartao.getAttribute('data-i')) } : null;
  }

  $('#lista-servicos-painel').addEventListener('input', function (e) {
    var alvo = servicoDoEvento(e);
    var campo = e.target.getAttribute('data-campo');
    if (!alvo || !campo || campo === 'ativo') return;
    alvo.s[campo] = e.target.value;
    estado.sujo.servicos = true;
  });

  $('#lista-servicos-painel').addEventListener('change', function (e) {
    var alvo = servicoDoEvento(e);
    if (!alvo || e.target.getAttribute('data-campo') !== 'ativo') return;
    alvo.s.ativo = e.target.checked;
    alvo.cartao.classList.toggle('a-servico--escondido', !alvo.s.ativo);
    estado.sujo.servicos = true;
  });

  $('#lista-servicos-painel').addEventListener('click', function (e) {
    var alvo = servicoDoEvento(e);
    if (!alvo) return;
    var tempo = e.target.closest('[data-tempo]');
    if (tempo) {
      var atual = Number(alvo.s.duracao) || 0;
      var novo = Math.min(600, Math.max(5, Math.round((atual + Number(tempo.getAttribute('data-tempo'))) / 5) * 5));
      alvo.s.duracao = novo;
      $('output', alvo.cartao).textContent = formatarTempo(novo);
      estado.sujo.servicos = true;
      return;
    }
    if (e.target.closest('[data-apagar]')) {
      var nome = String(alvo.s.nome || '').trim() || 'este serviço';
      if (!confirm('Apagar “' + nome + '”? Ele some da página. (Para só esconder, desligue "Aparece na página".)')) return;
      estado.servicos.splice(alvo.i, 1);
      estado.sujo.servicos = true;
      renderServicos();
    }
  });

  $('#btn-novo-servico').addEventListener('click', function () {
    estado.servicos.push({ categoria: '', nome: '', preco: '', duracao: 30, ativo: true, novo: true });
    estado.sujo.servicos = true;
    renderServicos();
    var campo = $('#lista-servicos-painel [data-i="' + (estado.servicos.length - 1) + '"] [data-campo="categoria"]');
    if (campo) { campo.scrollIntoView({ block: 'center', behavior: 'smooth' }); campo.focus({ preventScroll: true }); }
  });

  $('#btn-salvar-servicos').addEventListener('click', function () {
    var lista = estado.servicos.map(function (s) {
      return { categoria: s.categoria, nome: s.nome, preco: s.preco, duracao: Number(s.duracao), ativo: s.ativo !== false };
    });
    var v = R.validarServicos(lista);
    if (!v.ok) { avisar('#aviso-servicos', v.mensagem); return; }
    avisar('#aviso-servicos', '');
    salvarComAviso(function () { return api.salvarServicos(estado.chave, v.servicos); }, {
      botao: this, aviso: '#aviso-servicos', sucesso: 'Pronto! Serviços salvos. A página já mostra os novos valores.', aoSalvar: voltarInicio,
    });
  });

  // ---------- Navegação pelos botões ----------
  document.addEventListener('click', function (e) {
    var destino = e.target.closest('[data-ir]');
    if (destino) { if (!destino.disabled) ir(destino.getAttribute('data-ir'), destino); return; }
    if (e.target.closest('[data-voltar]')) history.back();
  });

  // ---------- Começo ----------
  function avisoDemonstracao() {
    if (!api.demo) return;
    var faixa = document.createElement('div');
    faixa.className = 'faixa-demo';
    faixa.textContent = 'Demonstração: as mudanças valem só neste aparelho. Senha de teste: 1234';
    document.body.prepend(faixa);
  }

  avisoDemonstracao();
  if (estado.chave) abrirPainel();
  else { history.replaceState({ tela: 'entrar' }, '', location.pathname + location.search); mostrar('entrar'); }
})();
