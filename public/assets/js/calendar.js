// ==========================================
// VARIABILI GLOBALI E STATO DEL CALENDARIO
// ==========================================
const API_BASE_PATH = window.APP_BASE_PATH || '';

let dataRiferimento = new Date();
let haFattoAutoAvanzamento = false;

// Dati dinamici dal Cloud
let corsiDaNascondere = []; 
let eventiPersonaliCloud = []; 
let eventiSettimana = [];
let indiceEvidenza = 0;
let activeLoadToken = 0;
let activeAbortController = null;
let ultimoPayloadCalendario = null;
let ultimoLunediRender = null;
// Imposta di default il giorno corrente (da Lunedì=1 a Venerdì=5)
const oggiDay = new Date().getDay();
let giornoSelezionatoGruppo = (oggiDay >= 1 && oggiDay <= 5) ? oggiDay : 1;

// ==========================================
// ICONE SVG
// ==========================================
const icnOra = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
const icnAula = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
const icnProf = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
const icnData = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`;
const icnPartizione = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`;

const svgSync = `<svg class="icon-sync spinning" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2v6h-6"></path><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M3 22v-6h6"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path></svg>`;
const svgSuccess = `<svg class="icon-success" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
const svgOffline = `<svg class="icon-offline" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.61 10.61A6 6 0 0 0 4 15.5"></path><path d="M17.39 17.39A6 6 0 0 1 4 15.5"></path><line x1="1" y1="1" x2="23" y2="23"></line><path d="M16 16l-4-4"></path><path d="M12 12l-4 4"></path></svg>`;

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// Escape HTML: da usare su OGNI dato esterno/utente inserito in innerHTML
function esc(v) {
    return String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function csrfToken() {
    const m = document.querySelector('meta[name="csrf-token"]');
    return m ? m.getAttribute('content') : '';
}

function stessoGiornoLocale(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function estraiPartizione(evento) {
    let part = null;
    if (evento.evento && evento.evento.dettagliDidattici && evento.evento.dettagliDidattici.length > 0) {
        part = evento.evento.dettagliDidattici[0].partizione;
    }
    if (!part && evento.fattoreDiPartizione && evento.fattoreDiPartizione.length > 0) {
        if (evento.fattoreDiPartizione[0].partizioni && evento.fattoreDiPartizione[0].partizioni.length > 0) {
            part = evento.fattoreDiPartizione[0].partizioni[0];
        }
    }
    return part;
}

function getColoreHue(titolo) {
    let hash = 0;
    for (let i = 0; i < titolo.length; i++) hash = titolo.charCodeAt(i) + ((hash << 5) - hash);
    let hue = Math.abs(hash % 360);
    if (hue >= 140 && hue <= 200) hue = (hue + 100) % 360; 
    return hue; 
}

function formattaTitolo(titolo) {
    if (!titolo) return "Lezione";
    return titolo.toLowerCase().split(' ').map(word => {
        if (word.length < 3 && !['ii', 'iii', 'iv'].includes(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}

function ottieniLunedi(d) {
    const data = new Date(d);
    const giorno = data.getDay();
    const diff = data.getDate() - giorno + (giorno === 0 ? -6 : 1);
    return new Date(data.setDate(diff));
}

function isAulaValida(aula) {
    return aula && aula.descrizione ? true : false; 
}

function normalizzaNomeCorso(nome) {
    return String(nome ?? '').trim().toUpperCase();
}

function isCorsoNascosto(nomeCorso) {
    const norm = normalizzaNomeCorso(nomeCorso);
    if (!norm) return false;
    return corsiDaNascondere.some(c => normalizzaNomeCorso(c) === norm);
}

function formattaDataLocaleISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getWeekCacheKey(dataRif, groupId = window.ACTIVE_GROUP_ID) {
    const lunedi = ottieniLunedi(dataRif);
    lunedi.setHours(0, 0, 0, 0);
    return `campusly_week_${formattaDataLocaleISO(lunedi)}_g${groupId || 'me'}`;
}

function getPersonalEventsCacheKey(lunedi) {
    return `campusly_eventi_personali_${formattaDataLocaleISO(lunedi)}`;
}

function invalidaCacheSettimane(onlyGroupId = null) {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('campusly_week_')) continue;
            if (onlyGroupId !== null && !k.endsWith(`_g${onlyGroupId}`)) continue;
            localStorage.removeItem(k);
        }
    } catch (e) {}
}

function invalidaCacheEventiPersonali() {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k === 'campusly_eventi_personali' || k.startsWith('campusly_eventi_personali_'))) {
                localStorage.removeItem(k);
            }
        }
    } catch (e) {}
}

// ==========================================
// CORE DEL CALENDARIO: CARICAMENTO DATI
// ==========================================
function leggiCacheDatiUtente(lunedi) {
    try {
        const cacheCorsi = localStorage.getItem('campusly_corsi_nascosti');
        if (cacheCorsi) {
            const parsedCorsi = JSON.parse(cacheCorsi);
            corsiDaNascondere = Array.isArray(parsedCorsi) ? parsedCorsi : [];
        }
    } catch (e) {
        console.error("Cache corsi nascosti corrotta, pulizia.");
        corsiDaNascondere = [];
        localStorage.removeItem('campusly_corsi_nascosti');
    }

    try {
        const weekKey = getPersonalEventsCacheKey(lunedi);
        const cacheEventi = localStorage.getItem(weekKey) ?? localStorage.getItem('campusly_eventi_personali');
        if (cacheEventi) {
            const parsedEventi = JSON.parse(cacheEventi);
            eventiPersonaliCloud = Array.isArray(parsedEventi) ? parsedEventi : [];
        }
    } catch (e) {
        console.error("Cache eventi personali corrotta, pulizia.");
        eventiPersonaliCloud = [];
        invalidaCacheEventiPersonali();
    }
}

async function caricaDatiUtente(lunedi, domenica, loadToken) {
    const prevHiddenJson = JSON.stringify(corsiDaNascondere);
    const prevPersonalJson = JSON.stringify(eventiPersonaliCloud);

    const hiddenPromise = fetch(`${API_BASE_PATH}/api/corsi-nascosti`)
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null);

    const personalUrl = `${API_BASE_PATH}/api/eventi-personali?inizio=${encodeURIComponent(lunedi.toISOString())}&fine=${encodeURIComponent(domenica.toISOString())}`;
    const personalPromise = window.ACTIVE_GROUP_ID
        ? Promise.resolve(null)
        : fetch(personalUrl)
            .then(res => (res.ok ? res.json() : null))
            .catch(() => null);

    const [hiddenData, personalData] = await Promise.all([hiddenPromise, personalPromise]);

    if (loadToken !== activeLoadToken) {
        return { changed: false };
    }

    if (Array.isArray(hiddenData)) {
        corsiDaNascondere = hiddenData;
        try {
            localStorage.setItem('campusly_corsi_nascosti', JSON.stringify(hiddenData));
        } catch (e) {}
    }

    if (Array.isArray(personalData)) {
        eventiPersonaliCloud = personalData;
        try {
            localStorage.setItem(getPersonalEventsCacheKey(lunedi), JSON.stringify(personalData));
            localStorage.setItem('campusly_eventi_personali', JSON.stringify(personalData));
        } catch (e) {}
    }

    const changed =
        JSON.stringify(corsiDaNascondere) !== prevHiddenJson ||
        JSON.stringify(eventiPersonaliCloud) !== prevPersonalJson;

    if (
        changed &&
        !window.ACTIVE_GROUP_ID &&
        ultimoPayloadCalendario !== null &&
        ultimoLunediRender &&
        ultimoLunediRender.getTime() === lunedi.getTime()
    ) {
        renderizzaCalendario(ultimoPayloadCalendario, lunedi, false);
    }

    return { changed };
}

async function caricaSettimana(dataRif) {
    const labelSettimana = document.getElementById('label-settimana');
    const syncStatus = document.getElementById('sync-status');

    const loadToken = ++activeLoadToken;
    if (activeAbortController) {
        activeAbortController.abort();
    }

    const lunedi = ottieniLunedi(dataRif);
    lunedi.setHours(0, 0, 0, 0);
    const domenica = new Date(lunedi);
    domenica.setDate(lunedi.getDate() + 6);
    domenica.setHours(23, 59, 59, 999);

    const cacheKey = getWeekCacheKey(lunedi);
    ultimoPayloadCalendario = null;
    ultimoLunediRender = null;

    if (labelSettimana) {
        labelSettimana.textContent = `${lunedi.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} - ${domenica.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }

    if (syncStatus) {
        syncStatus.innerHTML = svgSync;
        syncStatus.title = "Aggiornamento in corso...";
    }

    leggiCacheDatiUtente(lunedi);

    let datiCacheText = localStorage.getItem(cacheKey);
    let cacheValida = false;

    // Lettura sicura dalla memoria locale (Crash proof)
    try {
        if (datiCacheText) {
            const payloadGrezzo = JSON.parse(datiCacheText);
            ultimoPayloadCalendario = payloadGrezzo;
            ultimoLunediRender = new Date(lunedi);
            if (window.ACTIVE_GROUP_ID) {
                renderizzaAgendaGruppo(payloadGrezzo, lunedi);
            } else {
                renderizzaCalendario(payloadGrezzo, lunedi, true);
            }
            cacheValida = true;
        }
    } catch (e) {
        console.warn("JSON in cache non valido. Pulizia forzata.");
        localStorage.removeItem(cacheKey);
        ultimoPayloadCalendario = null;
        ultimoLunediRender = null;
    }

    if (!cacheValida) mostraSkeleton();

    const userDataPromise = caricaDatiUtente(lunedi, domenica, loadToken);

    const endpoint = window.ACTIVE_GROUP_ID ? `/api/calendario/gruppo/${window.ACTIVE_GROUP_ID}` : `/api/calendario`;
    const urlProxy = `${API_BASE_PATH}${endpoint}?inizio=${encodeURIComponent(lunedi.toISOString())}&fine=${encodeURIComponent(domenica.toISOString())}`;

    const ctrl = new AbortController();
    activeAbortController = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
        const response = await fetch(urlProxy, { signal: ctrl.signal });
        if (!response.ok) throw new Error(`Errore HTTP: ${response.status}`);

        const datiReteText = await response.text();
        const payloadGrezzo = JSON.parse(datiReteText); // Se non è JSON, salta nel catch e non salva

        const userDataResult = await userDataPromise;
        if (loadToken !== activeLoadToken) return;

        const lunediCheck = ottieniLunedi(dataRiferimento);
        lunediCheck.setHours(0, 0, 0, 0);
        if (lunedi.getTime() !== lunediCheck.getTime()) return;

        try {
            localStorage.setItem(cacheKey, datiReteText);
        } catch (e) {}

        ultimoPayloadCalendario = payloadGrezzo;
        ultimoLunediRender = new Date(lunedi);

        if (!cacheValida || datiReteText !== datiCacheText || userDataResult.changed) {
            if (window.ACTIVE_GROUP_ID) {
                renderizzaAgendaGruppo(payloadGrezzo, lunedi);
            } else {
                renderizzaCalendario(payloadGrezzo, lunedi, !cacheValida);
            }
        }

        if (syncStatus) {
            syncStatus.innerHTML = svgSuccess;
            syncStatus.title = "Calendario aggiornato";
            setTimeout(() => { if (syncStatus.innerHTML === svgSuccess) syncStatus.innerHTML = ''; }, 3000);
        }
    } catch (error) {
        if (error && error.name === 'AbortError' && loadToken !== activeLoadToken) {
            return;
        }
        await userDataPromise;
        if (loadToken !== activeLoadToken) return;

        if (syncStatus) {
            syncStatus.innerHTML = svgOffline;
            syncStatus.title = "Modalità Offline";
        }
        if (!cacheValida) {
            const container = document.getElementById('calendario-container');
            if (container) container.innerHTML = `<div class="errore" style="color:red; padding:20px; text-align:center;">⚠️ Nessuna connessione e nessun dato in memoria.</div>`;
        }
    } finally {
        clearTimeout(timer);
        if (activeAbortController === ctrl) {
            activeAbortController = null;
        }
    }
}

// ==========================================
// RENDERING UI
// ==========================================
function mostraSkeleton() {
    const container = document.getElementById('calendario-container');
    if (!container) return;
    container.innerHTML = `
        <div class="skeleton-box skeleton" style="height: 150px; border-radius: var(--radius-lg); margin-bottom: 20px;"></div>
        <div class="calendario-main-container" style="opacity: 0.5;">
            <div class="angolo-vuoto"></div>
            ${'<div class="header-colonna skeleton" style="height:20px; margin:5px;"></div>'.repeat(5)}
            <div class="orari-colonna"></div>
            ${'<div class="giorno-colonna"><div class="skeleton-card skeleton" style="top:45px; height:90px;"></div></div>'.repeat(5)}
        </div>
    `;
}

function posizionaSuOggi() {
    const container = document.querySelector('.calendario-main-container');
    const colonnaOggi = document.getElementById('colonna-oggi');
    if (!container || !colonnaOggi) return; 
    const scrollX = colonnaOggi.offsetLeft - 55; 
    container.scrollTo({ left: scrollX, behavior: 'smooth' });
}

function gestisciSovrapposizioni(lezioni) {
    let clusters = [];
    let lastClusterEnd = null;

    lezioni.sort((a, b) => new Date(a.dataInizio) - new Date(b.dataInizio)).forEach(lezione => {
        let start = new Date(lezione.dataInizio).getTime();
        let end = new Date(lezione.dataFine).getTime();

        if (lastClusterEnd === null || start >= lastClusterEnd) {
            clusters.push([lezione]);
            lastClusterEnd = end;
        } else {
            clusters[clusters.length - 1].push(lezione);
            lastClusterEnd = Math.max(lastClusterEnd, end);
        }
    });

    clusters.forEach(cluster => {
        let colonne = [];
        cluster.forEach(lezione => {
            let posizionata = false;
            for (let c = 0; c < colonne.length; c++) {
                let ultima = colonne[c][colonne[c].length - 1];
                if (new Date(ultima.dataFine).getTime() <= new Date(lezione.dataInizio).getTime()) {
                    colonne[c].push(lezione);
                    lezione.colIndex = c;
                    posizionata = true;
                    break;
                }
            }
            if (!posizionata) {
                lezione.colIndex = colonne.length;
                colonne.push([lezione]);
            }
        });

        let numColonne = colonne.length;
        cluster.forEach(lezione => {
            if (numColonne <= 2) {
                lezione.widthCSS = `calc(${100 / numColonne}% - 4px)`;
                lezione.leftCSS = `calc(${lezione.colIndex * (100 / numColonne)}% + 2px)`;
                lezione.zIndex = 10;
            } else {
                let cardWidth = 65; 
                let offset = (100 - cardWidth) / (numColonne - 1); 
                lezione.widthCSS = `calc(${cardWidth}% - 4px)`;
                lezione.leftCSS = `calc(${lezione.colIndex * offset}% + 2px)`;
                lezione.zIndex = 10 + lezione.colIndex;
            }
        });
    });
}

function renderizzaCalendario(eventiGrezzi, lunedi, faiScroll = false) {
    const container = document.getElementById('calendario-container');
    if (!container) return;

    let eventi = [];
    if (eventiGrezzi && Array.isArray(eventiGrezzi)) {
        eventi = eventiGrezzi.filter(evento => {
            if (evento.stato === 'A') return false; 
            return !isCorsoNascosto(evento.nome);
        });
    }

    const domenica = new Date(lunedi);
    domenica.setDate(lunedi.getDate() + 6);
    domenica.setHours(23, 59, 59, 999);
    
    const personaliSettimana = eventiPersonaliCloud.filter(e => {
        const d = new Date(e.dataInizio);
        return d >= lunedi && d <= domenica;
    });
    
    eventi = eventi.concat(personaliSettimana);
    eventiSettimana = eventi.sort((a, b) => new Date(a.dataInizio) - new Date(b.dataInizio));
    
    const adesso = new Date();
    const lunediReale = ottieniLunedi(adesso);
    lunediReale.setHours(0, 0, 0, 0);
    const lunediRender = new Date(lunedi);
    lunediRender.setHours(0, 0, 0, 0);

    if (lunediRender.getTime() === lunediReale.getTime() && !haFattoAutoAvanzamento) {
        const ciSonoEventi = eventiSettimana.length > 0;
        const tuttiTerminati = ciSonoEventi && eventiSettimana.every(e => new Date(e.dataFine) < adesso);
        const weekendSenzaEventi = !ciSonoEventi && (adesso.getDay() === 0 || adesso.getDay() === 6);

        if (tuttiTerminati || weekendSenzaEventi) {
            haFattoAutoAvanzamento = true; 
            setTimeout(() => window.cambiaSettimana(7), 50); 
            return; 
        }
    }

    indiceEvidenza = eventiSettimana.findIndex(e => new Date(e.dataFine) > adesso);
    if (indiceEvidenza === -1) indiceEvidenza = 0;
    
    container.innerHTML = ''; 

    if (eventiSettimana.length > 0) {
        const boxEvidenza = document.createElement('div');
        boxEvidenza.id = 'box-evidenza-main';
        boxEvidenza.className = 'highlight-box';
        boxEvidenza.innerHTML = `<div id="highlight-content"></div>`;
        container.appendChild(boxEvidenza);
        aggiornaBoxEvidenza();
    } else {
        container.innerHTML = `<div style="padding: 3rem; text-align: center; color: var(--text-secondary); background: var(--surface); border-radius: var(--radius-lg); margin-top: 20px;">Nessuna lezione in programma per questa settimana 🎉</div>`;
        return;
    }

    let maxGiorni = 5;
    eventiSettimana.forEach(evento => {
        const dataInizio = new Date(evento.dataInizio);
        const giornoSettimana = dataInizio.getDay(); 
        if (giornoSettimana === 6) maxGiorni = Math.max(maxGiorni, 6); 
        if (giornoSettimana === 0) maxGiorni = 7; 
    });

    const giorniLavorativi = [];
    for (let i = 0; i < maxGiorni; i++) {
        const giorno = new Date(lunedi);
        giorno.setDate(lunedi.getDate() + i);
        giorniLavorativi.push({
            dataOggetto: giorno,
            dataTesto: giorno.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }),
            lezioni: []
        });
    }

    eventiSettimana.forEach(evento => {
        const dInizio = new Date(evento.dataInizio);
        const gTrovato = giorniLavorativi.find(g => stessoGiornoLocale(g.dataOggetto, dInizio));
        if (gTrovato) gTrovato.lezioni.push(evento);
    });

    const oraInizioCalendario = 8;
    const oraFineCalendario = 20; 
    const altezzaOra = 45; 
    const fattoreScala = altezzaOra / 60; 
    const altezzaTotale = (oraFineCalendario - oraInizioCalendario) * altezzaOra;

    const wrapper = document.createElement('div');
    wrapper.className = 'calendario-main-container';
    wrapper.innerHTML += `<div class="angolo-vuoto"></div>`;
    wrapper.style.setProperty('--num-giorni', maxGiorni);
    
    giorniLavorativi.forEach(giorno => {
        const isOggi = stessoGiornoLocale(giorno.dataOggetto, adesso);
        const classeOggi = isOggi ? 'header-oggi' : '';
        wrapper.innerHTML += `<div class="header-colonna ${classeOggi}">${giorno.dataTesto}</div>`;
    });

    const orariCol = document.createElement('div');
    orariCol.className = 'orari-colonna';
    orariCol.style.height = `${altezzaTotale}px`;
    for (let h = oraInizioCalendario; h <= oraFineCalendario; h++) {
        const topPx = (h - oraInizioCalendario) * altezzaOra;
        orariCol.innerHTML += `<div class="orario-label" style="top: ${topPx}px">${h}:00</div>`;
    }
    wrapper.appendChild(orariCol);

    giorniLavorativi.forEach(giorno => {
        const colonna = document.createElement('div');
        colonna.className = 'giorno-colonna';
        colonna.style.height = `${altezzaTotale}px`;

        const isOggi = stessoGiornoLocale(giorno.dataOggetto, adesso);
        
        if (isOggi) colonna.id = 'colonna-oggi';

        if (isOggi && adesso.getHours() >= oraInizioCalendario && adesso.getHours() < oraFineCalendario) {
            const topPx = (((adesso.getHours() - oraInizioCalendario) * 60) + adesso.getMinutes()) * fattoreScala;
            colonna.innerHTML += `<div class="time-indicator" style="top: ${topPx}px"></div>`;
        }

        gestisciSovrapposizioni(giorno.lezioni);

        giorno.lezioni.forEach(evento => {
            const dataInizio = new Date(evento.dataInizio);
            const dataFine = new Date(evento.dataFine);

            const topPx = (((dataInizio.getHours() - oraInizioCalendario) * 60) + dataInizio.getMinutes()) * fattoreScala;
            const altezzaPx = ((dataFine.getTime() - dataInizio.getTime()) / 60000) * fattoreScala;

            // --- NUOVO: Calcolo durata per applicare la classe corretta ---
            const durataMinuti = (dataFine.getTime() - dataInizio.getTime()) / 60000;
            const classeBreve = durataMinuti <= 90 ? ' lezione-breve' : '';

            const card = document.createElement('div');
            // Aggiungo la classe dinamicamente
            card.className = 'lezione-card' + classeBreve;
            card.style.top = `${topPx}px`;
            card.style.height = `${altezzaPx}px`;
            card.style.width = evento.widthCSS;
            card.style.left = evento.leftCSS;
            card.style.zIndex = evento.zIndex;
            card.style.cursor = 'pointer'; 
            
            card.addEventListener('click', () => window.apriModaleDettagli(evento));
            
            let titolo = esc(formattaTitolo(evento.nome));
            const partizione = estraiPartizione(evento);
            if (partizione && partizione.descrizione) {
                const descShort = partizione.descrizione.replace(/cognomi\s*/i, "").trim();
                titolo += ` <span style="font-size: 0.85em; opacity: 0.9;">(${esc(descShort)})</span>`;
            }

            const orario = `${dataInizio.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })} - ${dataFine.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })}`;
            
            let aule = [];
            if (evento.risorse) {
                evento.risorse.forEach(r => { 
                    if (r.aula && isAulaValida(r.aula)) aule.push(r.aula.descrizione);
                });
            }
            const auleTesto = aule.length > 0 ? aule.join(', ') : "?";

            const hueMateria = getColoreHue(evento.nome || "");
            card.style.setProperty('--card-hue', hueMateria);

            if(evento.isPersonale) {
                card.style.backgroundColor = 'var(--brand-fuchsia)';
                card.style.color = '#fff';
            }

            card.innerHTML = `
                <div class="lezione-titolo">${titolo}</div>
                <div class="lezione-orario">${icnOra} ${orario}</div>
                <div class="lezione-dettaglio">${icnAula} ${esc(evento.isPersonale ? (evento.luogo || (aule.length > 0 ? auleTesto : 'Personale')) : auleTesto)}</div>
            `;
            colonna.appendChild(card);
        });
        
        wrapper.appendChild(colonna);
    });

    container.appendChild(wrapper);

    if (faiScroll) {
        setTimeout(posizionaSuOggi, 100);
    }
}

function calcolaBuchiLiberiComuni(eventiGiorno, idsMembri, dataRifGiorno) {
    if (idsMembri.length === 0) return [];

    // Finestra di analisi: 08:30 -> 18:30 (in minuti dalla mezzanotte: 510 -> 1110)
    const inizioFinestra = 8 * 60 + 30;
    const fineFinestra = 18 * 60 + 30;
    const durataMinima = 45; // almeno 45 minuti di buco comune

    // Creiamo una mappa minuto per minuto (step di 15 min)
    const step = 15;
    let slotsLiberi = [];
    let currentStart = null;

    for (let t = inizioFinestra; t < fineFinestra; t += step) {
        const slotStart = new Date(dataRifGiorno);
        slotStart.setHours(Math.floor(t / 60), t % 60, 0, 0);

        const slotEnd = new Date(dataRifGiorno);
        slotEnd.setHours(Math.floor((t + step) / 60), (t + step) % 60, 0, 0);

        // Verifica se TUTTI i membri sono liberi in questo quarto d'ora
        const tuttiLiberi = idsMembri.every(idMem => {
            return !eventiGiorno.some(ev => {
                if (String(ev.member_id) !== String(idMem)) return false;
                const evStart = new Date(ev.dataInizio);
                const evEnd = new Date(ev.dataFine);
                return evStart < slotEnd && evEnd > slotStart;
            });
        });

        if (tuttiLiberi) {
            if (currentStart === null) currentStart = t;
        } else {
            if (currentStart !== null) {
                if (t - currentStart >= durataMinima) {
                    slotsLiberi.push({ startMin: currentStart, endMin: t });
                }
                currentStart = null;
            }
        }
    }

    if (currentStart !== null && (fineFinestra - currentStart) >= durataMinima) {
        slotsLiberi.push({ startMin: currentStart, endMin: fineFinestra });
    }

    return slotsLiberi.map(s => {
        const fmt = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        return {
            startMin: s.startMin,
            endMin: s.endMin,
            label: `${fmt(s.startMin)} - ${fmt(s.endMin)}`
        };
    });
}

function renderizzaAgendaGruppo(payload, lunedi) {
    const container = document.getElementById('calendario-container');
    if (!container) return;

    const membri = payload.members || {};
    const eventiTutti = payload.events || [];
    const currentUserId = payload.current_user_id ? String(payload.current_user_id) : null;

    const boxEvidenza = document.getElementById('box-evidenza-main');
    if (boxEvidenza) boxEvidenza.style.display = 'none';

    // Controlliamo se ci sono lezioni nel weekend per estendere i tab a Sabato/Domenica
    let maxGiorniGruppo = 5;
    eventiTutti.forEach(ev => {
        if (!ev.dataInizio) return;
        const g = new Date(ev.dataInizio).getDay();
        if (g === 6) maxGiorniGruppo = Math.max(maxGiorniGruppo, 6);
        if (g === 0) maxGiorniGruppo = 7;
    });
    if (giornoSelezionatoGruppo > maxGiorniGruppo) giornoSelezionatoGruppo = 1;

    const adesso = new Date();

    // Estraiamo gli eventi del giorno selezionato
    const dataRifGiorno = new Date(lunedi);
    dataRifGiorno.setDate(lunedi.getDate() + (giornoSelezionatoGruppo - 1));
    const eventiGiorno = eventiTutti.filter(ev => ev.dataInizio && stessoGiornoLocale(new Date(ev.dataInizio), dataRifGiorno));

    // Ordiniamo i Membri: "Tu" stai sempre nella prima colonna a sinistra
    let keysMembri = Object.keys(membri);
    let mioId = currentUserId;
    if (!mioId) {
        const evMio = eventiTutti.find(e => e.is_me);
        if (evMio) mioId = String(evMio.member_id);
    }
    if (mioId && keysMembri.includes(mioId)) {
        keysMembri = [mioId, ...keysMembri.filter(id => id !== mioId)];
    }

    // Calcolo finestre libere comuni (tra le 08:30 e le 18:30)
    const finestreComuni = calcolaBuchiLiberiComuni(eventiGiorno, keysMembri, dataRifGiorno);

    // 1. Tabs Giorni
    const giorniNomi = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
    let htmlTop = `<div class="group-day-tabs">`;
    for (let i = 0; i < maxGiorniGruppo; i++) {
        let d = new Date(lunedi);
        d.setDate(lunedi.getDate() + i);
        const isActive = (i + 1) === giornoSelezionatoGruppo ? 'active' : '';
        const isToday = stessoGiornoLocale(d, adesso) ? 'is-today' : '';
        htmlTop += `
            <div class="group-day-tab ${isActive} ${isToday}" onclick="cambiaGiornoGruppo(${i + 1})">
                <span>${giorniNomi[i]}</span>
                <span class="day-num">${d.getDate()}</span>
            </div>`;
    }
    htmlTop += `</div>`;

    // 2. Banner Finestre Libere Comuni
    const nomeGiornoEsteso = dataRifGiorno.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' });
    htmlTop += `<div class="free-slots-banner">
        <!-- <div class="free-slots-title">
            <span>✨ Finestre libere per tutti (${esc(nomeGiornoEsteso)} tra le 08:30 e le 18:30)</span>
        </div> -->
        <div class="free-slots-list">`;

    if (finestreComuni.length > 0) {
        finestreComuni.forEach(slot => {
            htmlTop += `<span class="free-slot-chip">🕒 ${esc(slot.label)}</span>`;
        });
    } else {
        htmlTop += `<span style="font-size: 0.85rem; color: var(--text-secondary);">Nessuna finestra di almeno 45 min in cui siete tutti contemporaneamente liberi.</span>`;
    }
    htmlTop += `</div></div>`;

    container.innerHTML = htmlTop;

    // 3. Configurazione Griglia identica al Calendario Personale (8:00 - 20:00, 45px/ora)
    const oraInizioCalendario = 8;
    const oraFineCalendario = 20;
    const altezzaOra = 45;
    const fattoreScala = altezzaOra / 60;
    const altezzaTotale = (oraFineCalendario - oraInizioCalendario) * altezzaOra;

    const wrapper = document.createElement('div');
    wrapper.className = 'calendario-main-container';
    wrapper.innerHTML += `<div class="angolo-vuoto"></div>`;
    wrapper.style.setProperty('--num-giorni', Math.max(1, keysMembri.length));

    // Intestazioni Colonne (Una per ogni membro, stile identico a .header-colonna)
    keysMembri.forEach(idMem => {
        const isMe = (idMem === mioId);
        const infoMembro = membri[idMem];
        const rawName = typeof infoMembro === 'object' ? (infoMembro.name || 'Studente') : String(infoMembro);
        const nomeDisplay = isMe ? "Tu" : rawName;
        const classeOggi = isMe ? 'header-oggi' : '';
        wrapper.innerHTML += `<div class="header-colonna ${classeOggi}">${esc(nomeDisplay)}</div>`;
    });

    // Colonna Orari a sinistra
    const orariCol = document.createElement('div');
    orariCol.className = 'orari-colonna';
    orariCol.style.height = `${altezzaTotale}px`;
    for (let h = oraInizioCalendario; h <= oraFineCalendario; h++) {
        const topPx = (h - oraInizioCalendario) * altezzaOra;
        orariCol.innerHTML += `<div class="orario-label" style="top: ${topPx}px">${h}:00</div>`;
    }
    wrapper.appendChild(orariCol);

    const isOggi = stessoGiornoLocale(dataRifGiorno, adesso);

    // 4. Colonne Membri (Usano .giorno-colonna e .lezione-card come nel calendario personale)
    keysMembri.forEach(idMem => {
        const colonna = document.createElement('div');
        colonna.className = 'giorno-colonna';
        colonna.style.height = `${altezzaTotale}px`;

        // Disegna le fasce verdi di disponibilità comune sullo sfondo della colonna
        finestreComuni.forEach(slot => {
            const topPx = (slot.startMin - oraInizioCalendario * 60) * fattoreScala;
            const heightPx = (slot.endMin - slot.startMin) * fattoreScala;
            colonna.innerHTML += `<div class="doodle-free-band" style="top:${topPx}px; height:${heightPx}px;"></div>`;
        });

        // Indicatore linea rossa dell'ora attuale
        if (isOggi && adesso.getHours() >= oraInizioCalendario && adesso.getHours() < oraFineCalendario) {
            const topPx = (((adesso.getHours() - oraInizioCalendario) * 60) + adesso.getMinutes()) * fattoreScala;
            colonna.innerHTML += `<div class="time-indicator" style="top: ${topPx}px"></div>`;
        }

        let eventiMembro = eventiGiorno.filter(e => String(e.member_id) === String(idMem));
        gestisciSovrapposizioni(eventiMembro);

        eventiMembro.forEach(evento => {
            const dataInizio = new Date(evento.dataInizio);
            const dataFine = new Date(evento.dataFine);

            const topPx = (((dataInizio.getHours() - oraInizioCalendario) * 60) + dataInizio.getMinutes()) * fattoreScala;
            const altezzaPx = ((dataFine.getTime() - dataInizio.getTime()) / 60000) * fattoreScala;

            const durataMinuti = (dataFine.getTime() - dataInizio.getTime()) / 60000;
            const classeBreve = durataMinuti <= 90 ? ' lezione-breve' : '';
            const isOccupatoGenerico = evento.nome && evento.nome.startsWith("Occupato");
            const classeOpaque = isOccupatoGenerico ? ' lezione-opaca' : '';

            const card = document.createElement('div');
            card.className = 'lezione-card' + classeBreve + classeOpaque;
            card.style.top = `${topPx}px`;
            card.style.height = `${altezzaPx}px`;
            card.style.width = evento.widthCSS;
            card.style.left = evento.leftCSS;
            card.style.zIndex = evento.zIndex;
            card.style.cursor = 'pointer';

            card.addEventListener('click', () => window.apriModaleDettagli(evento));

            // Rimuoviamo il suffisso "(Nome)" dal titolo perché il nome è già nell'intestazione della colonna
            let rawTitle = formattaTitolo(evento.nome || 'Lezione').replace(/\s*\([^)]+\)\s*$/, '');
            let titolo = esc(rawTitle);

            const partizione = estraiPartizione(evento);
            if (partizione && partizione.descrizione) {
                const descShort = partizione.descrizione.replace(/cognomi\s*/i, "").trim();
                titolo += ` <span style="font-size: 0.85em; opacity: 0.9;">(${esc(descShort)})</span>`;
            }

            const orario = `${dataInizio.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })} - ${dataFine.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })}`;

            let aule = [];
            if (evento.risorse) {
                evento.risorse.forEach(r => {
                    if (r.aula && isAulaValida(r.aula)) aule.push(r.aula.descrizione);
                });
            }
            const auleTesto = aule.length > 0 ? aule.join(', ') : (evento.luogo && evento.luogo !== 'Non condiviso' ? evento.luogo : "?");

            if (!isOccupatoGenerico) {
                const hueMateria = getColoreHue(rawTitle);
                card.style.setProperty('--card-hue', hueMateria);
                if (evento.isPersonale) {
                    card.style.backgroundColor = 'var(--brand-fuchsia)';
                    card.style.color = '#fff';
                }
            }

            card.innerHTML = `
                <div class="lezione-titolo">${titolo}</div>
                <div class="lezione-orario">${icnOra} ${orario}</div>
                ${!isOccupatoGenerico ? `<div class="lezione-dettaglio">${icnAula} ${esc(evento.isPersonale ? (evento.luogo || 'Personale') : auleTesto)}</div>` : ''}
            `;
            colonna.appendChild(card);
        });

        wrapper.appendChild(colonna);
    });

    container.appendChild(wrapper);
}

// ==========================================
// AZIONI RAPIDE GRUPPI DALLA DASHBOARD
// ==========================================
window.copiaCodiceInvito = function(codice, el) {
    navigator.clipboard.writeText(codice);
    const originalHtml = el.innerHTML;
    el.innerHTML = `✅ Codice <strong>${esc(codice)}</strong> copiato!`;
    setTimeout(() => { el.innerHTML = originalHtml; }, 2000);
};

window.cambiaPrivacyGruppo = async function(groupId, privacyLevel) {
    try {
        const res = await fetch(`${API_BASE_PATH}/api/gruppi/privacy`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
            body: JSON.stringify({ group_id: groupId, privacy_level: privacyLevel, csrf_token: csrfToken() })
        });
        if (res.ok) {
            invalidaCacheSettimane(groupId);
            caricaSettimana(dataRiferimento);
        }
    } catch (e) {
        alert("Impossibile aggiornare la privacy.");
    }
};

window.switchGroupModalTab = function(tab, btn) {
    document.querySelectorAll('.g-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('dash-form-join-group').style.display = tab === 'join' ? 'flex' : 'none';
    document.getElementById('dash-form-create-group').style.display = tab === 'create' ? 'flex' : 'none';
};

window.dashJoinGroup = async function(e) {
    e.preventDefault();
    const code = document.getElementById('dash-join-code').value.trim().toUpperCase();
    const priv = document.getElementById('dash-join-privacy').value;
    try {
        const res = await fetch(`${API_BASE_PATH}/api/gruppi/unisciti`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
            body: JSON.stringify({ invite_code: code, privacy_level: priv, csrf_token: csrfToken() })
        });
        const data = await res.json();
        if (data.status === 'success' && data.group_id) {
            window.location.href = `${API_BASE_PATH}/dashboard?group=${data.group_id}`;
        } else {
            alert(data.error || 'Codice invito non valido.');
        }
    } catch (err) {
        alert('Errore di connessione.');
    }
};

window.dashCreateGroup = async function(e) {
    e.preventDefault();
    const name = document.getElementById('dash-create-name').value.trim();
    const priv = document.getElementById('dash-create-privacy').value;
    try {
        const res = await fetch(`${API_BASE_PATH}/api/gruppi/crea`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
            body: JSON.stringify({ name: name, privacy_level: priv, csrf_token: csrfToken() })
        });
        const data = await res.json();
        if (data.status === 'success' && data.group_id) {
            window.location.href = `${API_BASE_PATH}/dashboard?group=${data.group_id}`;
        } else {
            alert(data.error || 'Errore nella creazione del gruppo.');
        }
    } catch (err) {
        alert('Errore di connessione.');
    }
};

// ==========================================
// HIGHLIGHT BOX & EXPORT
// ==========================================
function aggiornaBoxEvidenza() {
    const box = document.getElementById('highlight-content');
    if (!box || eventiSettimana.length === 0) return;

    const evento = eventiSettimana[indiceEvidenza];
    const dataInizio = new Date(evento.dataInizio);
    const dataFine = new Date(evento.dataFine);

    const orario = `${dataInizio.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} - ${dataFine.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
    const dataTesto = dataInizio.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

    let aule = [];
    if (evento.risorse) {
        evento.risorse.forEach(r => { 
            if (r.aula && isAulaValida(r.aula)) aule.push(r.aula.descrizione);
        });
    }
    const auleTesto = aule.length > 0 ? aule.join(', ') : (evento.luogo || "Da definire");

    let docenti = [];
    if (evento.risorse) evento.risorse.forEach(r => { if (r.docente && r.docente.cognome) docenti.push(r.docente.cognome); });
    const docentiTesto = docenti.length > 0 ? docenti.join(', ') : "Non assegnato";

    const adesso = new Date();
    let badgeTesto = "Prossima Lezione";
    let badgeClass = "badge-future"; 
    
    if (adesso > dataFine) {
        badgeTesto = "Completato";
        badgeClass = "badge-past";
    } else if (adesso >= dataInizio && adesso <= dataFine) {
        badgeTesto = "In Corso Ora!";
        badgeClass = "badge-now";
    }

    const haSovrapposizioni = eventiSettimana.some((altroEvento, index) => {
        if (index === indiceEvidenza) return false; 
        const altroInizio = new Date(altroEvento.dataInizio);
        const altraFine = new Date(altroEvento.dataFine);
        return (dataInizio < altraFine && dataFine > altroInizio);
    });

    let overlapBadgeHtml = "";
    if (haSovrapposizioni) {
        overlapBadgeHtml = `<span class="hl-badge" style="background: #f59e0b; color: #fff; border: none; display: inline-block; width: fit-content; max-width: 100%; white-space: normal; text-align: left; font-size: 0.85em; line-height: 1.3; box-sizing: border-box;">⚠️ Altre lezioni in corso</span>`;
    }

    const titoloFormattato = formattaTitolo(evento.nome);
    const hueMateria = getColoreHue(evento.nome || "");
    let partizioneHtml = "";
    const partizione = estraiPartizione(evento);
    if (partizione && partizione.descrizione) {
        partizioneHtml = `<div class="hl-riga">${icnPartizione} <span>${esc((partizione.codice ? partizione.codice + ' - ' : '') + partizione.descrizione)}</span></div>`;
    }

    box.innerHTML = `
        <div class="hl-header" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: nowrap;">
            <div style="display: flex; flex-direction: column; gap: 6px; flex: 1 1 auto; min-width: 0;">
                <span class="hl-badge ${badgeClass}" style="width: fit-content;">${badgeTesto}</span>
                ${overlapBadgeHtml}
            </div>
            <div class="hl-nav">
                <button onclick="window.cambiaEvidenza(-1)" aria-label="Evidenza precedente" ${indiceEvidenza === 0 ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                </button>
                <span>${indiceEvidenza + 1} di ${eventiSettimana.length}</span>
                <button onclick="window.cambiaEvidenza(1)" aria-label="Evidenza successiva" ${indiceEvidenza === eventiSettimana.length - 1 ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                </button>
            </div>
        </div>
        <h2 class="hl-titolo">${esc(titoloFormattato)}</h2>
        <div class="hl-dettagli">
            <div class="hl-riga">${icnData} <span>${dataTesto.charAt(0).toUpperCase() + dataTesto.slice(1)}</span></div>
            <div class="hl-riga">${icnOra} <strong>${orario}</strong></div>
            ${partizioneHtml}
            <div class="hl-riga">${icnAula} <span>${esc(auleTesto)}</span></div>
            ${!evento.isPersonale ? `<div class="hl-riga">${icnProf} <span>Prof.${esc(docentiTesto)}</span></div>` : ''}
        </div>
    `;
    document.getElementById('box-evidenza-main').style.setProperty('--card-hue', hueMateria);
}

function esportaSettimanaICS() {
    if (!eventiSettimana || eventiSettimana.length === 0) {
        alert("Non ci sono lezioni in questa settimana da esportare.");
        return;
    }
    let icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Campusly//IT\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n";
    eventiSettimana.forEach(evento => {
        const dataInizio = new Date(evento.dataInizio);
        const dataFine = new Date(evento.dataFine);
        const startStr = dataInizio.toISOString().replace(/[-:]/g, '').split('.')[0] + "Z";
        const endStr = dataFine.toISOString().replace(/[-:]/g, '').split('.')[0] + "Z";
        let titolo = formattaTitolo(evento.nome);
        const partizione = estraiPartizione(evento);
        if (partizione && partizione.descrizione) {
            const descShort = partizione.descrizione.replace(/cognomi\s*/i, "").trim();
            titolo += ` (${descShort})`;
        }
        
        let infoAule = [];
        if (evento.risorse) {
            evento.risorse.forEach(r => {
                if (r.aula && isAulaValida(r.aula)) {
                    const edificio = (r.aula.edificio && r.aula.edificio.descrizione) ? ` (${r.aula.edificio.descrizione})` : "";
                    infoAule.push(r.aula.descrizione + edificio);
                }
            });
        }
        const luogo = infoAule.length > 0 ? infoAule.join(', ') : "Varese (Aula da definire)";

        icsContent += "BEGIN:VEVENT\r\n";
        icsContent += `SUMMARY:${titolo}\r\n`;
        icsContent += `DTSTART:${startStr}\r\n`;
        icsContent += `DTEND:${endStr}\r\n`;
        icsContent += `LOCATION:${evento.isPersonale ? (evento.luogo || '') : luogo}\r\n`;
        icsContent += "END:VEVENT\r\n";
    });
    icsContent += "END:VCALENDAR\r\n";
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const strDataFile = formattaDataLocaleISO(ottieniLunedi(dataRiferimento));
    link.href = url;
    link.setAttribute('download', `Campusly_${strDataFile}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
}

// ==========================================
// MODALI E AZIONI CLOUD
// ==========================================
window.apriModaleDettagli = function(evento) {
    const modale = document.getElementById('modale-dettagli');
    const modaleBody = document.getElementById('modale-body');
    if(!modale || !modaleBody) return;

    const dataInizio = new Date(evento.dataInizio);
    const dataFine = new Date(evento.dataFine);
    const orario = `${dataInizio.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} - ${dataFine.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
    const dataTesto = dataInizio.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    
    const titoloFormattato = formattaTitolo(evento.nome);
    const hueMateria = getColoreHue(evento.nome || "");
    
    let infoAule = [];
    let infoDocenti = [];
    
    if (evento.risorse) {
        evento.risorse.forEach(r => {
            if (r.aula && isAulaValida(r.aula)) {
                const nomeAula = r.aula.descrizione || "Aula non specificata";
                const edificio = (r.aula.edificio && r.aula.edificio.descrizione) ? r.aula.edificio.descrizione : "Padiglione non specificato";
                const capienza = r.aula.capienza ? `Capienza: ${r.aula.capienza} posti` : "Capienza ignota";
                infoAule.push(`<li><strong>${esc(nomeAula)}</strong><small>${esc(edificio)} • ${esc(capienza)}</small></li>`);
            }
            if (r.docente) {
                infoDocenti.push(`${r.docente.nome || ""} ${r.docente.cognome || ""}`.trim());
            }
        });
    }
    
    const auleHtml = infoAule.length > 0 ? `<ul class="lista-aule" style="padding-left:24px; margin:4px 0;">${infoAule.join('')}</ul>` : `<span style='margin-left: 8px;'>${esc(evento.luogo || 'Da definire')}</span>`;
    const docentiTesto = infoDocenti.length > 0 ? infoDocenti.join(', ') : "Non assegnato";
    const tipoLezione = evento.tipoAbbreviazione || (evento.isPersonale ? "Evento Personale" : "Lezione");
    const stato = evento.stato === "A" ? " - ANNULLATA" : "";
    
    let partizioneHtml = "";
    const partizione = estraiPartizione(evento);
    if (partizione && partizione.descrizione) {
        partizioneHtml = `<div class="hl-riga">${icnPartizione} <span><strong>Partizione:</strong> ${esc((partizione.codice ? partizione.codice + ' - ' : '') + partizione.descrizione)}</span></div>`;
    }

    const modalContent = modale.querySelector('.modale-content');
    if (modalContent) modalContent.style.setProperty('--card-hue', hueMateria);
    const isHidden = isCorsoNascosto(evento.nome);
    const toggleBtnText = isHidden ? "👁️ Mostra di nuovo" : "🚫 Nascondi corso";
    const toggleBtnColor = isHidden ? "#10b981" : "#ef4444";

    modaleBody.innerHTML = `
        <span class="hl-badge ${evento.stato === 'A' ? 'badge-now' : 'badge-future'} modale-badge">${esc(tipoLezione)}${stato}</span>
        <h2 class="hl-titolo" style="margin-top: 0;">${esc(titoloFormattato)}</h2>
        
        <div class="hl-dettagli" style="grid-template-columns: 1fr; gap: 16px;">
            <div class="hl-riga">${icnData} <span style="text-transform: capitalize;">${esc(dataTesto)}</span></div>
            <div class="hl-riga">${icnOra} <strong>${orario}</strong></div>
            ${partizioneHtml}
            ${!evento.isPersonale ? `<div class="hl-riga">${icnProf} <span><strong>Docente:</strong>${esc(docentiTesto)}</span></div>` : ''}
            <div class="hl-riga" style="align-items: flex-start;">
                <div style="margin-top: 2px;">${icnAula}</div>
                <div><strong>Luogo:</strong> ${auleHtml}</div>
            </div>
        </div>
    `;

    // Nel calendario di gruppo gli eventi degli altri membri sono in sola lettura
    if (evento.is_me !== false) {
        const btnAzione = document.createElement('button');
        btnAzione.type = 'button';
        btnAzione.style.cssText = 'margin-top: 24px; width: 100%; padding: 14px; color: white; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 700;';

        if (!evento.isPersonale) {
            btnAzione.style.background = toggleBtnColor;
            btnAzione.textContent = toggleBtnText;
            btnAzione.addEventListener('click', () => window.toggleCorsoNascosto(evento.nome));
        } else {
            btnAzione.style.background = '#ef4444';
            btnAzione.textContent = '🗑️ Elimina Evento';
            btnAzione.addEventListener('click', () => window.eliminaEventoPersonale(evento.idPersonale));
        }
        modaleBody.appendChild(btnAzione);
    }
    modale.style.display = 'flex';
};

window.toggleCorsoNascosto = async function(nomeCorso) {
    if (!nomeCorso) return;
    try {
        const response = await fetch(`${API_BASE_PATH}/api/corsi-nascosti/toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
            body: JSON.stringify({ course_name: nomeCorso })
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);

        const resData = await response.json().catch(() => ({}));
        const norm = normalizzaNomeCorso(nomeCorso);
        if (resData.action === 'unhidden') {
            corsiDaNascondere = corsiDaNascondere.filter(c => normalizzaNomeCorso(c) !== norm);
        } else if (resData.action === 'hidden') {
            if (!corsiDaNascondere.some(c => normalizzaNomeCorso(c) === norm)) {
                corsiDaNascondere.push(norm);
            }
        } else if (isCorsoNascosto(nomeCorso)) {
            corsiDaNascondere = corsiDaNascondere.filter(c => normalizzaNomeCorso(c) !== norm);
        } else {
            corsiDaNascondere.push(norm);
        }

        try {
            localStorage.setItem('campusly_corsi_nascosti', JSON.stringify(corsiDaNascondere));
        } catch (e) {}
        invalidaCacheSettimane();

        const modale = document.getElementById('modale-dettagli');
        if (modale) modale.style.display = 'none';

        if (!window.ACTIVE_GROUP_ID && ultimoPayloadCalendario && ultimoLunediRender) {
            renderizzaCalendario(ultimoPayloadCalendario, ultimoLunediRender, false);
        }
        caricaSettimana(dataRiferimento);
    } catch (error) {
        alert("Impossibile aggiornare l'impostazione in Cloud.");
    }
};

window.eliminaEventoPersonale = async function(id) {
    if (confirm("Vuoi davvero eliminare questo evento personale?")) {
        try {
            const res = await fetch(`${API_BASE_PATH}/api/eventi-personali/delete/${encodeURIComponent(id)}`, {
                method: 'POST',
                headers: { 'X-CSRF-Token': csrfToken() }
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);

            eventiPersonaliCloud = eventiPersonaliCloud.filter(ev => String(ev.idPersonale) !== String(id));
            invalidaCacheEventiPersonali();
            try {
                if (ultimoLunediRender) {
                    localStorage.setItem(getPersonalEventsCacheKey(ultimoLunediRender), JSON.stringify(eventiPersonaliCloud));
                }
                localStorage.setItem('campusly_eventi_personali', JSON.stringify(eventiPersonaliCloud));
            } catch (e) {}
            invalidaCacheSettimane();

            const modale = document.getElementById('modale-dettagli');
            if (modale) modale.style.display = 'none';

            if (!window.ACTIVE_GROUP_ID && ultimoPayloadCalendario && ultimoLunediRender) {
                renderizzaCalendario(ultimoPayloadCalendario, ultimoLunediRender, false);
            }
            caricaSettimana(dataRiferimento);
        } catch (error) {
            alert("Errore durante l'eliminazione dell'evento");
        }
    }
};

// ==========================================
// FUNZIONI DI NAVIGAZIONE GLOBALI
// ==========================================
window.cambiaSettimana = function(giorni) {
    dataRiferimento.setDate(dataRiferimento.getDate() + giorni);
    caricaSettimana(dataRiferimento);
};
window.cambiaEvidenza = function(direzione) {
    indiceEvidenza += direzione;
    aggiornaBoxEvidenza();
};
window.cambiaGiornoGruppo = function(giornoIdx) {
    giornoSelezionatoGruppo = giornoIdx;
    if (window.ACTIVE_GROUP_ID && ultimoPayloadCalendario && ultimoLunediRender) {
        renderizzaAgendaGruppo(ultimoPayloadCalendario, ultimoLunediRender);
    } else {
        caricaSettimana(dataRiferimento);
    }
};

// ==========================================
// INIZIALIZZAZIONE EVENT LISTENERS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const btnPrec = document.getElementById('btn-prec');
    const btnSucc = document.getElementById('btn-succ');
    const btnExport = document.getElementById('btn-export');
    
    if(btnPrec) btnPrec.addEventListener('click', () => window.cambiaSettimana(-7));
    if(btnSucc) btnSucc.addEventListener('click', () => window.cambiaSettimana(7));
    if(btnExport) btnExport.addEventListener('click', esportaSettimanaICS);

    const modaleForm = document.getElementById('modale-form-evento');
    const btnAdd = document.getElementById('btn-add-evento');
    const form = document.getElementById('form-nuovo-evento');

    if(btnAdd && modaleForm) btnAdd.addEventListener('click', () => modaleForm.style.display = 'flex');

    if(form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                nome: document.getElementById('form-titolo').value,
                dataInizio: new Date(`${document.getElementById('form-data').value}T${document.getElementById('form-inizio').value}:00`).toISOString(),
                dataFine: new Date(`${document.getElementById('form-data').value}T${document.getElementById('form-fine').value}:00`).toISOString(),
                luogo: document.getElementById('form-luogo').value || "Luogo non specificato"
            };
            try {
                const res = await fetch(`${API_BASE_PATH}/api/eventi-personali`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
                    body: JSON.stringify(payload)
                });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                modaleForm.style.display = 'none';
                form.reset();
                invalidaCacheEventiPersonali();
                invalidaCacheSettimane();
                caricaSettimana(dataRiferimento);
            } catch (error) { alert("Impossibile salvare l'evento. Controlla che l'ora di fine sia successiva all'inizio e riprova."); }
        });
    }
    caricaSettimana(dataRiferimento);
});

// Condivisione Magic Link (Nativa su mobile + fallback copia link)
window.condividiLinkGruppo = async function(codice, nomeGruppo, btnEl) {
    const inviteUrl = `${window.location.origin}${API_BASE_PATH}/invito/${codice}`;
    const shareData = {
        title: `Unisciti a "${nomeGruppo}" su Campusly`,
        text: `Confrontiamo i nostri orari universitari su Campusly! Entra nel gruppo "${nomeGruppo}":`,
        url: inviteUrl
    };

    if (navigator.share) {
        try {
            await navigator.share(shareData);
            return;
        } catch (err) {
            // Se l'utente annulla lo share sheet nativo, non facciamo nulla
            if (err.name === 'AbortError') return;
        }
    }

    // Fallback Desktop: copia l'URL completo negli appunti
    try {
        await navigator.clipboard.writeText(inviteUrl);
        if (btnEl) {
            const orig = btnEl.innerHTML;
            btnEl.innerHTML = `✅ Link d'invito copiato!`;
            setTimeout(() => { btnEl.innerHTML = orig; }, 2200);
        }
    } catch (e) {
        prompt("Copia questo link di invito:", inviteUrl);
    }
};

// ==========================================
// POP-UP NOVITÀ AGGIORNAMENTO (1 SOLA VOLTA)
// ==========================================
const WHATS_NEW_VERSION = 'campusly_whatsnew_v2_groups';

window.chiudiWhatsNew = function() {
    const modal = document.getElementById('whats-new-modal');
    if (modal) modal.style.display = 'none';
    localStorage.setItem(WHATS_NEW_VERSION, 'seen');
};

document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('whats-new-modal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.chiudiWhatsNew();
        });
        if (!localStorage.getItem(WHATS_NEW_VERSION)) {
            setTimeout(() => { modal.style.display = 'flex'; }, 800);
        }
    }
});