// Stato dell'onboarding
let wizardData = {
    uniId: null,
    uniName: null, 
    courseName: null,
    sede: null,
    anno: null,
    loadedCurriculums: []
};

// Usa la variabile globale dichiarata nella vista
const apiBasePath = window.APP_BASE_PATH || '';

// Escape HTML per ogni dato dinamico inserito in innerHTML
function esc(v) {
    return String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Crea un bottone "toggle" senza usare onclick inline
function creaToggle(testo, { selected = false, locked = false, onClick = null } = {}) {
    const el = document.createElement('div');
    el.className = 'toggle-btn' + (selected ? ' selected' : '');
    if (locked) {
        el.style.cursor = 'default';
        el.style.pointerEvents = 'none';
    }
    el.textContent = testo;
    if (onClick) el.addEventListener('click', () => onClick(el));
    return el;
}

function vaiAStep(stepNum) {
    document.querySelectorAll('.wizard-step').forEach(el => el.classList.remove('active'));
    document.getElementById('step-' + stepNum).classList.add('active');
}

async function selezionaUni(id, nome) {
    wizardData.uniId = id;
    wizardData.uniName = nome;
    document.getElementById('subtitle-uni-name').textContent = nome;
    document.getElementById('input-uni-id').value = id;
    
    const list = document.getElementById('course-list');
    list.innerHTML = '<div style="text-align:center; padding: 20px; color: var(--text-secondary);">Caricamento corsi...</div>';
    
    vaiAStep(2);

    try {
        const response = await fetch(`${apiBasePath}/api/universita/${id}/corsi`);
        if (!response.ok) throw new Error("Errore API");
        
        const corsi = await response.json();
        list.innerHTML = '';
        
        if (corsi.length > 0) {
            corsi.forEach(corso => {
                const item = document.createElement('div');
                item.className = 'course-item';
                item.textContent = corso.name;
                item.addEventListener('click', () => selezionaCorso(corso.id, corso.name));
                list.appendChild(item);
            });
        } else {
            list.innerHTML = `<div style="text-align:center; padding: 20px;"><button class="btn btn-secondary" onclick="apriRichiesta('course')">Nessun corso, richiedilo ora</button></div>`;
        }
    } catch (error) {
        list.innerHTML = '<div style="text-align:center; padding: 20px; color: #ef4444;">Errore di connessione.</div>';
    }
}

async function selezionaCorso(courseId, nomeCorso) {
    wizardData.courseName = nomeCorso;
    document.getElementById('subtitle-course-name').textContent = nomeCorso;
    document.getElementById('input-course-name').value = nomeCorso;
    
    // Reset di tutti i campi
    wizardData.sede = null; 
    wizardData.anno = null;
    wizardData.loadedCurriculums = [];
    document.getElementById('input-sede').value = '';
    document.getElementById('input-anno').value = '';
    document.getElementById('btn-submit').disabled = true;
    
    const containerSede = document.getElementById('sede-toggles');
    const containerAnno = document.getElementById('anno-toggles');
    
    containerSede.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9rem;">Caricamento sedi...</p>';
    containerAnno.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9rem;">Seleziona prima una sede</p>';
    
    vaiAStep(3);

    try {
        const response = await fetch(`${apiBasePath}/api/corsi/${courseId}/curriculums`);
        const text = await response.text();
        
        let curriculums;
        try {
            curriculums = JSON.parse(text);
        } catch (e) {
            console.error("Risposta non JSON dal server:", text);
            throw new Error("Dati non validi");
        }

        wizardData.loadedCurriculums = curriculums;

        if (curriculums.length > 0) {
            const sedi = [...new Set(curriculums.map(c => c.campus_location).filter(Boolean))];

            if (sedi.length === 1) {
                // CASO 1: C'è una sola sede. La stampiamo e prepariamo subito gli anni.
                const sedeScelta = sedi[0];
                wizardData.sede = sedeScelta;
                document.getElementById('input-sede').value = sedeScelta;
                containerSede.replaceChildren(creaToggle(`${sedeScelta} (Unica)`, { selected: true, locked: true }));
                
                // Filtriamo gli anni per questa unica sede
                const curriculumsSede = curriculums.filter(c => c.campus_location === sedeScelta);
                const anniSede = [...new Set(curriculumsSede.map(c => c.year).filter(Boolean))].sort();

                if (anniSede.length === 1) {
                    // C'è pure un solo anno! (Caso perfetto, sblocca il bottone submit)
                    wizardData.anno = anniSede[0];
                    document.getElementById('input-anno').value = anniSede[0];
                    containerAnno.replaceChildren(creaToggle(`${anniSede[0]}° Anno (Unico)`, { selected: true, locked: true }));
                    document.getElementById('btn-submit').removeAttribute('disabled');
                } else if (anniSede.length > 1) {
                    // Ci sono più anni per l'unica sede, falli scegliere
                    containerAnno.replaceChildren(...anniSede.map(a => creaToggle(`${a}° Anno`, { onClick: el => selezionaToggle(el, 'anno', a) })));
                }
            } else {
                // CASO 2: Ci sono più sedi. L'utente deve cliccarne una per sbloccare gli anni.
                containerSede.replaceChildren(...sedi.map(s => creaToggle(s, { onClick: el => selezionaToggle(el, 'sede', s) })));
                containerAnno.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9rem;">Seleziona prima una sede</p>';
            }
        } else {
            // CASO 3: Fallback. Il corso esiste ma non ha configurazioni nel DB.
            wizardData.sede = 'Principale'; wizardData.anno = 1;
            document.getElementById('input-sede').value = 'Principale';
            document.getElementById('input-anno').value = 1;
            containerSede.replaceChildren(creaToggle('Principale', { selected: true, locked: true }));
            containerAnno.replaceChildren(creaToggle('1° Anno', { selected: true, locked: true }));
            document.getElementById('btn-submit').removeAttribute('disabled');
        }

    } catch (e) {
        console.error("Errore JS:", e);
        containerSede.innerHTML = '<p style="color:#ef4444;">Errore di caricamento</p>';
        containerAnno.innerHTML = '';
    }
}

function selezionaToggle(element, type, value) {
    if (element) {
        const siblings = element.parentElement.querySelectorAll('.toggle-btn');
        siblings.forEach(el => el.classList.remove('selected'));
        element.classList.add('selected');
    }
    
    wizardData[type] = value;
    document.getElementById('input-' + type).value = value;

    // Se stiamo selezionando una sede, calcoliamo dinamicamente gli anni
    if (type === 'sede') {
        wizardData.anno = null;
        document.getElementById('input-anno').value = '';
        document.getElementById('btn-submit').disabled = true;

        const containerAnno = document.getElementById('anno-toggles');
        const curriculumsSede = wizardData.loadedCurriculums.filter(c => c.campus_location === value);
        const anniSede = [...new Set(curriculumsSede.map(c => c.year).filter(Boolean))].sort();

        if (anniSede.length === 1) {
            wizardData.anno = anniSede[0];
            document.getElementById('input-anno').value = anniSede[0];
            containerAnno.replaceChildren(creaToggle(`${anniSede[0]}° Anno (Unico)`, { selected: true, locked: true }));
            document.getElementById('btn-submit').removeAttribute('disabled');
        } else if (anniSede.length > 1) {
            containerAnno.replaceChildren(...anniSede.map(a => creaToggle(`${a}° Anno`, { onClick: el => selezionaToggle(el, 'anno', a) })));
        } else {
            containerAnno.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9rem;">Nessun anno trovato</p>';
        }
    }

    // Se abbiamo sia la sede che l'anno, abilitiamo il form
    if (wizardData.sede && wizardData.anno) {
        document.getElementById('btn-submit').removeAttribute('disabled');
    }
}

function filtraCorsi() {
    const term = document.getElementById('course-search').value.toLowerCase();
    const items = document.querySelectorAll('.course-item');
    let matchCount = 0;
    
    items.forEach(item => {
        if (item.textContent.toLowerCase().includes(term)) {
            item.style.display = 'block';
            matchCount++;
        } else {
            item.style.display = 'none';
        }
    });

    const noResultsId = 'no-results-btn';
    let btn = document.getElementById(noResultsId);
    
    if (matchCount === 0) {
        if (!btn) {
            document.getElementById('course-list').insertAdjacentHTML('beforeend', `
                <div id="${noResultsId}" style="text-align:center; padding: 20px;">
                    <p style="color: var(--text-secondary); margin-bottom: 10px;">Corso non trovato.</p>
                    <button class="btn btn-secondary" onclick="apriRichiesta('course')">Richiedi inserimento</button>
                </div>
            `);
        }
    } else if (btn) {
        btn.remove();
    }
}
// --- GESTIONE RICHIESTE (EMAIL + DB) ---

// --- GESTIONE RICHIESTE (EMAIL + DB) ---

function apriRichiesta(tipo) {
    const modal = document.getElementById('modal-richiesta');
    const titolo = document.getElementById('modal-richiesta-titolo');
    const label = document.getElementById('modal-richiesta-label');
    const inputNome = document.getElementById('richiesta-nome');
    const tipoInput = document.getElementById('richiesta-tipo');
    const gruppoCorsoExtra = document.getElementById('gruppo-corso-extra');
    
    tipoInput.value = tipo;
    inputNome.value = '';
    document.getElementById('richiesta-corso-extra').value = '';
    
    if (tipo === 'uni') {
        titolo.textContent = "Richiedi Università";
        label.textContent = "Nome esatto dell'Ateneo";
        inputNome.placeholder = "Es. Politecnico di Milano";
        gruppoCorsoExtra.style.display = 'flex';
    } else if (tipo === 'course') {
        titolo.textContent = "Richiedi Corso";
        // Mostriamo il contesto all'utente
        label.innerHTML = `Nome del Corso per <strong>${esc(wizardData.uniName)}</strong>`;
        inputNome.placeholder = "Es. Ingegneria Informatica";
        gruppoCorsoExtra.style.display = 'none';
    } else if (tipo === 'curriculum') {
        titolo.textContent = "Segnala Dati Mancanti";
        label.innerHTML = `Cosa manca per <strong>${esc(wizardData.courseName)}</strong>?`;
        inputNome.placeholder = "Es. Manca la sede di Como, oppure manca il 2° Anno";
        gruppoCorsoExtra.style.display = 'none';
    }
    
    modal.style.display = 'flex';
}

function chiudiRichiesta() {
    document.getElementById('modal-richiesta').style.display = 'none';
}

document.getElementById('form-richiesta').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const btn = document.getElementById('btn-richiesta-submit');
    const originalText = btn.textContent;
    btn.textContent = 'Invio in corso...';
    btn.disabled = true;

    // Aggiungiamo i dati di contesto al payload
    const csrf = window.CSRF_TOKEN || (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
    const payload = {
        type: document.getElementById('richiesta-tipo').value,
        name: document.getElementById('richiesta-nome').value,
        course_extra: document.getElementById('richiesta-corso-extra').value,
        context_uni: wizardData.uniName || '',
        context_course: wizardData.courseName || '',
        csrf_token: csrf
    };

    try {
        const response = await fetch(`${apiBasePath}/api/richiesta-onboarding`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrf
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            alert("Richiesta inviata con successo! Ti avviseremo appena sarà disponibile.");
            chiudiRichiesta();
        } else {
            alert("Impossibile inviare la richiesta. Riprova più tardi.");
        }
    } catch (err) {
        alert("Errore di rete. Controlla la connessione.");
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
});