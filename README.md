# Ricettario di casa

Prima «Ricettario» (e prima ancora «Rimedia»).

Web app (PWA statica, senza build) per scrivere, salvare e importare le ricette di casa: cucina, tisane, detersivi, unguenti e preparati con oli essenziali.
Autore: rupi7800-blip · solo uso privato (vedi `LICENSE`).

## Funzioni

- **Ricette**: elenco con ricerca, categorie personalizzabili (nome, icona, ordine), filtro per tag, preferite e ordinamento per data, lettera, tempo di preparazione o difficoltà; scheda con ingredienti in un riquadro bianco, caselle da spuntare per ingredienti e passaggi, porzioni ricalcolabili, «Copia testo» per incollare la ricetta in Note, spesa selezionabile (lista modificabile e riordinabile dei prodotti da comprare, che segue le persone della ricetta, da spuntare, copiabile come testo per Note, condivisibile e scaricabile in PDF o in un file di testo); editor con icona, foto, ingredienti, procedimento, note, tag e fonte.
- **Importa**: file PDF, Word (.docx), Excel (.xlsx, .xls, .ods, .csv), JSON, Markdown, testo, anche più file insieme o trascinati; testo incollato. Ogni ricetta letta si controlla prima di salvarla; il file originale resta collegato alla ricetta.
- **Cerca e chiedi all'IA**: ricerca nel ricettario e generatore di istruzioni da copiare in ChatGPT, Claude, Gemini, Copilot, Perplexity o Le Chat. Le istruzioni chiedono la risposta nel formato del Ricettario di casa, che si reimporta con un clic. Anche ogni ricetta ha le sue istruzioni (varianti, dosi, sostituzioni, esigenze alimentari). L'app non si collega a nessuna IA e non usa chiavi.
- **Cartella**: dove il browser lo permette (Chrome ed Edge da computer) l'app crea la cartella `Ricettario di casa` (una cartella `Ricettario` già collegata resta valida) con `ricette/` (.json e .md), `foto/`, `originali/`, `pdf/`, `esportazioni/`, `backup/` (ultimi 10) e `da-importare/`. Altrove le ricette restano nella memoria interna dell'app.
- **Backup**: tasto in alto; un file .json con ricette, foto, originali e preferite; ripristino con unione o sostituzione.
- **Excel**: esportazione delle mie ricette, delle preferite, di tutte o dell'elenco filtrato in un file .xlsx (fogli «Ricette» e «Ingredienti»), reimportabile.
- **PDF**: una ricetta, oppure il ricettario intero (copertina, indice, una ricetta per pagina).

## Struttura

| File | Contenuto |
|---|---|
| `index.html` | interfaccia e logica dell'app |
| `js/archivio.js` | memoria (IndexedDB), cartella sul dispositivo, backup |
| `js/formati.js` | lettura dei file importati, riconoscimento delle ricette, formato Markdown |
| `js/pdf-ricette.js` | creazione dei PDF |
| `js/ia.js` | istruzioni da copiare nelle IA |
| `contenuti/ricette-base.js` | 86 ricette di base (dal ricettario di Rimedia), in sola lettura |
| `vendor/` | librerie di terze parti caricate solo quando servono (licenze in `vendor/licenze/`) |
| `aggiornamenti.js`, `version.json` | avviso di nuova versione |

## Formato Markdown delle ricette

```
# Titolo
Descrizione

- Categoria: Dolci
- Porzioni: 4
- Tempo: 45 min
- Difficoltà: Facile
- Tag: natale, nonna
- Icona: 🍰

## Ingredienti
- farina | 200 g

## Procedimento
1. Primo passo

## Note
Consigli e varianti
```

Più ricette nello stesso testo si separano con una riga `---`.

## Dati

IndexedDB `ricettario` (ricette, foto, file originali, impostazioni). Al primo avvio le ricette scritte nella
vecchia Rimedia (`localStorage["rimedia"]`) vengono importate; i vecchi dati non vengono cancellati e si possono
scaricare da «Cartella, backup e PDF».
