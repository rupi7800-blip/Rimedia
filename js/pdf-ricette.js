/* =========================================================
   Ricettario di casa — PDF delle ricette (jsPDF, caricato da vendor/ solo quando serve)
   - una ricetta: titolo, descrizione, dati, foto, ingredienti, procedimento, note
   - ricettario: copertina, indice con numeri di pagina, una ricetta per pagina
   ========================================================= */
(function () {
  'use strict';
  var M = 18, W = 210, H = 297, LARG = W - 2 * M;
  var VERDE = [47, 74, 55], GRIGIO = [104, 112, 100], TERRA = [166, 95, 60];
  // i caratteri standard del PDF coprono l'alfabeto latino: sostituisco segni tipografici, tolgo emoji
  function t(s) {
    return String(s == null ? '' : s).replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201E]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
      .replace(/\u2022/g, '-').replace(/\u20AC/g, 'EUR').replace(/\u2153/g, '1/3').replace(/\u2154/g, '2/3').replace(/\u00A0/g, ' ').replace(/[\u2190-\u21FF]/g, '->')
      .replace(/[^\u0000-\u00FF]/g, '').replace(/[ \t]+/g, ' ').trim();
  }
  function jspdf() { return window.Formati.carica('jspdf.umd.min.js').then(function () { return window.jspdf.jsPDF; }); }
  function immagine(blob) {
    return new Promise(function (res) {
      if (!blob) return res(null);
      var u = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        // ricodifico in JPEG (accetta anche PNG/WebP) a dimensione contenuta
        var k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); res({ data: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height });
      };
      img.onerror = function () { URL.revokeObjectURL(u); res(null); };
      img.src = u;
    });
  }

  function scriviRicetta(doc, r, foto, opz) {
    var y = M;
    function spazio(h) { if (y + h > H - M - 8) { doc.addPage(); y = M; return true; } return false; }
    function par(testo, dim, stile, colore, rientro, interl) {
      doc.setFont('helvetica', stile || 'normal'); doc.setFontSize(dim); doc.setTextColor.apply(doc, colore || [30, 30, 30]);
      var lin = doc.splitTextToSize(t(testo), LARG - (rientro || 0)), h = dim * 0.3528 * (interl || 1.35);
      lin.forEach(function (l) { spazio(h); doc.text(l, M + (rientro || 0), y + h * 0.75); y += h; });
    }
    function titoletto(s) { spazio(14); y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor.apply(doc, VERDE); doc.text(t(s).toUpperCase(), M, y + 4); y += 6; doc.setDrawColor(227, 219, 203); doc.setLineWidth(0.4); doc.line(M, y, W - M, y); y += 3; }
    par(r.t || 'Ricetta', 21, 'bold', VERDE, 0, 1.2);
    if (r.s) { y += 1; par(r.s, 11.5, 'italic', GRIGIO); }
    var dati = [['Categoria', r.cat], ['Porzioni', r.porz], ['Tempo', r.tempo], ['Difficoltà', r.diff]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ': ' + x[1]; }).join('   ·   ');
    if (dati) { y += 2; par(dati, 10, 'normal', TERRA); }
    if (r.tag && r.tag.length) par('Tag: ' + r.tag.join(', '), 9, 'normal', GRIGIO);
    if (foto) {
      var fw = LARG, fh = fw * foto.h / foto.w; if (fh > 85) { fh = 85; fw = fh * foto.w / foto.h; }
      y += 3; spazio(fh + 2); try { doc.addImage(foto.data, 'JPEG', M + (LARG - fw) / 2, y, fw, fh); y += fh + 2; } catch (e) { /* immagine non valida */ }
    }
    if (r.ing && r.ing.length) {
      titoletto('Ingredienti');
      r.ing.forEach(function (x) {
        var nome = t(x[0]), q = t(x[1]);
        doc.setFontSize(11); var linee = doc.splitTextToSize(nome, LARG - 53), h = 11 * 0.3528 * 1.4;
        spazio(h * linee.length);
        doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30);
        // quadratino da spuntare a mano sulla carta stampata
        doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.3); doc.rect(M + 1, y + h * 0.75 - 3, 3.2, 3.2);
        linee.forEach(function (l, i) { doc.text(l, M + 7, y + h * 0.75 + i * h); });
        if (q) { doc.setTextColor.apply(doc, GRIGIO); doc.text(q, W - M, y + h * 0.75, { align: 'right', maxWidth: 46 }); }
        y += h * linee.length;
      });
    }
    if (r.st && r.st.length) {
      titoletto('Procedimento');
      r.st.forEach(function (s, i) {
        doc.setFontSize(11); var lin = doc.splitTextToSize(t(s), LARG - 10), h = 11 * 0.3528 * 1.4;
        spazio(Math.min(lin.length, 3) * h);
        doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, VERDE); doc.text((i + 1) + '.', M + 1, y + h * 0.75);
        doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30);
        lin.forEach(function (l, j) { if (j) spazio(h); doc.text(l, M + 9, y + h * 0.75); y += h; });
        y += 1.2;
      });
    }
    if (r.note) { titoletto('Note'); String(r.note).split('\n').forEach(function (l) { if (l.trim()) par(l, 10.5, 'normal', [50, 50, 50]); }); }
    if (r.fonte) { y += 2; par('Fonte: ' + r.fonte, 9, 'italic', GRIGIO); }
    return y;
  }
  function piedi(doc, titolo, da) {
    var n = doc.getNumberOfPages();
    for (var i = da || 1; i <= n; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GRIGIO);
      doc.text(t(titolo), M, H - 9); doc.text('pag. ' + i + ' di ' + n, W - M, H - 9, { align: 'right' });
    }
  }
  function nomeFile(s) { return (window.Archivio ? window.Archivio.slug(s) : 'ricetta') + '.pdf'; }

  // restituisce { blob, nome }
  function ricetta(r) {
    return Promise.all([jspdf(), window.Archivio.fileGet(r.foto).then(immagine)]).then(function (x) {
      var doc = new x[0]({ unit: 'mm', format: 'a4' });
      doc.setProperties({ title: t(r.t), author: 'Ricettario di casa', creator: 'Ricettario di casa (rupi7800-blip)' });
      scriviRicetta(doc, r, x[1]);
      piedi(doc, 'Ricettario di casa - ' + r.t);
      return { blob: doc.output('blob'), nome: nomeFile(r.t) };
    });
  }
  function ricettario(lista, titolo) {
    titolo = titolo || 'Il mio ricettario di casa';
    return jspdf().then(function (JsPDF) {
      var doc = new JsPDF({ unit: 'mm', format: 'a4' });
      doc.setProperties({ title: t(titolo), author: 'Ricettario di casa', creator: 'Ricettario di casa (rupi7800-blip)' });
      // copertina
      doc.setFillColor.apply(doc, VERDE); doc.rect(0, 0, W, H, 'F');
      doc.setTextColor(243, 238, 227); doc.setFont('helvetica', 'bold'); doc.setFontSize(34); doc.text(doc.splitTextToSize(t(titolo), LARG), W / 2, 110, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(13); doc.text(lista.length + (lista.length === 1 ? ' ricetta' : ' ricette') + '  ·  ' + new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }), W / 2, 130, { align: 'center' });
      // pagine dell'indice (riservate, poi compilate)
      var perPag = 34, pagIndice = Math.max(1, Math.ceil(lista.length / perPag));
      for (var i = 0; i < pagIndice; i++) doc.addPage();
      var inizi = [];
      return lista.reduce(function (p, r) {
        return p.then(function () { return window.Archivio.fileGet(r.foto).then(immagine); }).then(function (foto) {
          doc.addPage(); inizi.push(doc.getNumberOfPages()); scriviRicetta(doc, r, foto);
        });
      }, Promise.resolve()).then(function () {
        for (var p = 0; p < pagIndice; p++) {
          doc.setPage(2 + p); var y = M + 4;
          if (!p) { doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor.apply(doc, VERDE); doc.text('Indice', M, y + 4); y += 14; }
          doc.setFontSize(11);
          lista.slice(p * perPag, (p + 1) * perPag).forEach(function (r, k) {
            var idx = p * perPag + k; doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30);
            var tit = doc.splitTextToSize(t(r.t) + (r.cat ? '  (' + t(r.cat) + ')' : ''), LARG - 20)[0];
            doc.text(tit, M, y); doc.setTextColor.apply(doc, GRIGIO); doc.text(String(inizi[idx]), W - M, y, { align: 'right' });
            doc.link(M, y - 4, LARG, 6, { pageNumber: inizi[idx] }); y += 7;
          });
        }
        piedi(doc, titolo, 2);
        return { blob: doc.output('blob'), nome: nomeFile(titolo) };
      });
    });
  }
  // lista della spesa: un quadratino per prodotto (spuntato e barrato se già preso), quantità a destra
  function spesa(r, voci, persone) {
    return jspdf().then(function (JsPDF) {
      var doc = new JsPDF({ unit: 'mm', format: 'a4' }), y = M;
      doc.setProperties({ title: t('Lista della spesa - ' + r.t), author: 'Ricettario di casa', creator: 'Ricettario di casa (rupi7800-blip)' });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor.apply(doc, VERDE); doc.text('Lista della spesa', M, y + 6); y += 13;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(12); doc.setTextColor(30, 30, 30);
      doc.splitTextToSize(t('Per: ' + r.t + (persone ? ' (' + persone + (persone === 1 ? ' persona)' : ' persone)') : '')), LARG).forEach(function (l) { doc.text(l, M, y + 4); y += 6; });
      doc.setFontSize(9.5); doc.setTextColor.apply(doc, GRIGIO);
      var presi = voci.filter(function (o) { return o.p; }).length;
      doc.text(new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) + '  ·  ' + voci.length + (voci.length === 1 ? ' prodotto' : ' prodotti') + (presi ? '  ·  ' + presi + ' già presi' : ''), M, y + 3); y += 9;
      doc.setDrawColor(227, 219, 203); doc.setLineWidth(0.4); doc.line(M, y, W - M, y); y += 4;
      var h = 12 * 0.3528 * 1.55;
      voci.forEach(function (o) {
        doc.setFontSize(12); var lin = doc.splitTextToSize(t(o.n) || '(prodotto)', LARG - 58), qLin = o.q ? doc.splitTextToSize(t(o.q), 46) : [], alto = h * Math.max(lin.length, qLin.length, 1) + 2.5;
        if (y + alto > H - M - 8) { doc.addPage(); y = M; }
        var cy = y + h * 0.75 - 3.6;
        doc.setDrawColor(120, 120, 120); doc.setLineWidth(0.35); doc.rect(M + 1, cy, 4.2, 4.2);
        if (o.p) { doc.setDrawColor.apply(doc, VERDE); doc.setLineWidth(0.6); doc.line(M + 1.8, cy + 2.2, M + 2.9, cy + 3.4); doc.line(M + 2.9, cy + 3.4, M + 4.6, cy + 0.9); }
        doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, o.p ? GRIGIO : [30, 30, 30]);
        lin.forEach(function (l, i) {
          var yy = y + h * 0.75 + i * h; doc.text(l, M + 9, yy);
          if (o.p) { doc.setDrawColor.apply(doc, GRIGIO); doc.setLineWidth(0.3); doc.line(M + 9, yy - 1.3, M + 9 + doc.getTextWidth(l), yy - 1.3); }
        });
        if (qLin.length) { doc.setTextColor.apply(doc, GRIGIO); qLin.forEach(function (l, i) { doc.text(l, W - M, y + h * 0.75 + i * h, { align: 'right' }); }); }
        y += alto; doc.setDrawColor(239, 232, 218); doc.setLineWidth(0.2); doc.line(M + 9, y - 1.2, W - M, y - 1.2);
      });
      piedi(doc, 'Ricettario di casa - Lista della spesa');
      return { blob: doc.output('blob'), nome: 'spesa-' + nomeFile(r.t) };
    });
  }
  window.PdfRicette = { ricetta: ricetta, ricettario: ricettario, spesa: spesa, testoPdf: t };
})();
