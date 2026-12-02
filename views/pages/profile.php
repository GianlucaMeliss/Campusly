<section class="section">
    <div class="container narrow profile-container">
        
        <?php if (isset($_GET['status']) && $_GET['status'] === 'removed'): ?>
            <div class="alert alert-success">Corso rimosso dal tuo piano di studi.</div>
        <?php endif; ?>

        <!-- 1. I TUOI CORSI -->
        <div class="highlight-box">
            <h2 class="section-title">I Tuoi Corsi</h2>
            <p class="section-subtitle">Stai seguendo le lezioni per questi curriculum. Gli orari sono uniti automaticamente nel tuo calendario.</p>
            
            <div style="margin-bottom: 20px;">
                <?php if (!empty($courses)): ?>
                    <?php foreach ($courses as $c): ?>
                        <div class="active-course-card">
                            <div class="course-info">
                                <h3><?= htmlspecialchars($c['course_name']) ?></h3>
                                <p><?= htmlspecialchars($c['uni_name']) ?> &bull; <?= htmlspecialchars($c['campus_location']) ?> &bull; <?= $c['year'] ?>&deg; Anno</p>
                            </div>
                            <form action="<?= htmlspecialchars($route('/profilo/rimuovi-corso')) ?>" method="POST" onsubmit="return confirm('Vuoi davvero rimuovere questo corso dal calendario?');">
                                <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($_SESSION['csrf_token'] ?? '') ?>">
                                <input type="hidden" name="profile_id" value="<?= $c['profile_id'] ?>">
                                <button type="submit" class="btn-danger" title="Rimuovi corso">X</button>
                            </form>
                        </div>
                    <?php endforeach; ?>
                <?php else: ?>
                    <p class="empty-state">Nessun corso configurato.</p>
                <?php endif; ?>
            </div>

            <a href="<?= htmlspecialchars($route('/onboarding?add=1')) ?>" class="btn btn-primary btn-full-width">+ Aggiungi un altro Corso / Anno</a>
        </div>

        <!-- 2. CORSI NASCOSTI -->
        <div class="highlight-box">
            <h2 class="section-title">Materie Nascoste</h2>
            <p class="section-subtitle">Queste materie sono invisibili nel tuo calendario.</p>
            
            <?php if (empty($hiddenCourses)): ?>
                <p class="empty-state">Nessun corso nascosto al momento.</p>
            <?php else: ?>
                <ul class="hidden-courses-list">
                    <?php foreach ($hiddenCourses as $hc): ?>
                        <li class="hidden-course-item">
                            <span class="course-name"><?= htmlspecialchars($hc) ?></span>
                            <button onclick="ripristinaCorso('<?= htmlspecialchars(addslashes($hc)) ?>')" class="btn-restore">Ripristina</button>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>

        <!-- 3. GRUPPI DI STUDIO -->
        <div class="highlight-box">
            <h2 class="section-title">Gruppi di Studio & Carpooling</h2>
            <p class="section-subtitle">Condividi i tuoi orari con gli amici per trovare finestre libere comuni, organizzare viaggi e sessioni di studio. Le materie nascoste restano sempre private.</p>
            
            <div style="margin-bottom: 20px; display: flex; flex-direction: column; gap: 12px;">
                <?php if (!empty($groups)): ?>
                    <?php foreach ($groups as $g): ?>
                        <div class="active-course-card" style="flex-wrap: wrap; gap: 14px;">
                            <div class="course-info" style="flex: 1; min-width: 220px;">
                                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                                    <h3 style="margin: 0;"><?= htmlspecialchars($g['name']) ?></h3>
                                    <span style="background: var(--surface); border: 1px solid var(--border-color); color: var(--text-secondary); font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 12px;">
                                        👥 <?= (int)($g['members_count'] ?? 1) ?>
                                    </span>
                                </div>
                                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.85rem; color: var(--text-secondary);">
                                    <span>Codice: <strong style="font-family: monospace; color: var(--text-primary);"><?= htmlspecialchars($g['invite_code']) ?></strong></span>
                                    <button type="button" onclick="condividiInvitoProfilo('<?= htmlspecialchars($g['invite_code']) ?>', '<?= htmlspecialchars(addslashes($g['name'])) ?>', this)" style="background: var(--surface); border: 1px solid var(--border-color); border-radius: 6px; padding: 3px 10px; font-size: 0.75rem; cursor: pointer; font-weight: 600; color: var(--text-primary);">
                                        🔗 Invita Link
                                    </button>
                                </div>
                            </div>

                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <select onchange="aggiornaPrivacyProfilo(<?= (int)$g['id'] ?>, this.value)" style="padding: 8px 12px; font-size: 0.85rem; border-radius: var(--radius-md); width: auto; background: var(--surface); border: 1px solid var(--border-color);">
                                    <option value="transparent" <?= $g['privacy_level'] === 'transparent' ? 'selected' : '' ?>>👁️ Dettaglio Completo</option>
                                    <option value="logistical" <?= $g['privacy_level'] === 'logistical' ? 'selected' : '' ?>>📍 Solo Sede/Aula</option>
                                    <option value="opaque" <?= $g['privacy_level'] === 'opaque' ? 'selected' : '' ?>>🔒 Solo Occupato</option>
                                </select>
                                <a href="<?= htmlspecialchars($route('/dashboard?group=' . $g['id'])) ?>" class="btn btn-primary btn-sm" style="box-shadow: none;">Apri</a>
                                <button type="button" onclick="abbandonaGruppo(<?= (int)$g['id'] ?>, '<?= htmlspecialchars(addslashes($g['name'])) ?>')" class="btn-danger" title="Esci dal gruppo" style="padding: 8px 12px; font-size: 0.85rem;">Esci</button>
                            </div>
                        </div>
                    <?php endforeach; ?>
                <?php else: ?>
                    <p class="empty-state">Non fai parte di nessun gruppo al momento. Creane uno o inserisci il codice di un amico!</p>
                <?php endif; ?>
            </div>

            <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                <button onclick="document.getElementById('modal-crea-gruppo').style.display='flex'" class="btn btn-primary" style="flex: 1;">+ Crea Gruppo</button>
                <button onclick="document.getElementById('modal-unisciti-gruppo').style.display='flex'" class="btn btn-secondary" style="flex: 1;">Unisciti con Codice</button>
            </div>
        </div>

        <!-- 4. PREFERENZE -->
        <div class="highlight-box">
            <h2 class="section-title">Preferenze App</h2>
            <p class="section-subtitle">Scegli il tema dell'interfaccia. La scelta verrà sincronizzata automaticamente su tutti i tuoi dispositivi.</p>
            
            <div class="form-group" style="max-width: 300px;">
                <label for="theme-select">Tema visivo</label>
                <select id="theme-select" onchange="window.cambiaTemaCloud(this.value)">
                    <option value="light" <?= ($_SESSION['theme'] ?? 'light') === 'light' ? 'selected' : '' ?>>☀️ Modalità Chiara</option>
                    <option value="dark" <?= ($_SESSION['theme'] ?? '') === 'dark' ? 'selected' : '' ?>>🌙 Modalità Scura</option>
                </select>
            </div>
        </div>
    </div>
</section>

<!-- MODALE CREA GRUPPO -->
<div id="modal-crea-gruppo" class="modale-overlay hidden" style="display: none;">
    <div class="modale-content highlight-box" style="margin: auto;">
        <button class="modale-close" onclick="this.closest('.modale-overlay').style.display='none'">&times;</button>
        <h2 class="section-title">Crea Nuovo Gruppo</h2>
        <form id="form-crea-gruppo" class="campusly-form" onsubmit="creaGruppo(event)">
            <div class="form-group">
                <label>Nome del Gruppo</label>
                <input type="text" id="new-group-name" required placeholder="Es. Compagni di Informatica">
            </div>
            <div class="form-group">
                <label>Tuo Livello di Privacy</label>
                <select id="new-group-privacy">
                    <option value="transparent" selected>Trasparente (Mostra materie e aule esatte)</option>
                    <option value="logistical">Logistico (Mostra solo in che sede ti trovi)</option>
                    <option value="opaque">Opaco (Mostra solo che sei occupato)</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary">Genera Link Invito</button>
        </form>
    </div>
</div>

<!-- MODALE UNISCITI GRUPPO -->
<div id="modal-unisciti-gruppo" class="modale-overlay hidden" style="display: none;">
    <div class="modale-content highlight-box" style="margin: auto;">
        <button class="modale-close" onclick="this.closest('.modale-overlay').style.display='none'">&times;</button>
        <h2 class="section-title">Unisciti a un Gruppo</h2>
        <form id="form-unisciti-gruppo" class="campusly-form" onsubmit="uniscitiGruppo(event)">
            <div class="form-group">
                <label>Codice di Invito (12 caratteri)</label>
                <input type="text" id="join-group-code" required maxlength="16" placeholder="Es. A1B2C3D4E5F6" style="text-transform: uppercase; font-family: monospace; letter-spacing: 1px;">
            </div>
            <div class="form-group">
                <label>Tuo Livello di Privacy</label>
                <select id="join-group-privacy">
                    <option value="transparent" selected>Trasparente (Mostra materie e aule esatte)</option>
                    <option value="logistical">Logistico (Mostra solo in che sede ti trovi)</option>
                    <option value="opaque">Opaco (Mostra solo che sei occupato)</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary">Entra nel Gruppo</button>
        </form>
    </div>
</div>

<script>
    window.APP_BASE_PATH = '<?= htmlspecialchars($basePath ?? '') ?>';
    window.CSRF_TOKEN = '<?= htmlspecialchars($_SESSION['csrf_token'] ?? '') ?>';

    window.condividiInvitoProfilo = async function(codice, nomeGruppo, btn) {
        const inviteUrl = `${window.location.origin}${window.APP_BASE_PATH}/invito/${codice}`;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `Unisciti a "${nomeGruppo}" su Campusly`,
                    text: `Confrontiamo i nostri orari universitari su Campusly! Entra nel gruppo "${nomeGruppo}":`,
                    url: inviteUrl
                });
                return;
            } catch (err) {
                if (err.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(inviteUrl);
            const orig = btn.innerHTML;
            btn.innerHTML = '✅ Link Copiato!';
            setTimeout(() => btn.innerHTML = orig, 2000);
        } catch (e) {
            prompt("Copia questo link di invito:", inviteUrl);
        }
    };

    window.aggiornaPrivacyProfilo = async function(groupId, privacyLevel) {
        try {
            const res = await fetch(window.APP_BASE_PATH + '/api/gruppi/privacy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CSRF_TOKEN },
                body: JSON.stringify({ group_id: groupId, privacy_level: privacyLevel, csrf_token: window.CSRF_TOKEN })
            });
            if (!res.ok) alert('Errore durante il salvataggio della privacy.');
        } catch (e) {
            alert('Errore di rete.');
        }
    };

    window.abbandonaGruppo = async function(groupId, nomeGruppo) {
        if (!confirm(`Vuoi davvero uscire dal gruppo "${nomeGruppo}"?`)) return;
        try {
            const res = await fetch(window.APP_BASE_PATH + '/api/gruppi/lascia', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CSRF_TOKEN },
                body: JSON.stringify({ group_id: groupId, csrf_token: window.CSRF_TOKEN })
            });
            if (res.ok) location.reload();
        } catch (e) {
            alert('Errore di connessione.');
        }
    };

    window.creaGruppo = async function(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Creazione...';

        try {
            const res = await fetch(window.APP_BASE_PATH + '/api/gruppi/crea', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CSRF_TOKEN },
                body: JSON.stringify({
                    name: document.getElementById('new-group-name').value,
                    privacy_level: document.getElementById('new-group-privacy').value,
                    csrf_token: window.CSRF_TOKEN
                })
            });
            const data = await res.json();
            if (data.status === 'success') {
                location.reload();
            } else {
                alert(data.error || 'Errore durante la creazione.');
            }
        } catch (error) {
            alert('Errore di connessione.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Genera Link Invito';
        }
    };

    window.uniscitiGruppo = async function(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Verifica in corso...';

        try {
            const res = await fetch(window.APP_BASE_PATH + '/api/gruppi/unisciti', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CSRF_TOKEN },
                body: JSON.stringify({
                    invite_code: document.getElementById('join-group-code').value.toUpperCase(),
                    privacy_level: document.getElementById('join-group-privacy').value,
                    csrf_token: window.CSRF_TOKEN
                })
            });
            const data = await res.json();
            if (data.status === 'success') {
                location.reload();
            } else {
                alert(data.error || 'Codice non valido o errore server.');
            }
        } catch (error) {
            alert('Errore di connessione.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Entra nel Gruppo';
        }
    };

    window.ripristinaCorso = async function(nomeCorso) {
        try {
            const response = await fetch(window.APP_BASE_PATH + '/api/corsi-nascosti/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CSRF_TOKEN },
                body: JSON.stringify({ course_name: nomeCorso })
            });
            if (response.ok) {
                try {
                    localStorage.removeItem('campusly_corsi_nascosti');
                    for (let i = localStorage.length - 1; i >= 0; i--) {
                        const k = localStorage.key(i);
                        if (k && k.startsWith('campusly_week_')) {
                            localStorage.removeItem(k);
                        }
                    }
                } catch (e) {}
                location.reload();
            }
        } catch (error) { alert("Errore di connessione al Cloud."); }
    };
</script>
<script src="<?= htmlspecialchars($url('/assets/js/app.js')) ?>"></script>