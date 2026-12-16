/**
 * Regras da Área da Julieta (painel com senha): validação e conversão para a planilha.
 * Arquivo autossuficiente: roda igual no Apps Script, no Node (tests/painel-regras.test.js)
 * e no navegador (site/painel-regras.js é uma cópia exata, gerada por ferramentas/juntar-script.js).
 */
var PainelRegras = (function () {
  'use strict';

  var DIA_MS = 86400000;
  var ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
  var NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var DIAS_EXTENSO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MAX_SERVICOS = 100;
  var MAX_DIAS_DE_UMA_VEZ = 62;
  var MAX_DIAS_A_FRENTE = 365;

  function texto(v) { return String(v == null ? '' : v).trim(); }

  function semAcento(v) {
    return texto(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function slug(categoria, nome) {
    return [categoria, nome].map(function (p) {
      return semAcento(p).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }).filter(Boolean).join('-');
  }

  /** "08:30" → 510; qualquer outra coisa → null. */
  function minutos(hhmm) {
    var m = texto(hhmm).match(/^(\d{2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    return +m[1] * 60 + +m[2];
  }

  function hhmm(min) {
    return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2);
  }

  function dataValida(iso) {
    var m = texto(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  function somarDias(iso, n) {
    return new Date(Date.parse(iso + 'T00:00:00Z') + n * DIA_MS).toISOString().slice(0, 10);
  }

  function diasEntre(de, ate) {
    return Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / DIA_MS);
  }

  /** Data de hoje em Petrolina (UTC−3, sem horário de verão). */
  function hojeRecife(agoraMs) {
    return new Date(agoraMs - 3 * 3600000).toISOString().slice(0, 10);
  }

  /** '2026-12-25' → 'sexta-feira, 25 de dezembro' */
  function dataPorExtenso(iso) {
    var d = new Date(Date.parse(iso + 'T12:00:00Z'));
    return DIAS_EXTENSO[d.getUTCDay()] + ', ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()];
  }

  function lerPreco(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : null;
    var s = texto(v).replace(/[R$\s]/g, '');
    if (!/^\d+([.,]\d{1,2})?$/.test(s)) return null;
    return Math.round(Number(s.replace(',', '.')) * 100) / 100;
  }

  function nomeCurto(nome) {
    var n = texto(nome);
    return '“' + (n.length > 30 ? n.slice(0, 30) + '…' : n) + '”';
  }

  function erro(mensagem) { return { ok: false, mensagem: mensagem }; }

  // ---------- Serviços ----------

  function validarServicos(lista) {
    if (!Array.isArray(lista) || !lista.length) return erro('Deixe pelo menos um serviço aparecendo na página.');
    if (lista.length > MAX_SERVICOS) return erro('São serviços demais (máximo ' + MAX_SERVICOS + ').');
    var vistos = {};
    var saida = [];
    for (var i = 0; i < lista.length; i++) {
      var s = lista[i] || {};
      var nome = texto(s.nome);
      var categoria = texto(s.categoria);
      if (!nome) return erro('Tem um serviço sem nome.');
      if (nome.length > 60) return erro(nomeCurto(nome) + ': o nome pode ter até 60 letras.');
      if (!categoria) return erro(nomeCurto(nome) + ': escreva a categoria.');
      if (categoria.length > 40) return erro(nomeCurto(nome) + ': a categoria pode ter até 40 letras.');
      var preco = lerPreco(s.preco);
      if (preco == null || preco < 1 || preco > 9999) {
        return erro(nomeCurto(nome) + ': o preço precisa ser de R$ 1,00 a R$ 9.999,00.');
      }
      var duracao = Number(s.duracao);
      if (s.duracao === '' || s.duracao == null || !isFinite(duracao) || duracao < 5 || duracao > 600 || duracao % 5 !== 0) {
        return erro(nomeCurto(nome) + ': o tempo precisa ser de 5 minutos a 10 horas, de 5 em 5 minutos.');
      }
      var id = slug(categoria, nome);
      if (vistos[id]) return erro(nomeCurto(nome) + ' aparece duas vezes em ' + categoria + '.');
      vistos[id] = true;
      saida.push({ categoria: categoria, nome: nome, preco: preco, duracao: duracao, ativo: s.ativo !== false });
    }
    if (!saida.some(function (s) { return s.ativo; })) return erro('Deixe pelo menos um serviço aparecendo na página.');
    return { ok: true, servicos: saida };
  }

  function linhasDeServicos(servicos) {
    return servicos.map(function (s) {
      return [s.categoria, s.nome, s.preco, s.duracao, s.ativo ? 'sim' : 'não'];
    });
  }

  // ---------- Semana ----------

  function diaFechado(dia) {
    return { dia: dia, aberto: false, abre: '', fecha: '', almoco: false, almocoInicio: '', almocoFim: '' };
  }

  function validarSemana(semana) {
    if (!Array.isArray(semana) || semana.length !== 7) return erro('O horário da semana está incompleto. Recarregue a página.');
    var porDia = {};
    semana.forEach(function (d) { if (d && ORDEM_SEMANA.indexOf(d.dia) !== -1) porDia[d.dia] = d; });
    if (Object.keys(porDia).length !== 7) return erro('O horário da semana está incompleto. Recarregue a página.');

    var saida = [];
    for (var i = 0; i < ORDEM_SEMANA.length; i++) {
      var dia = ORDEM_SEMANA[i];
      var d = porDia[dia];
      var nome = NOMES_DIAS[dia];
      if (!d.aberto) { saida.push(diaFechado(dia)); continue; }
      var abre = minutos(d.abre);
      var fecha = minutos(d.fecha);
      if (abre == null || fecha == null) return erro(nome + ': confira a hora de abrir e de fechar.');
      if (fecha <= abre) return erro(nome + ': a hora de fechar precisa ser depois da de abrir.');
      var item = { dia: dia, aberto: true, abre: hhmm(abre), fecha: hhmm(fecha), almoco: false, almocoInicio: '', almocoFim: '' };
      if (d.almoco) {
        var ai = minutos(d.almocoInicio);
        var af = minutos(d.almocoFim);
        if (ai == null || af == null || !(abre < ai && ai < af && af < fecha)) {
          return erro(nome + ': o almoço precisa começar e terminar dentro do horário de trabalho.');
        }
        item.almoco = true;
        item.almocoInicio = hhmm(ai);
        item.almocoFim = hhmm(af);
      }
      saida.push(item);
    }
    if (!saida.some(function (d) { return d.aberto; })) return erro('Deixe pelo menos um dia aberto na semana.');
    return { ok: true, semana: saida };
  }

  /** Janelas da planilha ({0: [{inicio, fim}], …}) → 7 dias, de segunda a domingo. */
  function semanaDeHorarios(horarios) {
    return ORDEM_SEMANA.map(function (dia) {
      var j = (horarios && horarios[dia]) || [];
      if (!j.length) return diaFechado(dia);
      var item = { dia: dia, aberto: true, abre: hhmm(j[0].inicio), fecha: hhmm(j[j.length - 1].fim), almoco: false, almocoInicio: '', almocoFim: '' };
      if (j.length > 1) {
        item.almoco = true;
        item.almocoInicio = hhmm(j[0].fim);
        item.almocoFim = hhmm(j[1].inicio);
      }
      return item;
    });
  }

  function linhasDeSemana(semana) {
    return ORDEM_SEMANA.map(function (dia) {
      var d = semana.filter(function (x) { return x.dia === dia; })[0] || diaFechado(dia);
      return [NOMES_DIAS[dia], d.aberto ? d.abre : '', d.aberto ? d.fecha : '', d.almoco ? d.almocoInicio : '', d.almoco ? d.almocoFim : ''];
    });
  }

  // ---------- Dias diferentes ----------

  /** d = {data, ate?, aberto, abre, fecha} → {ok, dia (o primeiro), dias (um por data)} */
  function validarDia(d, hoje) {
    d = d || {};
    var data = texto(d.data);
    var limite = somarDias(hoje, MAX_DIAS_A_FRENTE);
    if (!dataValida(data) || data < hoje || data > limite) return erro('Escolha uma data de hoje até daqui a um ano.');
    var ate = texto(d.ate) || data;
    if (!dataValida(ate) || ate < data || ate > limite) return erro('A data "até" precisa ser igual ou depois da primeira data.');
    if (diasEntre(data, ate) + 1 > MAX_DIAS_DE_UMA_VEZ) return erro('Escolha no máximo ' + MAX_DIAS_DE_UMA_VEZ + ' dias de uma vez.');

    var abre = null;
    var fecha = null;
    if (d.aberto) {
      var a = minutos(d.abre);
      var f = minutos(d.fecha);
      if (a == null || f == null) return erro('Escolha a hora de abrir e a de fechar.');
      if (f <= a) return erro('A hora de fechar precisa ser depois da de abrir.');
      abre = hhmm(a);
      fecha = hhmm(f);
    }
    var dias = [];
    for (var x = data; x <= ate; x = somarDias(x, 1)) dias.push({ data: x, abre: abre, fecha: fecha });
    return { ok: true, dia: dias[0], dias: dias };
  }

  function porData(a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; }

  function linhasDeDias(lista, hoje) {
    return (lista || []).filter(function (d) { return d.data >= hoje; }).slice().sort(porData).map(function (d) {
      return [d.data, d.abre || '', d.fecha || '', ''];
    });
  }

  /** Dias seguidos com o mesmo horário viram um grupo só (para a lista do painel). */
  function agruparDias(lista) {
    var grupos = [];
    (lista || []).slice().sort(porData).forEach(function (d) {
      var g = grupos[grupos.length - 1];
      if (g && somarDias(g.ate, 1) === d.data && g.abre === d.abre && g.fecha === d.fecha) {
        g.ate = d.data;
        g.datas.push(d.data);
      } else {
        grupos.push({ de: d.data, ate: d.data, abre: d.abre, fecha: d.fecha, datas: [d.data] });
      }
    });
    return grupos;
  }

  return {
    NOMES_DIAS: NOMES_DIAS,
    ORDEM_SEMANA: ORDEM_SEMANA,
    minutos: minutos,
    hhmm: hhmm,
    somarDias: somarDias,
    hojeRecife: hojeRecife,
    dataPorExtenso: dataPorExtenso,
    slug: slug,
    validarServicos: validarServicos,
    linhasDeServicos: linhasDeServicos,
    validarSemana: validarSemana,
    semanaDeHorarios: semanaDeHorarios,
    linhasDeSemana: linhasDeSemana,
    validarDia: validarDia,
    linhasDeDias: linhasDeDias,
    agruparDias: agruparDias,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelRegras;
