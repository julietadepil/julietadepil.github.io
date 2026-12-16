/* Área da Julieta: cliente do script do Google + modo demonstração (senha 1234). */
(function () {
  'use strict';

  var R = window.PainelRegras;

  function criarReal(apiUrl) {
    async function post(acao, dados) {
      // text/plain evita a checagem prévia (CORS) que o Apps Script não responde
      var resposta = await fetch(apiUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ acao: 'painel-' + acao }, dados)),
      });
      if (!resposta.ok) throw new Error('rede');
      return resposta.json();
    }
    return {
      demo: false,
      entrar: function (senha) { return post('entrar', { senha: senha }); },
      dados: function (chave) { return post('dados', { chave: chave }); },
      salvarServicos: function (chave, servicos) { return post('salvar-servicos', { chave: chave, servicos: servicos }); },
      salvarSemana: function (chave, semana, confirmar) { return post('salvar-semana', { chave: chave, semana: semana, confirmar: !!confirmar }); },
      salvarDia: function (chave, dia, confirmar) { return post('salvar-dia', Object.assign({ chave: chave, confirmar: !!confirmar }, dia)); },
      desfazerDia: function (chave, datas, confirmar) { return post('desfazer-dia', { chave: chave, datas: datas, confirmar: !!confirmar }); },
      trocarSenha: function (chave, atual, nova) { return post('trocar-senha', { chave: chave, atual: atual, nova: nova }); },
      sair: function (chave) { return post('sair', { chave: chave }); },
    };
  }

  // ---------- Demonstração ----------
  var TABELA = [
    ['Sobrancelhas', 'Design simples', 30, 30], ['Sobrancelhas', 'Design com henna', 50, 45],
    ['Unhas', 'Mãos e pés', 50, 90], ['Unhas', 'Pés', 30, 45], ['Unhas', 'Mãos', 30, 45],
    ['Cabelos', 'Corte', 30, 45], ['Cabelos', 'Aplicação de tinta', 30, 60],
    ['Depilação', 'Nariz', 14, 10], ['Depilação', 'Buço', 14, 10], ['Depilação', 'Rosto', 35, 30],
    ['Depilação', 'Queixo', 15, 10], ['Depilação', 'Aréolas', 14, 10], ['Depilação', 'Axilas', 30, 15],
    ['Depilação', 'Íntimo', 55, 40], ['Depilação', 'Pernas completas', 55, 50], ['Depilação', 'Meia perna', 35, 30],
  ];
  var SEMANA = { 1: [[480, 720], [810, 1080]], 2: [[480, 720], [810, 1080]], 3: [[480, 720], [810, 1080]],
    4: [[480, 720], [810, 1080]], 5: [[480, 720], [810, 1080]], 6: [[480, 720]] };

  function copia(x) { return JSON.parse(JSON.stringify(x)); }

  // O que o painel de demonstração salva fica neste navegador; a página das clientes
  // (api.js, modo demonstração) lê daqui. Mesmo nome de chave nos dois arquivos.
  var CHAVE_DEMO = 'jd-demo-dados';
  function lerDemoGuardado() {
    try {
      var d = JSON.parse(localStorage.getItem(CHAVE_DEMO));
      return d && Array.isArray(d.servicos) && Array.isArray(d.semana) ? d : null;
    } catch (e) {
      return null;
    }
  }
  function guardarDemo(servicos, semana, dias) {
    try { localStorage.setItem(CHAVE_DEMO, JSON.stringify({ servicos: servicos, semana: semana, diasDiferentes: dias })); } catch (e) { /* sem armazenamento: fica só na memória */ }
  }
  function esperar(valor) {
    return new Promise(function (ok) { setTimeout(function () { ok(copia(valor)); }, 250 + Math.random() * 350); });
  }

  function janelasDoDia(data, semana, dias) {
    var especial = dias.filter(function (d) { return d.data === data; })[0];
    if (especial) return especial.abre ? [[R.minutos(especial.abre), R.minutos(especial.fecha)]] : [];
    var dow = new Date(Date.parse(data + 'T12:00:00Z')).getUTCDay();
    var d = semana.filter(function (x) { return x.dia === dow; })[0];
    if (!d || !d.aberto) return [];
    if (!d.almoco) return [[R.minutos(d.abre), R.minutos(d.fecha)]];
    return [[R.minutos(d.abre), R.minutos(d.almocoInicio)], [R.minutos(d.almocoFim), R.minutos(d.fecha)]];
  }
  function cabe(janelas, ini, fim) { return janelas.some(function (j) { return j[0] <= ini && fim <= j[1]; }); }

  function criarDemo() {
    var hoje = R.hojeRecife(Date.now());
    var senha = '1234';
    var chaves = {};
    var servicos = TABELA.map(function (l) { return { categoria: l[0], nome: l[1], preco: l[2], duracao: l[3], ativo: true }; });
    var semana = R.semanaDeHorarios(Object.keys(SEMANA).reduce(function (m, k) {
      m[k] = SEMANA[k].map(function (j) { return { inicio: j[0], fim: j[1] }; });
      return m;
    }, {}));
    var dias = [];
    var guardado = lerDemoGuardado();
    if (guardado) {
      servicos = guardado.servicos;
      semana = guardado.semana;
      dias = (guardado.diasDiferentes || []).filter(function (d) { return d.data >= hoje; });
    }
    // Uma cliente de exemplo no próximo dia útil, às 9h, para mostrar o aviso.
    var dataExemplo = R.somarDias(hoje, 1);
    while ([0, 6].indexOf(new Date(Date.parse(dataExemplo + 'T12:00:00Z')).getUTCDay()) !== -1) dataExemplo = R.somarDias(dataExemplo, 1);
    var exemplo = { data: dataExemplo, hora: '09:00', titulo: 'Ana — Design simples', nome: 'Ana', telefone: '5587900000000' };

    function afetaExemplo(semanaDepois, diasDepois) {
      var antes = janelasDoDia(exemplo.data, semana, dias);
      var depois = janelasDoDia(exemplo.data, semanaDepois, diasDepois);
      return cabe(antes, 540, 570) && !cabe(depois, 540, 570);
    }
    function semChave(chave) { return !chaves[chave]; }
    var INVALIDA = { ok: false, erro: 'sessao_invalida' };

    function mudarDias(chave, novos, confirmar) {
      if (semChave(chave)) return esperar(INVALIDA);
      if (!confirmar && afetaExemplo(semana, novos)) return esperar({ ok: false, erro: 'tem_compromissos', compromissos: [exemplo] });
      dias = novos.filter(function (d) { return d.data >= hoje; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
      guardarDemo(servicos, semana, dias);
      return esperar({ ok: true });
    }

    return {
      demo: true,
      entrar: function (s) {
        if (s !== senha) return esperar({ ok: false, erro: 'senha_errada', restam: 4 });
        var chave = 'demo-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + '-chave-de-demonstracao';
        chaves[chave] = true;
        return esperar({ ok: true, chave: chave });
      },
      dados: function (chave) {
        if (semChave(chave)) return esperar(INVALIDA);
        return esperar({ ok: true, hoje: hoje, servicos: servicos, semana: semana, diasDiferentes: dias, exemplo: exemplo });
      },
      salvarServicos: function (chave, lista) {
        if (semChave(chave)) return esperar(INVALIDA);
        var v = R.validarServicos(lista);
        if (!v.ok) return esperar({ ok: false, erro: 'dados_invalidos', mensagem: v.mensagem });
        servicos = v.servicos;
        guardarDemo(servicos, semana, dias);
        return esperar({ ok: true });
      },
      salvarSemana: function (chave, nova, confirmar) {
        if (semChave(chave)) return esperar(INVALIDA);
        var v = R.validarSemana(nova);
        if (!v.ok) return esperar({ ok: false, erro: 'dados_invalidos', mensagem: v.mensagem });
        if (!confirmar && afetaExemplo(v.semana, dias)) return esperar({ ok: false, erro: 'tem_compromissos', compromissos: [exemplo] });
        semana = v.semana;
        guardarDemo(servicos, semana, dias);
        return esperar({ ok: true });
      },
      salvarDia: function (chave, dia, confirmar) {
        if (semChave(chave)) return esperar(INVALIDA);
        var v = R.validarDia(dia, hoje);
        if (!v.ok) return esperar({ ok: false, erro: 'dados_invalidos', mensagem: v.mensagem });
        var datas = v.dias.map(function (d) { return d.data; });
        return mudarDias(chave, dias.filter(function (d) { return datas.indexOf(d.data) === -1; }).concat(v.dias), confirmar);
      },
      desfazerDia: function (chave, datas, confirmar) {
        return mudarDias(chave, dias.filter(function (d) { return datas.indexOf(d.data) === -1; }), confirmar);
      },
      trocarSenha: function (chave, atual, nova) {
        if (semChave(chave)) return esperar(INVALIDA);
        if (atual !== senha) return esperar({ ok: false, erro: 'senha_errada', restam: 4 });
        if (typeof nova !== 'string' || nova.length < 6) {
          return esperar({ ok: false, erro: 'dados_invalidos', mensagem: 'A senha nova precisa ter pelo menos 6 letras ou números.' });
        }
        senha = nova;
        chaves = {};
        var novaChave = 'demo-' + Math.random().toString(36).slice(2) + '-chave-de-demonstracao-nova';
        chaves[novaChave] = true;
        return esperar({ ok: true, chave: novaChave });
      },
      sair: function (chave) {
        delete chaves[chave];
        return esperar({ ok: true });
      },
    };
  }

  window.criarApiArea = function (apiUrl) {
    var params = new URLSearchParams(location.search);
    // "?demo" só vale no computador de quem está testando, nunca no site publicado
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (!apiUrl || (local && params.has('demo'))) return criarDemo();
    return criarReal(apiUrl);
  };
})();
