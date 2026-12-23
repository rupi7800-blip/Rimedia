// Ricettario di casa — test end-to-end (Playwright). Uso: node test/e2e.js [cartella-del-progetto] [cartella-output]
// Avvia un server statico, prova migrazione, editor, porzioni, PDF, importazione di tutti i formati,
// cartella (simulata con la memoria privata del browser), backup/ripristino, ricerca e istruzioni per l'IA.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const OUT = path.resolve(process.argv[3] || path.join(require('os').tmpdir(), 'ricettario-test'));
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, ko = 0; const check = (c, m) => { if (c) { ok++; console.log('  ✅ ' + m); } else { ko++; console.log('  ❌ ' + m); } };
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });

// --- file di prova ---
function crc32(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let crc = 0xFFFFFFFF; for (const b of buf) crc = t[(crc ^ b) & 0xFF] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0; }
function zip(files) { // zip "stored" minimale per creare un .docx
  const parts = [], cent = []; let off = 0;
  for (const [name, data] of Object.entries(files)) { const d = Buffer.from(data), n = Buffer.from(name), crc = crc32(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    parts.push(h, n, d); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42); cent.push(c, n); off += 30 + n.length + d.length; }
  const cd = Buffer.concat(cent), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
function docx(paragrafi) {
  const body = paragrafi.map(p => `<w:p><w:r><w:t xml:space="preserve">${p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</w:t></w:r></w:p>`).join('');
  return zip({ '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>` });
}
function png() { // immagine 40x30 rossa
  const w = 40, h = 30, raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w * 3 + 1) + 1 + x * 3] = 200;
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]);
}
const F = n => path.join(OUT, n);
fs.writeFileSync(F('foto.png'), png());
fs.writeFileSync(F('pesto.txt'), 'Pesto di rucola\nVeloce e senza cottura\n\nIngredienti:\n- rucola 100 g\n- 2 cucchiai di pinoli\n- olio extravergine q.b.\n\nProcedimento:\n1. Frulla tutto.\n2. Regola di sale.\n\nNote:\nSi conserva 3 giorni in frigo.');
fs.writeFileSync(F('due.md'), '# Crêpes salate\n- Categoria: Secondi\n- Porzioni: 4\n\n## Ingredienti\n- farina | 125 g\n- latte | 250 ml\n\n## Procedimento\n1. Mescola\n2. Cuoci\n\n---\n\n# Tè freddo alla pesca\n- Categoria: Bevande e tisane\n\n## Ingredienti\n- tè nero | 2 bustine\n\n## Procedimento\n1. Infondi e raffredda\n');
fs.writeFileSync(F('lista.json'), JSON.stringify([{ titolo: 'Polenta concia', categoria: 'Piatti unici', ingredienti: ['farina di mais | 300 g', 'formaggio | 200 g'], procedimento: ['Cuoci la polenta', 'Aggiungi il formaggio'] }]));
fs.writeFileSync(F('gnocchi.docx'), docx(['Gnocchi di patate', 'Ingredienti', '1 kg patate', '300 g farina', 'Procedimento', 'Lessa le patate.', 'Impasta con la farina e forma i gnocchi.']));
fs.writeFileSync(F('foglio.csv'), 'Titolo;Categoria;Porzioni;Ingredienti;Procedimento\nRisotto allo zafferano;Primi;4;"riso | 320 g\nzafferano | 1 bustina";"Tosta il riso.\nAggiungi il brodo."\n');
global.window = {}; global.self = global; // SheetJS in Node per creare un vero .xlsx
const XLSX = require(path.join(ROOT, 'vendor/xlsx.full.min.js'));
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Titolo', 'Categoria', 'Porzioni', 'Ingredienti', 'Procedimento', 'Tag'], ['Frittata di zucchine', 'Secondi', '2', 'uova | 4\nzucchine | 2', 'Sbatti le uova.\nCuoci in padella.', 'veloce, estate'], ['Insalata di farro', 'Contorni e insalate', '4', 'farro | 300 g', 'Cuoci il farro.', '']]), 'Ricette');
fs.writeFileSync(F('ricette.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/index.html';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const errs = []; const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  await p.route(/version\.json/, r => r.fulfill({ body: '{"version":"3.0.0"}', contentType: 'application/json' }));
  await ctx.route(/chatgpt\.com|claude\.ai|perplexity|gemini|copilot|mistral/, r => r.fulfill({ body: 'ok', contentType: 'text/plain' }));
  // cartella simulata con la memoria privata del browser (stessa interfaccia della cartella vera)
  await p.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti', { create: true }); });
  // dati della vecchia Rimedia da migrare
  await p.addInitScript(() => { if (!sessionStorage.fatto) { sessionStorage.fatto = 1; localStorage.setItem('rimedia', JSON.stringify({ pantry: ['uova'], favs: [{ kind: 'ricetta', it: { id: 'r1', t: 'Panzanella' } }], mine: [{ mk: 'ricetta', id: 'u-1', t: 'Torta della nonna', e: '🍰', tag: ['dolce'], ing: [['farina', '200 g']], st: ['Impasta', 'Inforna'], note: 'buonissima' }, { mk: 'tisana', id: 'u-2', t: 'Tisana mia', ing: [['menta', '1 cucchiaio']], st: ['Infondi'] }, { mk: 'nota', id: 'u-3', t: 'Appunto', body: 'x' }] })); } });
  const vai = async h => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(250); };
  const scaricaDa = async (fn) => { const [d] = await Promise.all([p.waitForEvent('download'), fn()]); const f = F(d.suggestedFilename()); await d.saveAs(f); return f; };
  const testoPdf = async f => p.evaluate(async b64 => { if (!window.pdfjsLib) await Formati.carica('pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = Formati.BASE + 'vendor/pdf.worker.min.js'; const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const doc = await pdfjsLib.getDocument({ data: bin }).promise; let t = ''; for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); t += tc.items.map(x => x.str).join(' ') + '\n'; } return { pagine: doc.numPages, t }; }, fs.readFileSync(f).toString('base64'));

  console.log('1. Avvio e migrazione da Rimedia');
  await p.goto(URL0); await p.waitForSelector('#lista'); await p.waitForTimeout(500);
  const st = await p.evaluate(() => ({ mie: MIE.length, titoli: MIE.map(r => r.t), base: BASE.length, pref: [...PREF] }));
  check(st.base === 86, 'ricette di base: ' + st.base);
  check(st.mie === 2 && st.titoli.includes('Torta della nonna') && st.titoli.includes('Tisana mia'), 'ricette di Rimedia importate (nota esclusa): ' + st.titoli.join(', '));
  check(st.pref.includes('b-r1'), 'preferita di Rimedia mantenuta (Panzanella)');
  check(await p.evaluate(() => !!localStorage.getItem('rimedia')), 'vecchi dati di Rimedia non cancellati');
  check(await p.title() === 'Ricettario di casa', 'titolo pagina: ' + await p.title());
  check(!(await p.content()).match(/bricolage|Rimedia AI|Impostazioni AI/i), 'niente bricolage né sezione IA nella pagina');
  await p.screenshot({ path: F('01-home.png') });

  console.log('2. Nuova ricetta, icona, foto, porzioni');
  await vai('nuova'); await p.fill('#e-t', 'Lasagne della domenica'); await p.click('summary:has-text("icona")'); await p.click('[data-a="e-icona"][data-v="🍝"]');
  await p.selectOption('#e-cat', 'Primi'); await p.fill('#e-porz', '4'); await p.fill('#e-tempo', '1 h 30 min'); await p.selectOption('#e-diff', 'Media');
  await p.fill('#e-ing', 'sfoglia | 500 g\nragù | 600 g\nbesciamella | ½ l\nparmigiano | 80 g');
  await p.fill('#e-st', 'Alterna gli strati.\nInforna a 180 °C per 40 minuti.'); await p.fill('#e-note', 'Si congela bene. Allergeni: glutine, latte, uova.'); await p.fill('#e-tag', 'domenica, forno');
  await p.setInputFiles('#eFoto', F('foto.png')); await p.waitForTimeout(400);
  await p.click('[data-a="e-salva"]'); await p.waitForTimeout(500);
  check((await p.evaluate(() => location.hash)).startsWith('#r/'), 'dopo il salvataggio si apre la ricetta');
  const lid = await p.evaluate(() => decodeURIComponent(location.hash.slice(3)));
  check(await p.evaluate(id => !!MIE.find(r => r.id === id && r.foto && r.e === '🍝' && r.ing.length === 4 && r.tag.includes('forno')), lid), 'ricetta salvata con foto, icona, ingredienti e tag');
  await p.waitForSelector('#dFoto[src^="blob:"]', { timeout: 3000 }).then(() => check(true, 'foto visibile nella scheda')).catch(() => check(false, 'foto visibile nella scheda'));
  await p.click('[data-a="porz"][data-v="1"]'); await p.click('[data-a="porz"][data-v="1"]');
  const q6 = await p.$$eval('.ing li .q', x => x.map(e => e.textContent));
  check(q6[0] === '750 g' && q6[2] === '0,8 l', 'porzioni 4→6: ' + q6.join(', '));
  const box = await p.$eval('.ingbox', e => ({ bg: getComputedStyle(e).backgroundColor, ing: e.querySelectorAll('.ing li').length, passiDentro: e.querySelectorAll('.passo').length }));
  check(box.bg === 'rgb(255, 255, 255)' && box.ing === 4 && box.passiDentro === 0, 'ingredienti in un riquadro bianco, separato dal procedimento');
  await p.click('[data-a="spunta"][data-k="i1"]'); await p.click('[data-a="spunta"][data-k="p0"]'); await p.waitForTimeout(150);
  check(await p.evaluate(() => document.querySelector('[data-k="i1"]').closest('li').classList.contains('fatto') && document.querySelector('[data-k="p0"]').closest('li').classList.contains('fatto') && getComputedStyle(document.querySelector('.fatto .nome')).textDecorationLine === 'line-through'), 'caselle da spuntare per ingredienti e passaggi (testo barrato)');
  await p.click('.ingbox .spunta:has([data-k="i2"]) .nome'); await p.waitForTimeout(150);
  check(await p.$eval('[data-k="i2"]', e => e.checked), 'si spunta anche toccando il nome dell\'ingrediente');
  await p.click('[data-a="porz"][data-v="-1"]'); await p.waitForTimeout(150); await p.reload(); await p.waitForSelector('.ingbox');
  check(await p.evaluate(() => ['i1', 'i2', 'p0'].every(k => document.querySelector(`[data-k="${k}"]`).checked) && !document.querySelector('[data-k="i0"]').checked), 'le spunte restano cambiando porzioni e ricaricando la pagina');
  await p.click('[data-a="spunte-azzera"]'); await p.waitForTimeout(150);
  check(await p.evaluate(() => !document.querySelector('.ingbox input:checked') && !document.querySelector('.passo input:checked')), '«Togli tutte le spunte» azzera le caselle');
  await p.click('[data-a="porz"][data-v="1"]'); await p.waitForTimeout(150);
  await p.screenshot({ path: F('02-ricetta.png'), fullPage: true });
  console.log('2b. Spesa della ricetta (lista modificabile)');
  check(await p.$('#spesa') === null, 'sezione spesa chiusa finché non la selezioni');
  await p.click('[data-a="spesa"]'); await p.waitForSelector('#spesa');
  const sp0 = await p.evaluate(() => [...document.querySelectorAll('#spesa li')].map(li => li.querySelector('.nome').value + '|' + li.querySelector('.q').value));
  check(sp0.length === 4 && sp0[0] === 'sfoglia|625 g' && await p.$eval('.scal b', e => e.textContent) === '5 pers.' && await p.$eval('[data-a="spesa"]', e => e.getAttribute('aria-pressed') === 'true'), 'selezionando «Spesa» si apre nella stessa pagina la lista con gli ingredienti (porzioni scelte, 5 persone): ' + sp0.join(', '));
  await p.click('#spesa [data-a="spesa-flag"][data-i="1"]'); await p.waitForTimeout(200);
  check(await p.evaluate(() => document.querySelector('#spesa [data-i="1"]').closest('li').classList.contains('fatto') && document.querySelector('#spesaConta').textContent === '1 di 4 presi'), 'prodotto flaggato come preso (barrato e conteggio)');
  await p.fill('#spesa [data-spesa-q="0"]', '1 kg'); await p.press('#spesa [data-spesa-q="0"]', 'Tab'); await p.fill('#spesa [data-spesa-n="3"]', 'parmigiano reggiano'); await p.press('#spesa [data-spesa-n="3"]', 'Tab'); await p.waitForTimeout(200);
  await p.click('#spesa [data-a="spesa-togli"][data-i="2"]'); await p.waitForTimeout(200);
  await p.fill('#spNome', 'vino rosso'); await p.fill('#spQta', '1 bottiglia'); await p.press('#spQta', 'Enter'); await p.waitForTimeout(200);
  await p.fill('#spNome', 'basilico'); await p.press('#spNome', 'Enter'); await p.waitForTimeout(200);
  await p.reload(); await p.waitForSelector('#spesa');
  const sp1 = await p.evaluate(() => [...document.querySelectorAll('#spesa li')].map(li => li.querySelector('.nome').value + '|' + li.querySelector('.q').value + (li.classList.contains('fatto') ? '|preso' : '')));
  check(sp1.join(',') === 'sfoglia|1 kg,ragù|750 g|preso,parmigiano reggiano|100 g,vino rosso|1 bottiglia,basilico|', 'lista modificata (quantità, nome, prodotto tolto, due aggiunti) e salvata dopo il ricaricamento: ' + sp1.join(', '));
  const ordineSpesa = () => p.evaluate(() => [...document.querySelectorAll('#spesa li')].map(li => li.querySelector('.nome').value));
  check(await p.$eval('#spesa [data-a="spesa-sposta"][data-i="0"][data-v="-1"]', e => e.disabled) && await p.$eval('#spesa [data-a="spesa-sposta"][data-i="4"][data-v="1"]', e => e.disabled), 'frecce: ▲ disattivata sul primo, ▼ sull\'ultimo');
  await p.click('#spesa [data-a="spesa-sposta"][data-i="0"][data-v="1"]'); await p.waitForTimeout(200);
  await p.click('#spesa [data-a="spesa-sposta"][data-i="4"][data-v="-1"]'); await p.waitForTimeout(200);
  const o1 = await ordineSpesa(); check(o1.join() === 'ragù,sfoglia,parmigiano reggiano,basilico,vino rosso', 'spostamento con le frecce ▲ ▼: ' + o1.join(', '));
  check(await p.evaluate(() => document.querySelector('#spesa li').classList.contains('fatto')), 'il prodotto spostato mantiene il flag «preso»');
  const ultimo = await p.$('#spesa li[data-riga="4"]'), bb = await ultimo.boundingBox();
  await p.dragAndDrop('#spesa li[data-riga="0"] .maniglia', '#spesa li[data-riga="4"]', { targetPosition: { x: 20, y: bb.height - 3 } }); await p.waitForTimeout(300);
  const o2 = await ordineSpesa(); check(o2.join() === 'sfoglia,parmigiano reggiano,basilico,vino rosso,ragù', 'trascinamento con la maniglia (in fondo alla lista): ' + o2.join(', '));
  await p.reload(); await p.waitForSelector('#spesa');
  check((await ordineSpesa()).join() === o2.join(), 'il nuovo ordine resta dopo il ricaricamento');
  const listaQ = () => p.evaluate(() => [...document.querySelectorAll('#spesa li')].map(li => li.querySelector('.nome').value + '|' + li.querySelector('.q').value).join(','));
  check(await p.$eval('.scal b', e => e.textContent) === '5 pers.' && /per 5 persone/.test(await p.$eval('#spesa h4', e => e.textContent)), 'dopo il ricaricamento la ricetta riprende le persone della lista (5)');
  await p.click('.ingbox [data-a="porz"][data-v="1"]'); await p.waitForTimeout(300);
  const q6s = await listaQ();
  check(q6s === 'sfoglia|1,2 kg,parmigiano reggiano|120 g,basilico|,vino rosso|1 bottiglia,ragù|900 g' && /per 6 persone/.test(await p.$eval('#spesa h4', e => e.textContent)), 'persone 5→6: la lista si aggiorna da sola (quantità corretta a mano ricalcolata, prodotti aggiunti a mano invariati): ' + q6s);
  await p.reload(); await p.waitForSelector('#spesa');
  check(await p.$eval('.scal b', e => e.textContent) === '6 pers.' && await listaQ() === q6s, 'persone e quantità aggiornate restano dopo il ricaricamento');
  await p.click('.ingbox [data-a="porz"][data-v="-1"]'); await p.waitForTimeout(300);
  check(await listaQ() === 'sfoglia|1 kg,parmigiano reggiano|100 g,basilico|,vino rosso|1 bottiglia,ragù|750 g', 'tornando a 5 persone le quantità tornano esatte (nessun arrotondamento accumulato)');
  await p.click('[data-a="spesa-copia"]'); await p.waitForTimeout(200); const cl = await p.evaluate(() => navigator.clipboard.readText());
  check(/vino rosso — 1 bottiglia/.test(cl) && /sfoglia — 1 kg/.test(cl) && !/ragù/.test(cl) && /\(5 persone\)/.test(cl), 'copia della lista: solo i prodotti ancora da prendere');
  const fsp = await scaricaDa(() => p.click('[data-a="spesa-pdf"]')); const tsp = await testoPdf(fsp);
  check(/^spesa-lasagne-della-domenica\.pdf$/.test(path.basename(fsp)) && /Lista della spesa/.test(tsp.t) && /Lasagne della domenica/.test(tsp.t) && /vino rosso/.test(tsp.t) && /1 bottiglia/.test(tsp.t) && /parmigiano reggiano/.test(tsp.t) && /ragù/.test(tsp.t) && /1 già presi/.test(tsp.t) && /5 persone/.test(tsp.t), 'PDF della lista della spesa scaricato (prodotti, quantità, già presi): ' + path.basename(fsp));
  await p.click('[data-a="spesa-copia-testo"]'); await p.waitForTimeout(200); const ct = await p.evaluate(() => navigator.clipboard.readText());
  check(/^LISTA DELLA SPESA\nPer: Lasagne della domenica \(5 persone\)/.test(ct) && /☐ sfoglia — 1 kg\n/.test(ct) && /☑ ragù — 750 g/.test(ct) && !/\r/.test(ct), 'copia testo della lista (tutta, ☐/☑, pronta per Note)');
  await p.click('[data-a="copia-testo"]'); await p.waitForTimeout(200); const cr = await p.evaluate(() => navigator.clipboard.readText());
  check(/^Lasagne della domenica\n/.test(cr) && /INGREDIENTI \(per 5 persone\)\n• sfoglia — 625 g/.test(cr) && /PROCEDIMENTO\n1\. /.test(cr) && !/^#|\*\*|\| /m.test(cr), 'copia testo della ricetta (testo semplice per Note, quantità per 5 persone)');
  const ftx = await scaricaDa(() => p.click('[data-a="spesa-txt"]')); const ttx = fs.readFileSync(ftx, 'utf8');
  check(path.basename(ftx) === 'spesa-lasagne-della-domenica.txt' && ttx.charCodeAt(0) === 0xFEFF && /LISTA DELLA SPESA/.test(ttx) && /Per: Lasagne della domenica \(5 persone\)/.test(ttx) && /☐ sfoglia — 1 kg/.test(ttx) && /☑ ragù — 750 g/.test(ttx) && /☐ vino rosso — 1 bottiglia/.test(ttx) && /☐ basilico\r\n/.test(ttx), 'file di testo della lista scaricato (☐ da prendere, ☑ già presi, persone): ' + path.basename(ftx));
  await vai('ricette'); check(await p.$$eval('#lista .rc', x => x.some(a => /Lasagne della domenica/.test(a.textContent) && /🛒 spesa/.test(a.textContent))), 'nell\'elenco la ricetta mostra «🛒 spesa»');
  await vai('r/' + encodeURIComponent(lid)); await p.click('[data-a="spesa-ricrea"]'); await p.waitForTimeout(300);
  check(await p.$$eval('#spesa li', x => x.length) === 4, '«Ricrea dagli ingredienti» riporta la lista agli ingredienti');
  await p.click('#spesa [data-a="spesa"]'); await p.waitForTimeout(300);
  check(await p.$('#spesa') === null && await p.evaluate(() => !inSpesa(decodeURIComponent(location.hash.slice(3)))), '«Chiudi la spesa» la toglie');

  console.log('3. PDF della ricetta');
  const fpdf = await scaricaDa(() => p.click('[data-a="pdf"]'));
  const tp = await testoPdf(fpdf);
  check(/Lasagne della domenica/.test(tp.t) && /INGREDIENTI/.test(tp.t) && /PROCEDIMENTO/.test(tp.t) && /Difficolt/.test(tp.t) && /180 °C/.test(tp.t), 'PDF con titolo, sezioni e caratteri accentati (' + tp.pagine + ' pag.)');

  console.log('4. Cartella sul dispositivo (simulata)');
  await vai('cartella'); await p.click('[data-a="cart-scegli"]'); await p.waitForTimeout(1500);
  const lista = await p.evaluate(async () => { const r = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti')).getDirectoryHandle('Ricettario di casa'); const out = {}; for await (const [n, h] of r.entries()) { if (h.kind === 'directory') { out[n] = []; for await (const [m] of h.entries()) out[n].push(m); } else out[n] = 'file'; } return out; });
  check(['ricette', 'foto', 'originali', 'pdf', 'backup', 'da-importare'].every(k => Array.isArray(lista[k])) && lista['LEGGIMI.txt'] === 'file', 'cartella «Ricettario di casa» creata con le sottocartelle');
  check(lista.ricette.filter(n => n.endsWith('.json')).length === 3 && lista.ricette.some(n => /^lasagne-della-domenica-.*\.md$/.test(n)) && lista.foto.length === 1, 'ricette (.json e .md) e foto scritte: ' + lista.ricette.length + ' file');
  check(await p.$eval('#app', a => /Le ricette vengono salvate anche nella cartella/.test(a.textContent)), 'stato cartella mostrato');

  console.log('5. Importazione di tutti i formati');
  await vai('importa');
  await p.setInputFiles('#impFile', ['pesto.txt', 'due.md', 'lista.json', 'gnocchi.docx', 'ricette.xlsx', 'foglio.csv'].map(F).concat([fpdf]));
  await p.waitForSelector('#impStato .note', { timeout: 20000 });
  const pend = await p.evaluate(() => PEND.map(x => ({ t: x.r.t, ing: x.r.ing.length, st: x.r.st.length, all: !!x.allegato, src: x.src })));
  console.log('     ' + pend.map(x => `${x.t} [${x.ing} ing, ${x.st} passi${x.all ? ', originale' : ''}] da ${x.src}`).join('\n     '));
  const tr = t => pend.find(x => x.t === t);
  check(tr('Pesto di rucola') && tr('Pesto di rucola').ing === 3 && tr('Pesto di rucola').st === 2, 'TXT: Pesto di rucola');
  check(tr('Crêpes salate') && tr('Tè freddo alla pesca'), 'MD con due ricette separate');
  check(tr('Polenta concia') && tr('Polenta concia').ing === 2, 'JSON');
  check(tr('Gnocchi di patate') && tr('Gnocchi di patate').ing === 2 && tr('Gnocchi di patate').st === 2 && tr('Gnocchi di patate').all, 'Word .docx (con file originale)');
  check(tr('Frittata di zucchine') && tr('Frittata di zucchine').ing === 2 && tr('Insalata di farro'), 'Excel .xlsx (una ricetta per riga)');
  check(tr('Risotto allo zafferano') && tr('Risotto allo zafferano').ing === 2, 'CSV');
  check(tr('Lasagne della domenica') && tr('Lasagne della domenica').ing >= 4 && tr('Lasagne della domenica').all, 'PDF (testo ricostruito, con file originale)');
  await p.screenshot({ path: F('03-importa.png'), fullPage: true });
  // togli il duplicato PDF, controlla e correggi una ricetta prima di salvarla
  const iPdf = pend.findIndex(x => x.src.endsWith('.pdf')); await p.click(`[data-a="imp-sel"][data-i="${iPdf}"]`);
  const iG = pend.findIndex(x => x.t === 'Gnocchi di patate'); await p.click(`[data-a="imp-controlla"][data-i="${iG}"]`); await p.waitForSelector('#e-t');
  await p.selectOption('#e-cat', 'Primi'); await p.click('[data-a="e-salva"]'); await p.waitForTimeout(500);
  check(await p.evaluate(() => location.hash === '#importa'), 'dopo il controllo si torna alla lista da importare');
  await p.click('[data-a="imp-salva"]'); await p.waitForTimeout(1200);
  const dopo = await p.evaluate(() => ({ n: MIE.length, g: MIE.find(r => r.t === 'Gnocchi di patate') }));
  check(dopo.n === 3 + 8, 'ricette salvate: ' + dopo.n + ' (attese 11: 3 + 8 importate, il PDF duplicato scartato)');
  check(await p.evaluate(() => PEND.length === 0 && location.hash === '#ricette'), 'lista da importare svuotata, si torna alle ricette');
  check(dopo.g && dopo.g.cat === 'Primi' && dopo.g.allegato && /gnocchi\.docx/.test(dopo.g.allegato.nome), 'Gnocchi salvati con correzione e file originale collegato');
  // importa dalla cartella da-importare
  await p.evaluate(async () => { const d = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti')).getDirectoryHandle('Ricettario di casa')).getDirectoryHandle('da-importare'); const w = await (await d.getFileHandle('cartella.txt', { create: true })).createWritable(); await w.write('Biscotti al burro\nIngredienti\n- burro 100 g\nProcedimento\n1. Impasta e inforna'); await w.close(); });
  await vai('importa'); await p.click('[data-a="imp-cartella"]'); await p.waitForSelector('#impStato .note'); await p.click('[data-a="imp-salva"]'); await p.waitForTimeout(800);
  const cart2 = await p.evaluate(async () => { const r = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti')).getDirectoryHandle('Ricettario di casa'); const n = async d => { const a = []; for await (const [m] of (await r.getDirectoryHandle(d)).entries()) a.push(m); return a; }; return { da: await n('da-importare'), orig: await n('originali') }; });
  check(await p.evaluate(() => MIE.some(r => r.t === 'Biscotti al burro')) && !cart2.da.length && cart2.orig.includes('cartella.txt'), 'importazione dalla cartella: file spostato in originali/');

  console.log('6. Ricerca e istruzioni per l\'IA');
  await vai('cerca'); await p.fill('#cIn', 'zucchine'); await p.press('#cIn', 'Enter'); await p.waitForTimeout(300);
  check((await p.$$eval('#app .rc h3', x => x.map(e => e.textContent))).includes('Frittata di zucchine'), 'ricerca locale trova le ricette importate');
  await p.fill('#i-ing', 'zucchine, uova'); await p.fill('#i-pers', '3'); await p.click('[data-a="i-esig"][data-v="vegetariana"]'); await p.selectOption('#i-quante', '2');
  const prompt = await p.$eval('#i-testo', e => e.value);
  check(/zucchine/.test(prompt) && /Persone: 3/.test(prompt) && /vegetariana/.test(prompt) && /2 ricette/.test(prompt) && /## Ingredienti/.test(prompt) && /---/.test(prompt), 'istruzioni generate con i dati e il formato di risposta');
  await p.click('[data-a="i-copia"]'); await p.waitForTimeout(200);
  check((await p.evaluate(() => navigator.clipboard.readText())) === prompt, 'istruzioni copiate negli appunti');
  const [pop] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-a="i-apri"][data-v="ChatGPT"]')]);
  await pop.waitForLoadState().catch(() => {}); check(/^https:\/\/chatgpt\.com\/\?q=/.test(pop.url()), 'apre ChatGPT con le istruzioni: ' + pop.url().slice(0, 40) + '…'); await pop.close();
  await p.fill('#iRisposta', '# Zucchine ripiene\nDescrizione\n\n- Categoria: Secondi\n- Porzioni: 3\n- Icona: 🥒\n\n## Ingredienti\n- zucchine | 3\n- uova | 2\n\n## Procedimento\n1. Svuota\n2. Riempi e inforna\n\n## Note\nAllergeni: uova\n\n---\n\n# Frittelle di zucchine\n## Ingredienti\n- zucchine | 2\n## Procedimento\n1. Grattugia\n2. Friggi');
  await p.click('[data-a="i-importa"]'); await p.waitForTimeout(400);
  const pi = await p.evaluate(() => PEND.map(x => x.r.t + '|' + x.r.e + '|' + x.r.cat + '|' + x.r.ing.length));
  check(pi.length === 2 && pi[0] === 'Zucchine ripiene|🥒|Secondi|2', 'risposta dell\'IA importata: ' + pi.join(' ; '));
  await p.click('[data-a="imp-svuota"]');
  await vai('ia/' + encodeURIComponent(lid)); await p.click('[data-a="ia-az"][data-v="dosi"]'); await p.fill('#iaV', '8'); await p.press('#iaV', 'Tab'); await p.waitForTimeout(300);
  const pr = await p.$eval('#ia-testo', e => e.value);
  check(/Lasagne della domenica/.test(pr) && /per 8 persone/.test(pr) && /sfoglia \| 500 g/.test(pr), 'istruzioni sulla ricetta (dosi per 8)');

  console.log('7. Backup e ripristino');
  await vai('cartella'); const fbk = await scaricaDa(() => p.click('[data-a="bk-scarica"]'));
  const bk = JSON.parse(fs.readFileSync(fbk, 'utf8'));
  check(bk.app === 'Ricettario di casa' && bk.categorie && Array.isArray(bk.categorie.lista) && bk.ricette.length === 12 && Object.keys(bk.file).length >= 3, 'backup: ' + bk.ricette.length + ' ricette, ' + Object.keys(bk.file).length + ' file (foto e originali)');
  await p.click('[data-a="bk-cartella"]'); await p.waitForTimeout(800);
  const nb = await p.evaluate(async () => { const a = []; for await (const [m] of (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti')).getDirectoryHandle('Ricettario di casa')).getDirectoryHandle('backup')).entries()) a.push(m); return a; });
  check(nb.length === 1 && /^ricettario-di-casa-backup-/.test(nb[0]), 'backup salvato nella cartella: ' + nb[0]);
  await p.evaluate(() => Promise.all(MIE.map(r => Archivio.elimina(r.id)))); await p.goto(URL0 + '#ricette'); await p.reload(); await p.waitForSelector('#lista');
  check(await p.evaluate(() => MIE.length) === 0, 'ricette cancellate per provare il ripristino');
  await vai('cartella'); await p.setInputFiles('#bkFile', fbk); await p.waitForTimeout(1500);
  const rip = await p.evaluate(async () => { const l = MIE.find(r => r.t === 'Lasagne della domenica'); return { n: MIE.length, foto: !!(l && await Archivio.fileGet(l.foto)) }; });
  check(rip.n === 12 && rip.foto, 'ripristino completo con foto: ' + rip.n + ' ricette');
  const nErr = errs.length;
  const atom = await p.evaluate(async () => { const prima = (await Archivio.tutte()).length; let err = ''; try { await Archivio.ripristina({ ricette: [{ id: 'x', t: 'x' }], file: { rotto: 'data:non-valido' } }, 'sostituisci'); } catch (e) { err = e.message; } return { prima, dopo: (await Archivio.tutte()).length, err }; });
  await p.waitForTimeout(200); for (let i = errs.length - 1; i >= nErr; i--) if (/ERR_INVALID_URL/.test(errs[i])) errs.splice(i, 1); // errore atteso: il backup di prova è volutamente danneggiato
  check(atom.err && atom.dopo === atom.prima, 'backup danneggiato: ripristino annullato senza perdere nulla (' + atom.dopo + ' ricette)');
  const conc = await p.evaluate(async () => { const r = await Archivio.salva({ id: 'r-conc', t: 'Titolo uno', ing: [], st: [], tag: [] }); await Archivio.salva(Object.assign({}, r, { t: 'Titolo due', note: 'nuova' })); await new Promise(x => setTimeout(x, 1500)); const v = await Archivio.prendi('r-conc'); await Archivio.elimina('r-conc'); return v; });
  check(conc && conc.t === 'Titolo due' && conc.note === 'nuova', 'la scrittura nella cartella non sovrascrive una modifica appena salvata');

  console.log('8. PDF del ricettario e ricette di base');
  const fall = await scaricaDa(() => p.click('[data-a="pdf-tutto"][data-v="mie"]'));
  const ta = await testoPdf(fall);
  check(/Indice/.test(ta.t) && /Gnocchi di patate/.test(ta.t) && ta.pagine === 2 + 12, 'PDF del ricettario (copertina + indice + 12 ricette): ' + ta.pagine + ' pagine, con indice');
  await vai('r/b-r1'); check(await p.$('[data-a="copia-mod"]') !== null && await p.$('[data-a="elimina"]') === null, 'ricetta di base: copia e modifica, non eliminabile');
  await p.click('[data-a="copia-mod"]'); await p.waitForSelector('#e-t'); check(await p.$eval('#e-t', e => e.value) === 'Panzanella', 'copia della ricetta di base nell\'editor');
  await vai('ricette'); await p.fill('#lq', 'pinoli'); await p.waitForTimeout(200);
  check((await p.$$eval('#lista .rc h3', x => x.map(e => e.textContent))).includes('Pesto di rucola'), 'ricerca nell\'elenco per ingrediente');
  await p.click('[data-a="lq-azzera"]'); await p.waitForTimeout(200);
  const ordine = async v => { await p.selectOption('#ordina', v); await p.waitForTimeout(250); return p.evaluate(() => [...document.querySelectorAll('#lista .rc')].map(a => { const id = decodeURIComponent(a.getAttribute('href').slice(3)); const r = trova(id); return { t: r.t, m: minuti(r.tempo), d: livello(r.diff), data: r.mod || r.creata || 0 }; })); };
  let o = await ordine('az'); check(o.length > 90 && o.every((x, i) => !i || o[i - 1].t.localeCompare(x.t, 'it', { sensitivity: 'base' }) <= 0), 'ordine A → Z (' + o[0].t + ', ' + o[1].t + '…)');
  o = await ordine('za'); check(o.every((x, i) => !i || o[i - 1].t.localeCompare(x.t, 'it', { sensitivity: 'base' }) >= 0), 'ordine Z → A');
  o = await ordine('veloci'); const conT = o.filter(x => isFinite(x.m)); check(conT.length > 50 && conT.every((x, i) => !i || conT[i - 1].m <= x.m) && o.slice(conT.length).every(x => !isFinite(x.m)), 'ordine per tempo: prima ' + o[0].t + ' (' + o[0].m + ' min), senza tempo in fondo');
  o = await ordine('lunghe'); check(o[0].m >= o[1].m && o[0].m > 10000, 'ordine per tempo più lungo: ' + o[0].t);
  o = await ordine('facili'); const conD = o.filter(x => x.d); check(conD.every((x, i) => !i || conD[i - 1].d <= x.d) && o.slice(conD.length).every(x => !x.d), 'ordine per difficoltà (dalla più facile)');
  o = await ordine('difficili'); const conD2 = o.filter(x => x.d); check(conD2.every((x, i) => !i || conD2[i - 1].d >= x.d) && o[0].d === Math.max(...o.map(x => x.d)), 'ordine per difficoltà (dalla più impegnativa): ' + o[0].t);
  o = await ordine('recenti'); const mie = o.filter(x => x.data); check(mie.length >= 12 && mie.every((x, i) => !i || mie[i - 1].data >= x.data) && o.indexOf(mie[mie.length - 1]) < o.findIndex(x => !x.data), 'ordine per data: le mie ricette più recenti in cima');
  await ordine('az'); await p.reload(); await p.waitForSelector('#lista'); await p.waitForTimeout(300);
  check(await p.$eval('#ordina', e => e.value) === 'az', 'la scelta dell\'ordine viene ricordata');
  check(await p.evaluate(() => [minuti('1h30'), minuti('1 h 30'), minuti('10 min + 1h30'), minuti('1 h 15 min'), minuti('6–8 h'), minuti('1 h 20–30 min')].join()) === '90,90,100,75,360,80', 'tempi scritti come 1h30 letti correttamente');

  console.log('8b. Categorie personalizzabili e tag');
  await vai('categorie');
  check(await p.$$eval('[data-cat-nome]', x => x.length) >= 18 && await p.$('[data-cat-nome][value="Detersivi e pulizia"]') !== null, 'pagina categorie con le predefinite (anche detersivi, cosmetici, oli essenziali)');
  const iDolci = await p.$eval('[data-cat-nome][value="Dolci"]', e => +e.dataset.catNome);
  await p.fill(`[data-cat-nome="${iDolci}"]`, 'Dessert'); await p.press(`[data-cat-nome="${iDolci}"]`, 'Tab'); await p.waitForTimeout(600);
  const ren = await p.evaluate(() => ({ base: BASE.filter(r => catDi(r) === 'Dessert').length, vecchie: [...MIE, ...BASE].filter(r => catDi(r) === 'Dolci').length }));
  check(ren.base >= 10 && ren.vecchie === 0, 'rinomina «Dolci» → «Dessert»: anche le ricette di base seguono (' + ren.base + ')');
  await p.click(`[data-a="cat-icona"][data-i="${iDolci}"]`); await p.click('[data-a="cat-scegli-icona"][data-v="🎂"]'); await p.waitForTimeout(300);
  check(await p.evaluate(() => iconaCat('Dessert')) === '🎂', 'icona della categoria cambiata');
  // ricreo «Dolci» dopo averla rinominata: le mie ricette ci restano, quelle di base restano in «Dessert»
  await p.fill('#catNuova', 'Dolci'); await p.click('[data-a="cat-aggiungi"]'); await p.waitForTimeout(300);
  const ric = await p.evaluate(async () => { const r = MIE.find(x => x.t === 'Pesto di rucola'); r.cat = 'Dolci'; await Archivio.salva(r); await carica(); return { mia: catDi(MIE.find(x => x.t === 'Pesto di rucola')), base: BASE.filter(x => catDi(x) === 'Dessert').length, baseDolci: BASE.filter(x => catDi(x) === 'Dolci').length }; });
  check(ric.mia === 'Dolci' && ric.base >= 10 && ric.baseDolci === 0, '«Dolci» ricreata: la mia ricetta resta in «Dolci», le ricette di base restano in «Dessert»');
  await vai('categorie'); const iD2 = await p.evaluate(() => CAT.lista.findIndex(c => c.n === 'Dolci')); await p.click(`[data-a="cat-elimina"][data-i="${iD2}"]`); await p.waitForTimeout(600);
  const ric2 = await p.evaluate(() => ({ mia: catDi(MIE.find(x => x.t === 'Pesto di rucola')), base: BASE.filter(x => catDi(x) === 'Dessert').length }));
  check(ric2.mia === 'Altro' && ric2.base >= 10, 'eliminata la nuova «Dolci»: la mia ricetta va in «Altro», le ricette di base restano in «Dessert»');
  await p.fill('#catNuova', 'tutte'); await p.click('[data-a="cat-aggiungi"]'); await p.waitForTimeout(200);
  check(await p.evaluate(() => !CAT.lista.some(c => c.n.toLowerCase() === 'tutte')), 'nome riservato «tutte» rifiutato');
  await p.click('[data-a="cat-icona"][data-i="nuova"]'); await p.click('[data-a="cat-scegli-icona"][data-v="🧼"]'); await p.fill('#catNuova', 'Saponi'); await p.click('[data-a="cat-aggiungi"]'); await p.waitForTimeout(300);
  check(await p.evaluate(() => CAT.lista.some(c => c.n === 'Saponi' && c.e === '🧼')), 'nuova categoria «Saponi» con icona');
  const iSap = await p.evaluate(() => CAT.lista.findIndex(c => c.n === 'Saponi')); await p.click(`[data-a="cat-su"][data-i="${iSap}"]`); await p.waitForTimeout(300);
  check(await p.evaluate(i => CAT.lista[i - 1].n === 'Saponi', iSap), 'categoria spostata in su');
  await vai('r/' + encodeURIComponent(lid)); await p.click('a[href^="#modifica/"]'); await p.waitForSelector('#e-cat');
  check(await p.$$eval('#e-cat option', o => o.some(x => x.value === 'Saponi') && o.some(x => x.value === 'Dessert') && o.some(x => x.value === '__nuova')), 'editor: categorie personalizzate nel menu');
  await p.selectOption('#e-cat', 'Saponi'); await p.click('[data-a="e-tag"]'); await p.click('[data-a="e-salva"]'); await p.waitForTimeout(500);
  check(await p.evaluate(id => MIE.find(r => r.id === id).cat === 'Saponi' && MIE.find(r => r.id === id).tag.length === 3, lid), 'ricetta spostata in «Saponi» e tag aggiunto dai suggerimenti');
  await vai('categorie'); const iS2 = await p.evaluate(() => CAT.lista.findIndex(c => c.n === 'Saponi'));
  await p.click(`[data-a="cat-elimina"][data-i="${iS2}"]`); await p.waitForTimeout(600);
  check(await p.evaluate(id => !CAT.lista.some(c => c.n === 'Saponi') && catDi(MIE.find(r => r.id === id)) === 'Altro', lid), 'categoria eliminata: la ricetta passa in «Altro»');
  await vai('ricette'); await p.selectOption('#ordina', 'auto');
  check(await p.$('[data-a="fcat"][data-v="Dessert"]') !== null && (await p.$eval('[data-a="fcat"][data-v="Dessert"]', e => e.textContent)).includes('🎂'), 'filtro categoria con nuovo nome e icona');
  const tagChips = await p.$$eval('[data-a="ftag"]', x => x.map(e => e.dataset.v)); check(tagChips.length >= 5, 'filtro per tag: ' + tagChips.length + ' tag mostrati');
  await p.click('[data-a="ftag"][data-v="forno"]'); await p.waitForTimeout(200);
  const conForno = await p.evaluate(() => [...document.querySelectorAll('#lista .rc')].map(a => trova(decodeURIComponent(a.getAttribute('href').slice(3)))));
  check(conForno.length >= 1 && conForno.every(r => r.tag.includes('forno')), 'filtro tag «forno»: ' + conForno.length + ' ricette, tutte con il tag');
  await p.click('[data-a="ftag-azzera"]'); await vai('r/' + encodeURIComponent(lid)); await p.click('[data-a="vai-tag"][data-v="domenica"]'); await p.waitForTimeout(300);
  check(await p.evaluate(() => location.hash === '#ricette' && filt.tags.join() === 'domenica'), 'tag cliccabile nella ricetta apre l\'elenco filtrato');
  await p.reload(); await p.waitForSelector('#lista');
  check(await p.evaluate(() => iconaCat('Dessert') === '🎂' && !CAT.lista.some(c => c.n === 'Dolci')), 'categorie personalizzate ricordate dopo il ricaricamento');
  await p.screenshot({ path: F('07-elenco-tag.png') }); await vai('categorie'); await p.screenshot({ path: F('08-categorie.png'), fullPage: true });

  console.log('8c. Esportazione in Excel');
  await vai('cartella'); const fx = await scaricaDa(() => p.click('[data-a="xls"][data-v="mie"]'));
  const wbx = XLSX.read(fs.readFileSync(fx)); const rx = XLSX.utils.sheet_to_json(wbx.Sheets.Ricette, { header: 1, defval: '' }); const ix = XLSX.utils.sheet_to_json(wbx.Sheets.Ingredienti, { header: 1, defval: '' });
  const nMie = await p.evaluate(() => MIE.length);
  check(/\.xlsx$/.test(fx) && wbx.SheetNames.join() === 'Ricette,Ingredienti' && rx.length === nMie + 1 && rx[0].slice(0, 7).join('|') === 'Titolo|Categoria|Porzioni|Tempo|Difficoltà|Ingredienti|Procedimento', 'file Excel con fogli Ricette e Ingredienti: ' + (rx.length - 1) + ' ricette');
  const las = rx.find(r => r[0] === 'Lasagne della domenica');
  check(las && /sfoglia \| 500 g/.test(las[5]) && /Inforna a 180 °C/.test(las[6]) && /forno/.test(las[8]), 'ricetta completa nel foglio (ingredienti, procedimento, tag)');
  check(ix.length > nMie && ix.some(r => r[0] === 'Lasagne della domenica' && r[1] === 'ragù' && r[2] === '600 g'), 'foglio Ingredienti: un ingrediente per riga (' + (ix.length - 1) + ')');
  const espo = await p.evaluate(async () => { const a = []; for await (const [m] of (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Documenti')).getDirectoryHandle('Ricettario di casa')).getDirectoryHandle('esportazioni')).entries()) a.push(m); return a; });
  check(espo.some(n => /\.xlsx$/.test(n)), 'copia del file Excel salvata in esportazioni/');
  await vai('importa'); await p.setInputFiles('#impFile', fx); await p.waitForSelector('#impStato .note', { timeout: 20000 });
  const rimp = await p.evaluate(() => ({ n: PEND.length, l: PEND.find(x => x.r.t === 'Lasagne della domenica') }));
  check(rimp.n === nMie && rimp.l && rimp.l.r.ing.length === 4 && rimp.l.r.st.length === 2, 'il file esportato si reimporta: ' + rimp.n + ' ricette (il foglio Ingredienti non crea doppioni)');
  await p.click('[data-a="imp-svuota"]');
  // un file dell'utente con una tabella di ricette e un foglio di testo libero: si leggono entrambi
  const wbm = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbm, XLSX.utils.aoa_to_sheet([['Titolo', 'Ingredienti'], ['Sugo semplice', 'pomodori | 500 g']]), 'Tabella'); XLSX.utils.book_append_sheet(wbm, XLSX.utils.aoa_to_sheet([['Sapone alla lavanda'], ['Ingredienti'], ['- sapone grattugiato 200 g'], ['Procedimento'], ['1. Sciogli e versa nello stampo']]), 'Appunti');
  fs.writeFileSync(F('misto.xlsx'), XLSX.write(wbm, { type: 'buffer', bookType: 'xlsx' }));
  await p.setInputFiles('#impFile', F('misto.xlsx')); await p.waitForSelector('#impStato .note', { timeout: 20000 });
  check(await p.evaluate(() => PEND.length === 2 && PEND.some(x => x.r.t === 'Sugo semplice') && PEND.some(x => x.r.t === 'Sapone alla lavanda' && x.r.ing.length === 1)), 'file misto (tabella + foglio libero): importati entrambi');
  await p.click('[data-a="imp-svuota"]');
  await vai('ricette'); await p.click('[data-a="fcat"][data-v="Primi"]'); await p.waitForTimeout(200);
  const nPrimi = await p.$$eval('#lista .rc', x => x.length); const fx2 = await scaricaDa(() => p.click('[data-a="xls-elenco"]'));
  const rx2 = XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(fx2)).Sheets.Ricette, { header: 1, defval: '' });
  check(nPrimi > 0 && rx2.length === nPrimi + 1 && rx2.slice(1).every(r => r[1] === 'Primi'), 'esportazione dell\'elenco filtrato («Primi»): ' + nPrimi + ' ricette');
  await p.click('[data-a="fcat"][data-v="tutte"]');

  console.log('9. Smartphone e computer');
  for (const v of ['ricette', 'nuova', 'importa', 'cerca', 'cartella', 'categorie', 'r/' + encodeURIComponent(lid), 'ia/' + encodeURIComponent(lid)]) { await vai(v); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 0) check(false, 'scorrimento orizzontale in ' + v + ': ' + ov + 'px'); }
  check(true, 'controllo scorrimento orizzontale completato');
  await vai('cerca'); await p.screenshot({ path: F('04-cerca.png'), fullPage: true }); await vai('cartella'); await p.screenshot({ path: F('05-cartella.png'), fullPage: true });
  const d = await ctx.newPage(); await d.setViewportSize({ width: 1280, height: 860 }); await d.goto(URL0); await d.waitForSelector('#lista'); await d.screenshot({ path: F('06-desktop.png') }); await d.close();

  check(errs.length === 0, 'nessun errore JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\nRISULTATO: ${ok} superati, ${ko} falliti. Screenshot e file in ${OUT}`);
  await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
