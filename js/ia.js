/* =========================================================
   Ricettario di casa — istruzioni da copiare in un'intelligenza artificiale esterna
   L'app non si collega a nessuna IA: prepara il testo delle istruzioni, l'utente lo copia
   in ChatGPT, Claude, Gemini, Copilot, Perplexity o Le Chat e incolla qui la risposta.
   Le istruzioni chiedono la risposta nel formato del Ricettario di casa, così si importa da sola.
   ========================================================= */
(function () {
  'use strict';
  var SITI = [
    { n: 'ChatGPT', u: 'https://chatgpt.com/', q: 'https://chatgpt.com/?q=' },
    { n: 'Claude', u: 'https://claude.ai/new', q: 'https://claude.ai/new?q=' },
    { n: 'Gemini', u: 'https://gemini.google.com/app' },
    { n: 'Copilot', u: 'https://copilot.microsoft.com/' },
    { n: 'Perplexity', u: 'https://www.perplexity.ai/', q: 'https://www.perplexity.ai/search?q=' },
    { n: 'Le Chat (Mistral)', u: 'https://chat.mistral.ai/chat' }
  ];
  function formato(categorie, una) {
    return 'Rispondi SOLO nel formato seguente' + (una ? '' : ', ripetuto per ogni ricetta e con una riga contenente solo --- tra una ricetta e l\'altra') + ', senza testo prima o dopo, così posso importarlo nella mia app Ricettario di casa:\n\n' +
      '# Titolo della ricetta\nUna frase di descrizione.\n\n' +
      '- Categoria: una tra ' + categorie.join(', ') + '\n- Porzioni: numero di persone\n- Tempo: tempo totale (es. 45 min)\n- Difficoltà: Facile, Media o Impegnativa\n- Tag: due o tre parole chiave separate da virgola\n- Icona: una emoji adatta\n\n' +
      '## Ingredienti\n- nome dell\'ingrediente | quantità\n\n## Procedimento\n1. primo passo\n2. secondo passo\n\n## Note\nConsigli, varianti, conservazione, allergeni principali ed eventuali avvertenze di sicurezza alimentare.';
  }
  // o = { cosa, ingredienti, persone, tempo, esigenze[], difficolta, quante, solo, extra }
  function ricerca(o, categorie) {
    var r = [];
    r.push('Sei un esperto di ricette di casa: cucina, conserve, tisane, detersivi, cosmetici semplici, unguenti e preparati con oli essenziali. Fai attenzione agli sprechi e alla sicurezza (alimentare e d\'uso dei prodotti: niente miscele pericolose, dosi sicure degli oli essenziali, avvertenze su allergie e conservazione).');
    r.push('Cerco ' + (o.quante > 1 ? o.quante + ' ricette diverse tra loro' : 'una ricetta') + (o.cosa ? ' per: ' + o.cosa.trim() : '') + '.');
    var req = [];
    if (o.ingredienti) req.push('Ingredienti che ho già: ' + o.ingredienti.trim() + (o.solo ? ' (usa solo questi, più sale, pepe, olio e acqua)' : ' (usane il più possibile; aggiungi solo pochi ingredienti comuni e segnalali nelle note)'));
    if (o.persone) req.push('Persone: ' + o.persone);
    if (o.tempo) req.push('Tempo massimo: ' + o.tempo);
    if (o.esigenze && o.esigenze.length) req.push('Esigenze: ' + o.esigenze.join(', '));
    if (o.difficolta) req.push('Difficoltà: ' + o.difficolta);
    if (o.extra) req.push('Altre indicazioni: ' + o.extra.trim());
    if (req.length) r.push('Requisiti:\n' + req.map(function (x) { return '- ' + x; }).join('\n'));
    r.push('Proponi ricette realistiche, con dosi precise e passaggi chiari. Non inventare ingredienti introvabili né tempi irrealistici. Per detersivi, unguenti e oli essenziali indica sempre le precauzioni d\'uso. Se un\'esigenza alimentare non può essere rispettata, dillo nelle note.');
    r.push(formato(categorie, !(o.quante > 1)));
    return r.join('\n\n');
  }
  var AZIONI = {
    varianti: { n: 'Proponi varianti', f: function () { return 'Proponi 3 varianti di questa ricetta (per esempio di stagione, più leggera, più economica), ognuna completa.'; }, molte: true },
    dosi: { n: 'Adatta le dosi', f: function (x) { return 'Ricalcola tutte le dosi di questa ricetta per ' + (x || 'un diverso numero di') + ' persone, adattando anche tempi e attrezzatura se serve.'; }, campo: 'Per quante persone?' },
    sostituisci: { n: 'Sostituisci un ingrediente', f: function (x) { return 'Non ho ' + (x || 'uno degli ingredienti') + ': riscrivi la ricetta con la sostituzione migliore e spiega nelle note come cambia il risultato.'; }, campo: 'Quale ingrediente ti manca?' },
    dieta: { n: 'Adatta a un\'esigenza', f: function (x) { return 'Riscrivi la ricetta in versione ' + (x || 'vegetariana') + ', mantenendo il più possibile il gusto originale.'; }, campo: 'Quale esigenza? (es. senza glutine, vegana, senza lattosio, leggera)' },
    spiega: { n: 'Spiegami i passaggi', f: function () { return 'Riscrivi il procedimento in modo più dettagliato per un principiante: tecniche, segnali per capire quando è pronto, errori da evitare.'; } },
    abbina: { n: 'Abbinamenti', f: function () { return 'Suggerisci contorni, vini o bevande analcoliche e un menu completo con questa ricetta. Rispondi in testo semplice, non serve il formato.'; }, libero: true },
    libera: { n: 'Domanda libera', f: function (x) { return x || 'Aiutami con questa ricetta.'; }, campo: 'Cosa vuoi chiedere?', libero: true }
  };
  function suRicetta(md, azione, valore, categorie) {
    var a = AZIONI[azione] || AZIONI.libera;
    var out = 'Sei un esperto di ricette di casa (cucina, tisane, detersivi, unguenti e preparati naturali), attento alla sicurezza. Ecco una ricetta del mio ricettario:\n\n"""\n' + md.trim() + '\n"""\n\n' + a.f(valore);
    if (!a.libero) out += '\n\n' + formato(categorie, !a.molte);
    return out;
  }
  function apri(sito, testo) {
    var s = SITI.find(function (x) { return x.n === sito; }) || SITI[0];
    var url = s.q && testo && encodeURIComponent(testo).length < 6000 ? s.q + encodeURIComponent(testo) : s.u;
    window.open(url, '_blank', 'noopener');
  }
  window.IstruzioniIA = { SITI: SITI, AZIONI: AZIONI, ricerca: ricerca, suRicetta: suRicetta, apri: apri };
})();
