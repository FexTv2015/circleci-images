# E494 · Gestione Connettori Elettroemulatore

Webapp ingegneristica per la **costruzione** e la **disposizione** dei connettori
dell'elettroemulatore per locomotiva **TRAXX E494**, con tracciamento dei collaudi di
**battitura isolamento** e **rigidità dielettrica**.

Pensata per l'operatore: capire *cosa* costruire, *dove* posizionarlo sul mezzo e *se*
ha superato i collaudi — in un'interfaccia minimal, tecnica e veloce.

## Come si usa

Nessuna installazione, nessun build. È una webapp statica.

```bash
# apri direttamente
open index.html            # macOS
xdg-open index.html        # Linux
# oppure servi la cartella (consigliato per import file)
python3 -m http.server 8080   # poi http://localhost:8080
```

> Funziona anche aprendo il file direttamente (`file://`): il dataset di esempio è
> incorporato. Per importare il tuo `Connectors.json`/`Loco.png` usa il menu **Dati**.

## Dati di ingresso

- **`Connectors.json`** — array di oggetti `{ "Location": ..., "Device-From": ... }`
  - `Location` = posizione del connettore sulla locomotiva
  - `Device-From` = sigla/nome del connettore
  - Importabile da **Dati ▸ Importa Connectors.json**. Un esempio è in `data/connectors.json`.
- **`Loco.png`** — vista dall'alto della locomotiva, usata come sfondo per la disposizione.
  - Caricabile da **Dati ▸ Carica Loco.png**. In assenza, viene usato uno schema SVG sostituibile.

## Le quattro viste

| Vista | A cosa serve |
|------|---------------|
| **Cruscotto** | KPI di avanzamento, progresso per zona, esiti collaudo (grafico) e coda "da fare adesso". |
| **Disposizione** | Trascini i connettori (pin) sulla vista dall'alto del mezzo per definire dove l'operatore li collega/ripone. Colorazione per stato / zona / collaudo, etichette, **auto-disposizione** per zona. |
| **Costruzione** | Board a colonne (Da costruire ▸ In costruzione ▸ Costruito ▸ Completato): trascini le schede per aggiornare lo stato. |
| **Collaudi** | Tabella con inserimento dei valori di isolamento (MΩ) e rigidità (kV), esito automatico su soglie configurabili, data ed export CSV. |

Click su qualsiasi connettore → **pannello di dettaglio** per stato, zona, valori di
collaudo, esito e note operative.

## Funzionalità chiave

- **Disposizione ergonomica**: pin trascinabili con posizioni normalizzate (si adattano a
  qualsiasi immagine), auto-disposizione per zona come punto di partenza.
- **Tracciamento costruzione** con board drag-and-drop.
- **Collaudi ISO + RIG** con soglie configurabili (default ≥ 100 MΩ, ≥ 2.5 kV) ed esito
  Superato / Non superato / Da collaudare calcolato in automatico, con data.
- **Cruscotto**: avanzamento costruito / posizionato / collaudato, progresso per zona,
  grafico a ciambella degli esiti.
- **Ricerca globale** per sigla, posizione o zona.
- **Tema chiaro/scuro**, persistenza locale (`localStorage`), nessun server richiesto.
- **Import/Export**: progetto completo (`.json`), lista connettori, immagine, e **CSV dei
  collaudi** per la reportistica.

## Struttura

```
locomotive-connector-app/
├─ index.html          # struttura UI
├─ css/styles.css      # tema minimal-ingegneristico (chiaro/scuro)
├─ js/app.js           # stato, render, drag, collaudi, import/export
├─ data/connectors.json# dataset di esempio (schema Location / Device-From)
└─ assets/loco-schematic.svg  # vista dall'alto sostituibile con Loco.png
```

## Note tecniche

Vanilla JS, zero dipendenze esterne (nessuna CDN), così resta affidabile anche offline e in
rete chiusa. I dati sono salvati nel browser; usa **Esporta progetto** per backup/condivisione.
