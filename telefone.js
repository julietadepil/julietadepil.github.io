/* Telefone celular brasileiro — mesmas regras do servidor (apps-script/Pedido.js normalizarTelefone). */
(function (raiz) {
  'use strict';

  function digitos(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }

  /** DDD + número, sem o 55 do país nem o 0 da operadora. */
  function nacional(v) {
    var d = digitos(v);
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    if (d.length === 12 && d[0] === '0') d = d.slice(1);
    return d;
  }

  function valido(v) {
    var d = nacional(v);
    return d.length === 11 && d[2] === '9' && d[0] !== '0';
  }

  /** "(87) 9 8832-1134" enquanto a pessoa digita ou cola. */
  function mascara(v) {
    var d = nacional(v).slice(0, 11);
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 3) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 3) + ' ' + d.slice(3);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 3) + ' ' + d.slice(3, 7) + '-' + d.slice(7);
  }

  var api = { nacional: nacional, valido: valido, mascara: mascara };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.JDTelefone = api;
})(this);
