/* Cliente do script do Google + modo demonstração. */
(function () {
  'use strict';

  function criarApiReal(apiUrl) {
    async function ler(resposta) {
      if (!resposta.ok) throw new Error('rede');
      return resposta.json();
    }
    async function get(params) {
      var u = new URL(apiUrl);
      Object.keys(params).forEach(function (k) { u.searchParams.set(k, params[k]); });
      return ler(await fetch(u.toString(), { redirect: 'follow' }));
    }
    return {
      demo: false,
      config: function () { return get({ acao: 'config' }); },
      disponibilidade: function (ids) { return get({ acao: 'disponibilidade', servicos: ids.join(',') }); },
      agendar: async function (dados) {
        // text/plain evita a checagem prévia (CORS) que o Apps Script não responde
        return ler(await fetch(apiUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(Object.assign({ acao: 'agendar' }, dados)),
        }));
      },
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
  var slug = function (a, b) {
    return (a + '-' + b).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  };
  var SERVICOS = TABELA.map(function (l) {
    return { id: slug(l[0], l[1]), categoria: l[0], nome: l[1], preco: l[2], duracao: l[3] };
  });
  var JANELAS = { 1: [[480, 720], [810, 1080]], 2: [[480, 720], [810, 1080]], 3: [[480, 720], [810, 1080]],
    4: [[480, 720], [810, 1080]], 5: [[480, 720], [810, 1080]], 6: [[480, 720]] };

  // O que o painel de demonstração (area-api.js) salvou neste navegador. Sem nada salvo, vale a tabela acima.
  var CHAVE_DEMO = 'jd-demo-dados';
  function demoGuardado() {
    try {
      var d = JSON.parse(localStorage.getItem(CHAVE_DEMO));
      return d && Array.isArray(d.servicos) && Array.isArray(d.semana) ? d : null;
    } catch (e) {
      return null;
    }
  }
  function minutos(hhmm) { var p = String(hhmm).split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  function servicosDemo() {
    var g = demoGuardado();
    if (!g) return SERVICOS;
    return g.servicos.filter(function (s) { return s.ativo !== false; }).map(function (s) {
      return { id: slug(s.categoria, s.nome), categoria: s.categoria, nome: s.nome, preco: Number(s.preco), duracao: Number(s.duracao) };
    });
  }
  function janelasDemo(data) {
    var dow = new Date(data + 'T00:00:00Z').getUTCDay();
    var g = demoGuardado();
    if (!g) return JANELAS[dow] || [];
    var especial = (g.diasDiferentes || []).filter(function (d) { return d.data === data; })[0];
    if (especial) return especial.abre ? [[minutos(especial.abre), minutos(especial.fecha)]] : [];
    var d = g.semana.filter(function (x) { return x.dia === dow; })[0];
    if (!d || !d.aberto) return [];
    if (!d.almoco) return [[minutos(d.abre), minutos(d.fecha)]];
    return [[minutos(d.abre), minutos(d.almocoInicio)], [minutos(d.almocoFim), minutos(d.fecha)]];
  }

  function esperar() { return new Promise(function (ok) { setTimeout(ok, 400 + Math.random() * 500); }); }
  function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function agoraRecife() {
    var d = new Date(Date.now() - 3 * 3600000);
    return { data: d.toISOString().slice(0, 10), minutos: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  function somarDias(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function ocupadoFicticio(data, m) { // ~35% dos horários "ocupados", sempre os mesmos
    var h = 0;
    var s = data + m;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000;
    return h < 350;
  }

  function criarApiDemo(modo) {
    var reservados = {};
    return {
      demo: true,
      config: async function () {
        await esperar();
        return { ok: true, servicos: servicosDemo(), whatsapp: '5587988321134', horizonte: 28 };
      },
      disponibilidade: async function (ids) {
        await esperar();
        var itens = servicosDemo().filter(function (s) { return ids.indexOf(s.id) !== -1; });
        var duracao = itens.reduce(function (t, s) { return t + s.duracao; }, 0);
        var agora = agoraRecife();
        var dias = [];
        for (var i = 0; i < 28; i++) {
          var data = somarDias(agora.data, i);
          var janelas = janelasDemo(data);
          var horarios = [];
          janelas.forEach(function (j) {
            for (var m = j[0]; m + duracao <= j[1]; m += 30) {
              if (i === 0 && m < agora.minutos + 120) continue;
              if (ocupadoFicticio(data, m) || reservados[data + ' ' + hhmm(m)]) continue;
              horarios.push(hhmm(m));
            }
          });
          dias.push({ data: data, fechado: !janelas.length, horarios: horarios });
        }
        return { ok: true, duracao: duracao, total: itens.reduce(function (t, s) { return t + s.preco; }, 0), dias: dias };
      },
      agendar: async function (dados) {
        await esperar();
        if (modo === 'ocupado') return { ok: false, erro: 'horario_indisponivel' };
        if (modo === 'limite') return { ok: false, erro: 'limite_telefone' };
        reservados[dados.data + ' ' + dados.hora] = true;
        var itens = servicosDemo().filter(function (s) { return dados.servicos.indexOf(s.id) !== -1; });
        return {
          ok: true,
          agendamento: {
            data: dados.data, hora: dados.hora,
            itens: itens.map(function (s) { return { nome: s.nome, preco: s.preco }; }),
            total: itens.reduce(function (t, s) { return t + s.preco; }, 0),
            duracao: itens.reduce(function (t, s) { return t + s.duracao; }, 0),
          },
        };
      },
    };
  }

  window.criarApi = function (apiUrl) {
    var params = new URLSearchParams(location.search);
    // "?demo" só vale no computador de quem está testando — nunca no site publicado
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (!apiUrl || (local && params.has('demo'))) return criarApiDemo(params.get('demo'));
    return criarApiReal(apiUrl);
  };
})();
