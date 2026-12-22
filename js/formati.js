/* =========================================================
   Ricettario di casa — formati
   Importa ricette da file PDF, Word (.docx), Excel (.xlsx/.xls/.ods/.csv), JSON, Markdown e testo,
   e le esporta in Markdown. Le librerie (PDF.js, mammoth, SheetJS) sono in vendor/ e si caricano
   solo quando servono.
   Modello di ricetta:
   { id, t titolo, e icona, s descrizione, cat categoria, porz porzioni, tempo, diff,
     ing [[nome, quantità]], st [passi], note, tag [], fonte, foto (id file), allegato {id, nome, tipo} }
   ========================================================= */
(function () {
  'use strict';
  var BASE = (document.currentScript && document.currentScript.src || location.href).replace(/js\/[^/]*$/, '');
  var caricati = {};
  function carica(file) {
    if (!caricati[file]) caricati[file] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = BASE + 'vendor/' + file; s.onload = res;
      s.onerror = function () { delete caricati[file]; rej(new Error('Non riesco a caricare ' + file + ': controlla la connessione e riprova.')); };
      document.head.appendChild(s);
    });
    return caricati[file];
  }

  /* ---------- testo → ricette ---------- */
  var UNITA = 'kg|g|gr|hg|mg|l|lt|ml|cl|dl|cucchiai[on]?|cucchiaini?|cucchiaio|cucchiaino|tazz[ae]|tazzin[ae]|bicchier[ei]|pz|pezz[io]|spicchi?|fett[ae]|manciat[ae]|pizzic[oh]i?|bustin[ae]|vasett[io]|scatolett[ae]|mazz[oi]|rametti?|foglie?|cubetti?|panetti?';
  function pulisciRiga(l) { return String(l).replace(/^\s*(?:[-•*·–▪◦]|\d+\s*[.)°-]|\[\s?[xX ]?\])\s*/, '').trim(); }
  function righe(v) { return String(v || '').split(/\r?\n/).map(pulisciRiga).filter(Boolean); }
  function coppia(l) {
    l = pulisciRiga(l); var m;
    if ((m = l.match(/^(.+?)\s*[|\t]\s*(.+)$/))) return [m[1].trim(), m[2].trim()];
    if ((m = l.match(/^(.+?)\s*:\s*(.+)$/)) && m[2].length < 40) return [m[1].trim(), m[2].trim()];
    if ((m = l.match(new RegExp('^(\\d[\\d.,/½¼¾⅓⅔]*\\s*(?:' + UNITA + ')?\\.?)\\s+(?:di\\s+|d\')?(.+)$', 'i')))) return [m[2].trim(), m[1].trim()];
    if ((m = l.match(new RegExp('^(.+?)[\\s,]+(q\\.?\\s?b\\.?|\\d[\\d.,/½¼¾⅓⅔]*\\s*(?:' + UNITA + ')?\\.?)$', 'i')))) return [m[1].replace(/[,:-]\s*$/, '').trim(), m[2].trim()];
    return [l, ''];
  }
  var INTEST = [
    [/^(ingredienti|ingredients|cosa serve|occorrente|per l[ae]? ?\w*:?$)/i, 'ing'],
    [/^(procedimento|preparazione|istruzioni|passaggi|passi|metodo|come si fa|esecuzione|directions|method)/i, 'st'],
    [/^(note|consigli|suggeriment[io]|varianti|conservazione|trucchi|osservazioni)/i, 'note'],
    [/^(categoria|portata|tipo)\b/i, 'cat'], [/^(porzioni|dosi|persone|per\s+\d+\s+persone|serves)/i, 'porz'],
    [/^(tempo|tempi|durata|preparazione:\s*\d|cottura)\b/i, 'tempo'], [/^(difficolt[aà])/i, 'diff'],
    [/^(tag|etichette|parole chiave)/i, 'tag'], [/^(fonte|tratta da|link)/i, 'fonte'], [/^(descrizione|introduzione)/i, 's']
  ];
  function intestazione(l) {
    var x = l.replace(/^#+\s*/, '').replace(/^\*\*(.+)\*\*$/, '$1').trim();
    if (x.length > 70) return null;
    for (var i = 0; i < INTEST.length; i++) if (INTEST[i][0].test(x)) {
      var resto = x.replace(/^[^:]*:\s*/, ''); return { k: INTEST[i][1], resto: /:/.test(x) ? resto : '' };
    }
    return null;
  }
  // divide un testo che contiene più ricette (Markdown "# Titolo", separatori "---" o "Ricetta 1")
  function dividi(testo) {
    var t = String(testo || '').replace(/\r/g, '');
    var parti = t.split(/\n\s*(?:-{3,}|={3,}|\*{3,})\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    if (parti.length > 1) return parti;
    var h1 = t.split(/\n(?=#\s+[^#])/).map(function (p) { return p.trim(); }).filter(Boolean);
    if (h1.length > 1 && h1.filter(function (p) { return /\n#{2,3}\s*(ingredienti|procedimento|preparazione)/i.test('\n' + p); }).length > 1) return h1;
    return [t.trim()].filter(Boolean);
  }
  function daTesto(testo) {
    var L = String(testo || '').replace(/\r/g, '').split('\n'), r = { ing: [], st: [], note: '', tag: [] }, cur = null, libere = [];
    for (var i = 0; i < L.length; i++) {
      var raw = L[i], l = raw.trim(); if (!l) continue;
      if (!r.t) { var tt = l.replace(/^#+\s*/, '').replace(/^\*\*(.+)\*\*$/, '$1').replace(/^ricetta\s*\d*\s*[:.-]\s*/i, '').trim(); if (!intestazione(l) || /^#\s/.test(l)) { r.t = tt.replace(/[:.]$/, '').slice(0, 120); continue; } }
      // metadati in elenco: "- Categoria: Dolci"
      var meta = l.replace(/^[-*•]\s*/, '').match(/^(categoria|portata|porzioni|dosi|persone|tempo|tempo totale|preparazione|cottura|difficolt[aà]|tag|etichette|fonte|icona|descrizione)\s*:\s*(.+)$/i);
      if (meta && (cur === null || cur === 'meta')) { metaSet(r, meta[1].toLowerCase(), meta[2].trim()); cur = 'meta'; continue; }
      var h = intestazione(l);
      if (h && (/^#/.test(l) || /:\s*$/.test(l) || /^\*\*/.test(l) || h.resto === '' || ['cat', 'porz', 'tempo', 'diff', 'tag', 'fonte', 's'].indexOf(h.k) >= 0)) {
        cur = h.k; if (h.resto) metti(r, cur, h.resto); if (['cat', 'porz', 'tempo', 'diff', 'tag', 'fonte', 's'].indexOf(cur) >= 0) cur = null; continue;
      }
      if (cur && cur !== 'meta') metti(r, cur, raw); else libere.push(l);
    }
    // testo senza intestazioni: elenchi numerati → passi, puntati o con quantità → ingredienti
    libere.forEach(function (l) {
      if (/^\d+\s*[.)]\s+/.test(l)) r.st.push(pulisciRiga(l));
      else if (/^[-•*·▪]\s/.test(l) || (coppia(l)[1] && l.length < 60)) r.ing.push(coppia(l));
      else if (!r.s && l.length <= 160 && !r.st.length) r.s = l;
      else if (l.length > 60) r.st.push(l);
      else r.note += (r.note ? '\n' : '') + l;
    });
    r.note = r.note.trim();
    if (!r.t) r.t = 'Ricetta importata';
    return r;
  }
  function metaSet(r, k, v) {
    if (/categoria|portata/.test(k)) r.cat = v;
    else if (/porzioni|dosi|persone/.test(k)) r.porz = v;
    else if (/tempo|preparazione|cottura/.test(k)) r.tempo = r.tempo ? r.tempo + ', ' + (k === 'tempo' ? '' : k + ' ') + v : (k === 'cottura' ? 'cottura ' : k === 'preparazione' ? 'preparazione ' : '') + v;
    else if (/difficolt/.test(k)) r.diff = v;
    else if (/tag|etichette/.test(k)) r.tag = v.split(/[,;]/).map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
    else if (k === 'fonte') r.fonte = v;
    else if (k === 'icona') r.e = [...v.trim()].slice(0, 4).join('');
    else if (k === 'descrizione') r.s = v;
  }
  function metti(r, k, v) {
    if (k === 'ing') { pezzi(v).forEach(function (x) { r.ing.push(coppia(x)); }); }
    else if (k === 'st') { var p = pulisciRiga(v); if (p) r.st.push(p); }
    else if (k === 'note') { r.note += (r.note ? '\n' : '') + pulisciRiga(v); }
    else metaSet(r, ({ cat: 'categoria', porz: 'porzioni', tempo: 'tempo', diff: 'difficoltà', tag: 'tag', fonte: 'fonte', s: 'descrizione' })[k], pulisciRiga(v));
  }
  function pezzi(v) { var p = pulisciRiga(v); if (!p) return []; return p.length > 80 && /;/.test(p) ? p.split(/;\s*/) : [p]; }

  /* ---------- ricetta → Markdown (formato di scambio del Ricettario) ---------- */
  function inMarkdown(r) {
    var o = ['# ' + (r.t || 'Ricetta')];
    if (r.s) o.push('', r.s);
    var m = [['Categoria', r.cat], ['Porzioni', r.porz], ['Tempo', r.tempo], ['Difficoltà', r.diff], ['Tag', (r.tag || []).join(', ')], ['Icona', r.e], ['Fonte', r.fonte]].filter(function (x) { return x[1]; });
    if (m.length) { o.push(''); m.forEach(function (x) { o.push('- ' + x[0] + ': ' + x[1]); }); }
    o.push('', '## Ingredienti'); (r.ing || []).forEach(function (x) { o.push('- ' + x[0] + (x[1] ? ' | ' + x[1] : '')); });
    o.push('', '## Procedimento'); (r.st || []).forEach(function (x, i) { o.push((i + 1) + '. ' + x); });
    if (r.note) o.push('', '## Note', r.note);
    return o.join('\n') + '\n';
  }

  /* ---------- JSON ---------- */
  function normalizza(x) {
    if (!x || typeof x !== 'object') return null;
    var r = {
      t: String(x.t || x.titolo || x.title || x.nome || x.name || '').trim(), e: x.e || x.icona || '', s: String(x.s || x.descrizione || x.description || ''),
      cat: String(x.cat || x.categoria || x.category || ''), porz: String(x.porz || x.porzioni || x.servings || x.persone || ''),
      tempo: String(x.tempo || x.time || x.durata || ''), diff: String(x.diff || x.difficolta || x['difficoltà'] || ''),
      fonte: String(x.fonte || x.source || x.url || ''), note: '', tag: []
    };
    var ing = x.ing || x.ingredienti || x.ingredients || [];
    if (typeof ing === 'string') ing = righe(ing);
    r.ing = ing.map(function (v) { return Array.isArray(v) ? [String(v[0] || ''), String(v[1] || '')] : (v && typeof v === 'object') ? [String(v.nome || v.name || v.ingrediente || ''), String(v.quantita || v['quantità'] || v.qty || v.quantity || '')] : coppia(String(v)); }).filter(function (v) { return v[0]; });
    var st = x.st || x.procedimento || x.passi || x.steps || x.instructions || [];
    r.st = (typeof st === 'string' ? righe(st) : st.map(function (v) { return typeof v === 'string' ? v : (v && (v.testo || v.text)) || ''; })).filter(Boolean);
    var note = [x.note, x.tip, x.consigli && [].concat(x.consigli).join('\n'), x.varianti && 'Varianti: ' + [].concat(x.varianti).join(' — '), x.keep && 'Conservazione: ' + x.keep, x.allerg && 'Allergeni: ' + x.allerg, x.warn && 'Attenzione: ' + x.warn].filter(Boolean);
    r.note = note.join('\n');
    var tag = x.tag || x.tags || x.etichette || [];
    r.tag = (typeof tag === 'string' ? tag.split(/[,;]/) : tag).map(function (v) { return String(v).trim().toLowerCase(); }).filter(Boolean);
    if (x.min && !r.tempo) r.tempo = 'infusione ' + x.min + ' min';
    return r.t ? r : null;
  }
  function daJSON(j) {
    if (Array.isArray(j)) return j.map(normalizza).filter(Boolean);
    if (j && (j.app === 'Ricettario' || j.app === 'Quaderno di cucina' || j.app === 'Ricettario di casa' || j.tipo === 'backup') && Array.isArray(j.ricette)) return { backup: j };
    if (j && Array.isArray(j.ricette)) return j.ricette.map(normalizza).filter(Boolean);
    if (j && j.type === 'mie-idee' && Array.isArray(j.items)) return j.items.filter(function (x) { return x.mk === 'ricetta' || x.mk === 'tisana'; }).map(normalizza).filter(Boolean);
    if (j && j.app === 'rimedia' && j.data) return rimediaInRicette(j.data);
    var r = normalizza(j); return r ? [r] : [];
  }
  function rimediaInRicette(d) {
    var l = [];
    (d.mine || []).forEach(function (x) { if (x.mk === 'ricetta' || x.mk === 'tisana') { var r = normalizza(x); if (r) { r.e = x.e; if (x.mk === 'tisana') r.cat = 'Bevande e tisane'; l.push(r); } } });
    (d.favs || []).forEach(function (f) { if ((f.kind === 'ricetta' || f.kind === 'tisana') && f.it && f.it.ai) { var r = normalizza(f.it); if (r) { r.e = f.it.e; l.push(r); } } });
    return l;
  }

  /* ---------- file ---------- */
  function estensione(n) { return (/\.([a-z0-9]+)$/i.exec(n || '') || ['', ''])[1].toLowerCase(); }
  function testoPDF(file) {
    return carica('pdf.min.js').then(function () {
      var pdfjs = window.pdfjsLib; pdfjs.GlobalWorkerOptions.workerSrc = BASE + 'vendor/pdf.worker.min.js';
      return file.arrayBuffer().then(function (buf) { return pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise; });
    }).then(function (doc) {
      var pagine = [];
      for (var i = 1; i <= doc.numPages; i++) pagine.push(i);
      return pagine.reduce(function (p, n) {
        return p.then(function (acc) {
          return doc.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
            // ricostruisce le righe raggruppando i pezzi di testo per posizione verticale
            var righeY = [];
            tc.items.forEach(function (it) {
              if (!it.str) return; var y = Math.round(it.transform[5]), x = it.transform[4];
              var rg = righeY.find(function (q) { return Math.abs(q.y - y) <= 2; });
              if (!rg) { rg = { y: y, pezzi: [] }; righeY.push(rg); } rg.pezzi.push({ x: x, s: it.str });
            });
            righeY.sort(function (a, b) { return b.y - a.y; });
            var out = [], ultima = null;
            righeY.forEach(function (rg) {
              if (ultima !== null && ultima - rg.y > 22) out.push('');
              out.push(rg.pezzi.sort(function (a, b) { return a.x - b.x; }).map(function (q) { return q.s; }).join(' ').replace(/\s+/g, ' ').trim()); ultima = rg.y;
            });
            return acc.concat(out, ['']);
          });
        });
      }, Promise.resolve([])).then(function (r) { return r.join('\n'); });
    });
  }
  function testoWord(file) { return carica('mammoth.browser.min.js').then(function () { return file.arrayBuffer(); }).then(function (buf) { return window.mammoth.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return r.value; }); }
  var COLONNE = { titolo: 't', nome: 't', ricetta: 't', title: 't', categoria: 'cat', portata: 'cat', porzioni: 'porz', persone: 'porz', dosi: 'porz', tempo: 'tempo', durata: 'tempo', difficolta: 'diff', 'difficoltà': 'diff', ingredienti: 'ing', ingredients: 'ing', procedimento: 'st', preparazione: 'st', passi: 'st', istruzioni: 'st', note: 'note', tag: 'tag', etichette: 'tag', fonte: 'fonte', descrizione: 's', icona: 'e' };
  function daFoglio(file) {
    var csv = estensione(file.name) === 'csv';
    return carica('xlsx.full.min.js').then(function () { return csv ? file.text() : file.arrayBuffer(); }).then(function (buf) {
      // CSV: riconosce il separatore (il punto e virgola è quello dell'Excel italiano)
      var wb = csv ? window.XLSX.read(buf.replace(/^\uFEFF/, ''), { type: 'string', FS: separatore(buf) }) : window.XLSX.read(buf, { type: 'array' }), out = [], liberi = [];
      wb.SheetNames.forEach(function (nome) {
        var righeF = window.XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: '', raw: false }).filter(function (r) { return r.some(function (c) { return String(c).trim(); }); });
        if (!righeF.length) return;
        var intest = righeF[0].map(function (c) { return String(c).trim().toLowerCase(); });
        var mappa = intest.map(function (c) { return COLONNE[c] || COLONNE[c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')] || null; });
        if (mappa.indexOf('t') >= 0) {
          // una ricetta per riga
          righeF.slice(1).forEach(function (r) {
            var o = {}; mappa.forEach(function (k, i) { if (k && String(r[i]).trim()) o[k] = String(r[i]).trim(); });
            if (!o.t) return;
            if (o.ing) o.ing = (/\n/.test(o.ing) ? righe(o.ing) : o.ing.split(/;\s*/)).map(coppia);
            if (o.st) o.st = /\n/.test(o.st) ? righe(o.st) : o.st.split(/(?<=\.)\s+(?=[A-ZÀ-Ú])/).map(function (s) { return s.trim(); }).filter(Boolean);
            out.push(normalizza(o));
          });
        } else {
          // foglio libero: lo leggo come testo (titolo dal nome del foglio se manca)
          var testo = righeF.map(function (r) { return r.filter(function (c) { return String(c).trim(); }).join(' | '); }).join('\n');
          var r = daTesto(testo); if (r.t === 'Ricetta importata' && nome) r.t = nome; liberi.push(r);
        }
      });
      // i fogli senza colonna «Titolo» si leggono come testo solo se nel file non c'è una tabella di ricette
      // (così il foglio «Ingredienti» di un'esportazione non diventa una ricetta)
      return (out.length ? out : liberi).filter(Boolean);
    });
  }
  function separatore(t) { var r = String(t).split(/\r?\n/)[0] || '', c = function (ch) { return r.split(ch).length - 1; }; var x = [[';', c(';')], [',', c(',')], ['\t', c('\t')]].sort(function (a, b) { return b[1] - a[1]; }); return x[0][1] ? x[0][0] : ','; }
  /* ---------- ricette → Excel (stesse colonne riconosciute dall'importazione) ---------- */
  var INTEST_XLS = ['Titolo', 'Categoria', 'Porzioni', 'Tempo', 'Difficoltà', 'Ingredienti', 'Procedimento', 'Note', 'Tag', 'Fonte', 'Descrizione', 'Icona'];
  function inExcel(lista) {
    return carica('xlsx.full.min.js').then(function () {
      var X = window.XLSX, wb = X.utils.book_new();
      var righeR = [INTEST_XLS].concat(lista.map(function (r) {
        return [r.t || '', r.cat || '', r.porz || '', r.tempo || '', r.diff || '',
          (r.ing || []).map(function (x) { return x[0] + (x[1] ? ' | ' + x[1] : ''); }).join('\n'),
          (r.st || []).join('\n'), r.note || '', (r.tag || []).join(', '), r.fonte || '', r.s || '', r.e || ''];
      }));
      var ws = X.utils.aoa_to_sheet(righeR);
      ws['!cols'] = [30, 20, 9, 14, 12, 42, 70, 40, 22, 22, 36, 6].map(function (w) { return { wch: w }; });
      ws['!autofilter'] = { ref: 'A1:L' + righeR.length };
      X.utils.book_append_sheet(wb, ws, 'Ricette');
      // un ingrediente per riga: comodo per filtrare o fare la lista della spesa
      var righeI = [['Nome ricetta', 'Ingrediente', 'Quantità', 'Categoria']];
      lista.forEach(function (r) { (r.ing || []).forEach(function (x) { righeI.push([r.t || '', x[0] || '', x[1] || '', r.cat || '']); }); });
      var wi = X.utils.aoa_to_sheet(righeI);
      wi['!cols'] = [30, 30, 16, 20].map(function (w) { return { wch: w }; });
      wi['!autofilter'] = { ref: 'A1:D' + righeI.length };
      X.utils.book_append_sheet(wb, wi, 'Ingredienti');
      var buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
      return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    });
  }
  // legge un file e restituisce { ricette:[...], testo, backup } ; lancia errori comprensibili
  function leggiFile(file) {
    var ext = estensione(file.name);
    if (ext === 'json') return file.text().then(function (t) { var j; try { j = JSON.parse(t); } catch (e) { throw new Error(file.name + ': JSON non valido.'); } var x = daJSON(j); return x.backup ? { backup: x.backup } : { ricette: x }; });
    if (ext === 'md' || ext === 'markdown' || ext === 'txt' || ext === 'text' || file.type === 'text/plain') return file.text().then(function (t) { return { testo: t, ricette: dividi(t).map(daTesto) }; });
    if (ext === 'pdf') return testoPDF(file).then(function (t) { if (!t.replace(/\s/g, '')) throw new Error(file.name + ': il PDF non contiene testo selezionabile (forse è una scansione o una foto).'); return { testo: t, ricette: dividi(t).map(daTesto), originale: true }; });
    if (ext === 'docx') return testoWord(file).then(function (t) { return { testo: t, ricette: dividi(t).map(daTesto), originale: true }; });
    if (ext === 'doc') return Promise.reject(new Error(file.name + ': il vecchio formato .doc non è leggibile dal browser. Salvalo come .docx o .pdf da Word e riprova.'));
    if (['xlsx', 'xls', 'xlsm', 'ods', 'csv'].indexOf(ext) >= 0) return daFoglio(file).then(function (l) { return { ricette: l, originale: ext !== 'csv' }; });
    return Promise.reject(new Error(file.name + ': formato non supportato. Usa pdf, docx, xlsx, xls, ods, csv, json, md o txt.'));
  }

  window.Formati = { inExcel: inExcel, daTesto: daTesto, dividi: dividi, coppia: coppia, righe: righe, inMarkdown: inMarkdown, daJSON: daJSON, normalizza: normalizza, leggiFile: leggiFile, estensione: estensione, carica: carica, rimediaInRicette: rimediaInRicette, BASE: BASE };
})();
