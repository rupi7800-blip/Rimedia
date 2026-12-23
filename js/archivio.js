/* =========================================================
   Ricettario di casa — archivio
   - Memoria principale: IndexedDB "ricettario" (ricette, foto e file originali, impostazioni).
   - Cartella sul dispositivo (dove il browser lo permette, File System Access API):
     l'app crea la cartella "Ricettario di casa" con le sottocartelle (una cartella "Ricettario" o "Quaderno di cucina" già collegata resta valida)
       ricette/      una scheda .json e una copia leggibile .md per ogni ricetta
       foto/         le foto delle ricette
       originali/    i file importati (pdf, word, excel…)
       pdf/          i PDF creati dall'app
       esportazioni/ i file Excel e le liste della spesa (.txt)
       backup/       i backup (si tengono gli ultimi 10)
       da-importare/ metti qui dei file e premi "Importa dalla cartella"
   - Backup: un unico file .json con ricette, foto e file originali.
   Nessun dato esce dal dispositivo.
   ========================================================= */
(function () {
  'use strict';
  var DBN = 'ricettario', VER = 1, CARTELLA = 'Ricettario di casa', VECCHIE = ['Ricettario', 'Quaderno di cucina'], MAXBK = 10;
  var SOTTO = ['ricette', 'foto', 'originali', 'pdf', 'esportazioni', 'backup', 'da-importare'];
  var dbp = null;

  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open(DBN, VER);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('ricette')) d.createObjectStore('ricette', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('file')) d.createObjectStore('file');
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(store, modo, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, modo), s = t.objectStore(store), q = fn(s);
        t.oncomplete = function () { res(q && 'result' in q ? q.result : undefined); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('operazione annullata')); };
      });
    });
  }
  var kvGet = function (k) { return tx('kv', 'readonly', function (s) { return s.get(k); }); };
  var kvSet = function (k, v) { return tx('kv', 'readwrite', function (s) { return s.put(v, k); }); };
  var kvDel = function (k) { return tx('kv', 'readwrite', function (s) { return s.delete(k); }); };

  /* ---------- ricette ---------- */
  function tutte() { return tx('ricette', 'readonly', function (s) { return s.getAll(); }).then(function (l) { return l || []; }); }
  function prendi(id) { return tx('ricette', 'readonly', function (s) { return s.get(id); }); }
  function salva(r) {
    r.mod = Date.now(); if (!r.creata) r.creata = r.mod;
    return tx('ricette', 'readwrite', function (s) { return s.put(r); }).then(function () {
      specchio(r).catch(function () { });
      return r;
    });
  }
  function salvaMolte(lista) {
    var now = Date.now();
    return tx('ricette', 'readwrite', function (s) { lista.forEach(function (r, i) { r.mod = r.mod || now + i; if (!r.creata) r.creata = r.mod; s.put(r); }); })
      .then(function () { return cartellaPronta().then(function (h) { if (h) return lista.reduce(function (p, r) { return p.then(function () { return specchio(r); }); }, Promise.resolve()); }).catch(function () { }); })
      .then(function () { return lista.length; });
  }
  function elimina(id) {
    return prendi(id).then(function (r) {
      return tx('ricette', 'readwrite', function (s) { return s.delete(id); }).then(function () {
        if (r) { [r.foto, r.allegato && r.allegato.id].filter(Boolean).forEach(function (f) { fileDel(f); }); rimuoviDaCartella(r).catch(function () { }); }
      });
    });
  }

  /* ---------- file binari (foto, originali) ---------- */
  function filePut(id, blob) { return tx('file', 'readwrite', function (s) { return s.put(blob, id); }).then(function () { return id; }); }
  function fileGet(id) { return id ? tx('file', 'readonly', function (s) { return s.get(id); }) : Promise.resolve(null); }
  function fileDel(id) { return tx('file', 'readwrite', function (s) { return s.delete(id); }); }

  /* ---------- cartella sul dispositivo ---------- */
  var supportato = typeof window.showDirectoryPicker === 'function';
  function permesso(h, chiedi) {
    var o = { mode: 'readwrite' };
    return Promise.resolve(h.queryPermission ? h.queryPermission(o) : 'granted').then(function (p) {
      if (p === 'granted') return true;
      if (!chiedi || !h.requestPermission) return false;
      return h.requestPermission(o).then(function (x) { return x === 'granted'; });
    });
  }
  function cartella() { return supportato ? kvGet('cartella').catch(function () { return null; }) : Promise.resolve(null); }
  // restituisce la cartella del Ricettario solo se il permesso è già concesso (senza chiedere)
  function cartellaPronta(chiedi) {
    return cartella().then(function (h) { if (!h) return null; return permesso(h, chiedi).then(function (ok) { return ok ? h : null; }); });
  }
  function scegliCartella() {
    // l'utente sceglie dove; l'app crea dentro la cartella del Ricettario con le sottocartelle
    return window.showDirectoryPicker({ mode: 'readwrite', id: 'ricettario' }).then(function (base) {
      var p = base.name === CARTELLA || VECCHIE.indexOf(base.name) >= 0 ? Promise.resolve(base) : base.getDirectoryHandle(CARTELLA, { create: true });
      return p.then(function (h) {
        return Promise.all(SOTTO.map(function (n) { return h.getDirectoryHandle(n, { create: true }); }))
          .then(function () { return h.getFileHandle('LEGGIMI.txt', { create: true }); })
          .then(function (fh) { return scriviFile(fh, 'Cartella del Ricettario di casa (autore: rupi7800-blip)\n\nricette/       una scheda .json e una copia .md per ogni ricetta\nfoto/          foto delle ricette\noriginali/     file importati (pdf, word, excel…)\npdf/           PDF creati dall\'app\nesportazioni/  file Excel e liste della spesa (.txt)\nbackup/        backup completi (ultimi ' + MAXBK + ')\nda-importare/  metti qui dei file e premi "Importa dalla cartella" nell\'app\n'); })
          .then(function () { return kvSet('cartella', h); }).then(function () { return h; });
      });
    });
  }
  function scollegaCartella() { return kvDel('cartella'); }
  function sotto(h, n) { return h.getDirectoryHandle(n, { create: true }); }
  function scriviFile(fh, dati) { return fh.createWritable().then(function (w) { return w.write(dati).then(function () { return w.close(); }); }); }
  function scriviIn(nomeSotto, nome, dati, chiedi) {
    return cartellaPronta(chiedi).then(function (h) {
      if (!h) return null;
      return sotto(h, nomeSotto).then(function (d) { return d.getFileHandle(nome, { create: true }); }).then(function (fh) { return scriviFile(fh, dati); })
        .then(function () { return h.name + '/' + nomeSotto + '/' + nome; });
    });
  }
  function slug(t) { return String(t || 'ricetta').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'ricetta'; }
  function nomeBase(r) { return slug(r.t) + '-' + r.id.slice(-6); }
  function specchio(r) {
    return cartellaPronta().then(function (h) {
      if (!h) return;
      var nb = nomeBase(r), pulita = Object.assign({}, r);
      return sotto(h, 'ricette').then(function (d) {
        // se il titolo è cambiato, togli i file col nome vecchio
        var vecchio = r._nomeFile && r._nomeFile !== nb ? Promise.all(['.json', '.md'].map(function (x) { return d.removeEntry(r._nomeFile + x).catch(function () { }); })) : Promise.resolve();
        return vecchio.then(function () {
          return d.getFileHandle(nb + '.json', { create: true }).then(function (fh) { return scriviFile(fh, JSON.stringify(pulita, null, 1)); });
        }).then(function () {
          return d.getFileHandle(nb + '.md', { create: true }).then(function (fh) { return scriviFile(fh, window.Formati ? window.Formati.inMarkdown(r) : ''); });
        });
      }).then(function () {
        if (!r.foto) return;
        return fileGet(r.foto).then(function (b) { if (b) return sotto(h, 'foto').then(function (d) { return d.getFileHandle(nb + '.jpg', { create: true }); }).then(function (fh) { return scriviFile(fh, b); }); });
      }).then(function () {
        if (!r.allegato) return;
        return fileGet(r.allegato.id).then(function (b) { if (b) return sotto(h, 'originali').then(function (d) { return d.getFileHandle(nb + '-' + slug(r.allegato.nome.replace(/\.[^.]+$/, '')) + (/\.[a-z0-9]+$/i.exec(r.allegato.nome) || [''])[0].toLowerCase(), { create: true }); }).then(function (fh) { return scriviFile(fh, b); }); });
      }).then(function () {
        if (r._nomeFile !== nb) {
          r._nomeFile = nb;
          // rilegge la versione attuale: non sovrascrive modifiche salvate nel frattempo
          return tx('ricette', 'readwrite', function (s) { var q = s.get(r.id); q.onsuccess = function () { var cur = q.result; if (cur) { cur._nomeFile = nb; s.put(cur); } }; });
        }
      });
    });
  }
  function rimuoviDaCartella(r) {
    return cartellaPronta().then(function (h) {
      if (!h) return;
      var nb = r._nomeFile || nomeBase(r);
      return sotto(h, 'ricette').then(function (d) { return Promise.all(['.json', '.md'].map(function (x) { return d.removeEntry(nb + x).catch(function () { }); })); })
        .then(function () { return sotto(h, 'foto'); }).then(function (d) { return d.removeEntry(nb + '.jpg').catch(function () { }); });
    });
  }
  function sincronizzaTutto() {
    return cartellaPronta(true).then(function (h) {
      if (!h) throw new Error('permesso');
      return tutte().then(function (l) { return l.reduce(function (p, r) { return p.then(function () { return specchio(r); }); }, Promise.resolve()).then(function () { return l.length; }); });
    });
  }
  function fileDaImportare() {
    return cartellaPronta(true).then(function (h) {
      if (!h) throw new Error('permesso');
      return sotto(h, 'da-importare').then(function (d) {
        return (async function () { var a = []; for await (var e of d.values()) { if (e.kind === 'file' && !/^\./.test(e.name)) a.push({ nome: e.name, file: await e.getFile(), handle: e, dir: d }); } return a; })();
      });
    });
  }
  function spostaImportato(x) { // dopo l'importazione il file passa in originali/
    return cartellaPronta().then(function (h) {
      if (!h) return;
      return sotto(h, 'originali').then(function (o) { return o.getFileHandle(x.nome, { create: true }); }).then(function (fh) { return scriviFile(fh, x.file); })
        .then(function () { return x.dir.removeEntry(x.nome); }).catch(function () { });
    });
  }

  /* ---------- backup ---------- */
  function blobInDataUrl(b) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { res(null); }; fr.readAsDataURL(b); }); }
  function dataUrlInBlob(u) { return fetch(u).then(function (r) { return r.blob(); }); }
  function creaBackup() {
    return Promise.all([tutte(), kvGet('impostazioni'), kvGet('preferite'), kvGet('categorie'), kvGet('spesa')]).then(function (x) {
      var ricette = x[0], file = {};
      var ids = []; ricette.forEach(function (r) { if (r.foto) ids.push(r.foto); if (r.allegato) ids.push(r.allegato.id); });
      return ids.reduce(function (p, id) { return p.then(function () { return fileGet(id).then(function (b) { if (b) return blobInDataUrl(b).then(function (u) { if (u) file[id] = u; }); }); }); }, Promise.resolve())
        .then(function () {
          return { app: 'Ricettario di casa', tipo: 'backup', versione: 1, data: new Date().toISOString(), autore: 'rupi7800-blip', ricette: ricette.map(function (r) { var c = Object.assign({}, r); delete c._nomeFile; return c; }), file: file, impostazioni: x[1] || {}, preferite: x[2] || [], categorie: x[3] || null, spesa: x[4] || {} };
        });
    });
  }
  function stampa() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); }
  function nomeBackup() { return 'ricettario-di-casa-backup-' + stampa() + '.json'; }
  function backupInCartella(testo, nome) {
    return cartellaPronta(true).then(function (h) {
      if (!h) return null;
      return sotto(h, 'backup').then(function (d) {
        return d.getFileHandle(nome, { create: true }).then(function (fh) { return scriviFile(fh, testo); }).then(function () {
          return (async function () { var a = []; for await (var e of d.values()) { if (e.kind === 'file' && /^(ricettario-di-casa|quaderno-di-cucina|ricettario)-backup-.*\.json$/.test(e.name)) a.push(e.name); } return a.sort().reverse(); })();
        }).then(function (l) { return Promise.all(l.slice(MAXBK).map(function (n) { return d.removeEntry(n).catch(function () { }); })); })
          .then(function () { return h.name + '/backup/' + nome; });
      });
    });
  }
  // ripristino: modo "unisci" (aggiunge e aggiorna) o "sostituisci" (cancella prima tutto)
  function arr(v) { return Array.isArray(v) ? v : (v ? [v] : []); }
  function pulisci(r) { // rende sicura una ricetta letta da un backup
    var o = Object.assign({}, r); delete o._nomeFile;
    o.t = String(o.t); o.ing = arr(o.ing).map(function (x) { return Array.isArray(x) ? [String(x[0] || ''), String(x[1] || '')] : [String(x), '']; });
    o.st = arr(o.st).map(String); o.tag = arr(o.tag).map(String);
    ['s', 'cat', 'porz', 'tempo', 'diff', 'note', 'fonte', 'e'].forEach(function (k) { if (o[k] != null) o[k] = String(o[k]); });
    return o;
  }
  // ripristino: modo "unisci" (aggiunge e aggiorna) o "sostituisci" (cancella prima tutto).
  // Prima si decodifica tutto il backup, poi cancellazione e scrittura avvengono in un'unica
  // transazione: se qualcosa va storto (per esempio memoria piena) non cambia nulla.
  function ripristina(b, modo) {
    if (!b || !Array.isArray(b.ricette)) return Promise.reject(new Error('Il file non è un backup del Ricettario di casa.'));
    var ricette = b.ricette.filter(function (r) { return r && r.id && r.t; }).map(pulisci), blob = {}, ids = Object.keys(b.file || {});
    return ids.reduce(function (p, id) { return p.then(function () { return dataUrlInBlob(b.file[id]).then(function (bl) { blob[id] = bl; }); }); }, Promise.resolve())
      .catch(function () { throw new Error('Il backup contiene file danneggiati: ripristino annullato, nessun dato modificato.'); })
      .then(function () { return db(); })
      .then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(['ricette', 'file'], 'readwrite'), sr = t.objectStore('ricette'), sf = t.objectStore('file');
          if (modo === 'sostituisci') { sr.clear(); sf.clear(); }
          Object.keys(blob).forEach(function (id) { sf.put(blob[id], id); });
          ricette.forEach(function (r) { sr.put(r); });
          t.oncomplete = function () { res(ricette.length); };
          t.onerror = function () { rej(new Error('Ripristino non riuscito (' + ((t.error && t.error.name) || 'errore') + '): nessun dato modificato.')); };
          t.onabort = function () { rej(new Error('Ripristino annullato (' + ((t.error && t.error.name) || 'memoria piena?') + '): nessun dato modificato.')); };
        });
      }).then(function (n) {
        var p = Promise.resolve();
        if (b.impostazioni && modo === 'sostituisci') p = kvSet('impostazioni', b.impostazioni);
        if (b.spesa && typeof b.spesa === 'object') p = p.then(function () { return kvGet('spesa'); }).then(function (v) {
          // liste della spesa: solo voci valide; in unione si aggiungono quelle delle ricette che qui non ne hanno
          var pul = {}; Object.keys(b.spesa).forEach(function (id) { var e = b.spesa[id]; if (e && Array.isArray(e.voci)) { pul[id] = { voci: e.voci.filter(function (o) { return o && typeof o.n === 'string'; }).map(function (o) { var v = { n: o.n, q: String(o.q || ''), p: o.p ? 1 : 0 }; if (typeof o.qb === 'string' && +o.pb > 0) { v.qb = o.qb; v.pb = +o.pb; } return v; }) }; if (+e.pers > 0) pul[id].pers = +e.pers; } });
          return kvSet('spesa', modo === 'sostituisci' || !v ? pul : Object.assign({}, pul, v));
        });
        if (b.categorie && Array.isArray(b.categorie.lista)) p = p.then(function () { return kvGet('categorie'); }).then(function (v) {
          // solo voci valide: nome testuale non vuoto, icona testuale; mappa solo testo → testo
          var lista = b.categorie.lista.filter(function (c) { return c && typeof c.n === 'string' && c.n.trim(); }).map(function (c) { return { n: c.n.trim(), e: typeof c.e === 'string' && c.e ? c.e : '📁' }; });
          var mappa = {}, bm = b.categorie.mappa && typeof b.categorie.mappa === 'object' ? b.categorie.mappa : {};
          Object.keys(bm).forEach(function (k) { if (typeof bm[k] === 'string' && bm[k].trim()) mappa[k] = bm[k].trim(); });
          if (modo === 'sostituisci' || !v || !Array.isArray(v.lista)) return kvSet('categorie', { lista: lista, mappa: mappa });
          // unione: aggiunge le categorie mancanti; per le ricette di base vale la scelta già fatta su questo dispositivo
          lista.forEach(function (c) { if (!v.lista.some(function (x) { return x && x.n === c.n; })) v.lista.push(c); });
          v.mappa = Object.assign({}, mappa, v.mappa || {});
          return kvSet('categorie', v);
        });
        if (Array.isArray(b.preferite)) p = p.then(function () { return kvGet('preferite'); }).then(function (v) { var s = new Set((modo === 'sostituisci' ? [] : v || []).concat(b.preferite)); return kvSet('preferite', Array.from(s)); });
        return p.then(function () { return n; });
      });
  }

  function persisti() { try { if (navigator.storage && navigator.storage.persist) return navigator.storage.persist(); } catch (e) { } return Promise.resolve(false); }
  function nuovoId(pref) { return (pref || 'r') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  window.Archivio = {
    tutte: tutte, prendi: prendi, salva: salva, salvaMolte: salvaMolte, elimina: elimina,
    filePut: filePut, fileGet: fileGet, fileDel: fileDel, kvGet: kvGet, kvSet: kvSet,
    cartellaSupportata: supportato, cartella: cartella, cartellaPronta: cartellaPronta, scegliCartella: scegliCartella,
    scollegaCartella: scollegaCartella, scriviIn: scriviIn, sincronizzaTutto: sincronizzaTutto,
    fileDaImportare: fileDaImportare, spostaImportato: spostaImportato, slug: slug,
    creaBackup: creaBackup, nomeBackup: nomeBackup, backupInCartella: backupInCartella, ripristina: ripristina,
    persisti: persisti, nuovoId: nuovoId, NOME_CARTELLA: CARTELLA
  };
})();
