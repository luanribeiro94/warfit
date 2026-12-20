"use strict";
/* WarFit PWA — MVP de amigos. Modo local (localStorage) ou online (Supabase REST). */

const TEAMS = [
  { id: "azul",   name: "Azul Atlântico", color: "#2f7bff", emoji: "🔵", motto: "Força da orla" },
  { id: "verde",  name: "Verde Praça",    color: "#35d461", emoji: "🟢", motto: "Constância no bairro" },
  { id: "laranja",name: "Laranja Energia",color: "#ff7a1a", emoji: "🟠", motto: "Ritmo e alegria" },
  { id: "roxo",   name: "Roxo Movimento", color: "#9b5cff", emoji: "🟣", motto: "Mobilidade é poder" }
];

/* Coordenadas aproximadas dos locais reais (para GPS/mapa esquemático). */
const TERRITORIES = [
  { id: "orla-candeias", name: "Orla de Candeias", area: "Candeias · Jaboatão dos Guararapes", lat: -8.1969, lng: -34.9175, x: 66, y: 78, info: "Calçadão e aulas ao ar livre na beira-mar.", seed: { azul: 420, verde: 390, laranja: 180, roxo: 60 } },
  { id: "floriano-peixoto", name: "Academia da Saúde Floriano Peixoto", area: "Candeias · Jaboatão dos Guararapes", lat: -8.1840, lng: -34.9280, x: 52, y: 70, info: "Academia da Saúde do bairro, equipamentos públicos.", seed: { azul: 150, verde: 260, laranja: 90, roxo: 40 } },
  { id: "massangana", name: "Academia da Saúde de Massangana", area: "Piedade · Jaboatão dos Guararapes", lat: -8.1680, lng: -34.9170, x: 64, y: 60, info: "Praça com academia e aulas de dança pela manhã.", seed: { azul: 300, verde: 210, laranja: 240, roxo: 80 } },
  { id: "parque-cidade", name: "Academia da Gente — Parque da Cidade", area: "Prazeres · Jaboatão dos Guararapes", lat: -8.1650, lng: -34.9400, x: 36, y: 58, info: "Parque municipal com academia e espaço para caminhada.", seed: { azul: 120, verde: 140, laranja: 320, roxo: 110 } },
  { id: "barra-jangada", name: "Praça da Academia da Saúde", area: "Barra de Jangada · Jaboatão dos Guararapes", lat: -8.2100, lng: -34.9250, x: 56, y: 90, info: "Praça do bairro com equipamentos de ginástica.", seed: { azul: 200, verde: 170, laranja: 60, roxo: 230 } },
  { id: "dona-lindu", name: "Parque Dona Lindu", area: "Boa Viagem · Recife", lat: -8.1410, lng: -34.9040, x: 68, y: 42, info: "Parque à beira-mar, ótimo para corrida e funcional.", seed: { azul: 380, verde: 250, laranja: 200, roxo: 90 } },
  { id: "jordao-baixo", name: "Praça do Jordão Baixo", area: "Jordão · Recife", lat: -8.1250, lng: -34.9280, x: 44, y: 34, info: "Polo de academia pública do bairro.", seed: { azul: 90, verde: 110, laranja: 130, roxo: 280 } },
  { id: "jaqueira", name: "Parque da Jaqueira", area: "Jaqueira · Recife", lat: -8.0370, lng: -34.9050, x: 58, y: 12, info: "Parque arborizado com pista e equipamentos.", seed: { azul: 260, verde: 300, laranja: 150, roxo: 120 } }
];

const CFG = window.WARFIT_CONFIG || {};
const ONLINE = Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const LS_KEY = "warfit_state_v1";

let state = loadState();
let selectedTeam = state.player ? state.player.team : "verde";
let currentTerritory = null;
let checkin = null; // {territoryId, mode: 'gps'|'teste', distance}
let timer = { running: false, startedAt: 0, elapsedSec: 0, interval: null };

function defaultState() {
  const influence = {};
  TERRITORIES.forEach(t => { influence[t.id] = { ...t.seed }; });
  return { player: null, influence, workouts: [], missionClaimedOn: null };
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    return { ...base, ...parsed, influence: { ...base.influence, ...(parsed.influence || {}) } };
  } catch { return defaultState(); }
}
function saveState() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }

const $ = sel => document.querySelector(sel);
const teamById = id => TEAMS.find(t => t.id === id);
const territoryById = id => TERRITORIES.find(t => t.id === id);
const todayKey = () => new Date().toISOString().slice(0, 10);

function ownerOf(territoryId) {
  const inf = state.influence[territoryId] || {};
  let best = null;
  TEAMS.forEach(t => { if (!best || (inf[t.id] || 0) > (inf[best] || 0)) best = t.id; });
  return best;
}
function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 3400);
}
function go(screen) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  $("#screen-" + screen).classList.add("active");
  document.querySelectorAll("#bottomNav button").forEach(b => b.classList.toggle("active", b.dataset.go === screen));
  window.scrollTo({ top: 0 });
  if (screen === "map") renderMap();
  if (screen === "missions") renderMissions();
  if (screen === "ranking") renderRanking();
  if (screen === "profile") renderProfile();
}

/* ---------- Supabase (REST, sem SDK) ---------- */
async function sb(path, options = {}) {
  const res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: CFG.SUPABASE_ANON_KEY,
      Authorization: "Bearer " + CFG.SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {})
    }
  });
  if (!res.ok) throw new Error("Supabase " + res.status + ": " + (await res.text()).slice(0, 200));
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
async function syncFromServer() {
  if (!ONLINE) return;
  try {
    const rows = await sb("territory_influence?select=territory_id,team_id,points");
    if (Array.isArray(rows) && rows.length) {
      rows.forEach(r => {
        if (!state.influence[r.territory_id]) state.influence[r.territory_id] = {};
        state.influence[r.territory_id][r.team_id] = r.points;
      });
      saveState(); renderMap();
    }
  } catch (e) { console.warn(e); toast("Online indisponível agora — usando dados locais."); }
}
async function pushPlayerToServer() {
  if (!ONLINE || !state.player) return;
  try {
    const rows = await sb("players", { method: "POST", body: JSON.stringify({ nickname: state.player.nickname, team_id: state.player.team }) });
    if (rows && rows[0]) { state.player.serverId = rows[0].id; saveState(); }
  } catch (e) { console.warn(e); }
}
async function pushWorkoutToServer(workout) {
  if (!ONLINE) return;
  try {
    await sb("workouts", { method: "POST", body: JSON.stringify({
      player_id: state.player.serverId || null,
      nickname: state.player.nickname,
      team_id: state.player.team,
      territory_id: workout.territoryId,
      workout_type: workout.type,
      minutes: workout.minutes,
      points: workout.points,
      checkin_mode: workout.checkinMode
    })});
    const inf = state.influence[workout.territoryId];
    await sb("territory_influence?on_conflict=territory_id,team_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ territory_id: workout.territoryId, team_id: state.player.team, points: inf[state.player.team] })
    });
  } catch (e) { console.warn(e); toast("Treino salvo no aparelho; falhou enviar ao servidor."); }
}

/* ---------- Cadastro ---------- */
function renderTeamChoices() {
  $("#teamChoices").innerHTML = TEAMS.map(t => `
    <button type="button" class="team-choice ${t.id === selectedTeam ? "selected" : ""}" data-team="${t.id}">
      <span class="dot" style="background:${t.color}"></span>${t.name}<small>${t.motto}</small>
    </button>`).join("");
  document.querySelectorAll(".team-choice").forEach(b => b.addEventListener("click", () => { selectedTeam = b.dataset.team; renderTeamChoices(); }));
}
$("#onboardingForm").addEventListener("submit", async ev => {
  ev.preventDefault();
  const nickname = $("#nickname").value.trim();
  if (!nickname) return;
  state.player = { nickname, team: selectedTeam, points: 0, createdAt: new Date().toISOString() };
  saveState();
  await pushPlayerToServer();
  enterApp();
  toast("Bem-vindo ao WarFit, " + nickname + "!");
});
function enterApp() {
  $("#bottomNav").hidden = false;
  go("map");
}

/* ---------- Mapa ---------- */
function renderMap() {
  if (!state.player) return;
  const team = teamById(state.player.team);
  $("#playerSummary").textContent = `${state.player.nickname} · ${team.emoji} ${team.name} · ${state.player.points} pts`;
  $("#mapPins").innerHTML = TERRITORIES.map(t => {
    const owner = teamById(ownerOf(t.id));
    return `<button class="pin" style="left:${t.x}%;top:${t.y}%" data-territory="${t.id}" aria-label="${t.name}">
      <span class="pin-dot" style="background:${owner.color}"><span>🏋️</span></span><label>${t.name}</label></button>`;
  }).join("");
  $("#territoryList").innerHTML = TERRITORIES.map(t => {
    const owner = teamById(ownerOf(t.id));
    const mine = owner.id === state.player.team;
    return `<button class="territory-card" data-territory="${t.id}">
      <span class="flag">📍</span>
      <span><strong>${t.name}</strong><small>${t.area}</small></span>
      <span class="owner" style="color:${owner.color}">${owner.emoji} ${owner.name}${mine ? "<br>é da sua equipe!" : ""}</span>
    </button>`;
  }).join("");
  document.querySelectorAll("[data-territory]").forEach(el =>
    el.addEventListener("click", () => openTerritory(el.dataset.territory)));
  // Alerta de disputa: território da equipe com rival perto
  const alert = $("#alertBox"); alert.hidden = true;
  for (const t of TERRITORIES) {
    if (ownerOf(t.id) !== state.player.team) continue;
    const inf = state.influence[t.id];
    const rival = Math.max(...TEAMS.filter(x => x.id !== state.player.team).map(x => inf[x.id] || 0));
    const gap = (inf[state.player.team] || 0) - rival;
    if (gap <= 60) {
      alert.textContent = `🔥 ${t.name} está ameaçado: sua equipe lidera por só ${gap} pts. Bora defender!`;
      alert.hidden = false; break;
    }
  }
}
$("#gpsBtn").addEventListener("click", () => {
  if (!navigator.geolocation) { toast("Este aparelho não liberou GPS."); return; }
  toast("Procurando sua localização…");
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = pos.coords;
    let best = null;
    TERRITORIES.forEach(t => {
      const d = distanceMeters(latitude, longitude, t.lat, t.lng);
      if (!best || d < best.d) best = { t, d };
    });
    toast(`Território mais perto: ${best.t.name} (${formatDistance(best.d)})`);
    openTerritory(best.t.id);
  }, () => toast("Não consegui pegar o GPS. Verifique a permissão de localização."), { timeout: 10000 });
});
function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const formatDistance = m => m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km";

/* ---------- Território / check-in ---------- */
function openTerritory(id) {
  currentTerritory = territoryById(id);
  const t = currentTerritory;
  const inf = state.influence[t.id];
  const owner = teamById(ownerOf(t.id));
  const max = Math.max(...TEAMS.map(x => inf[x.id] || 0), 1);
  const myPts = inf[state.player.team] || 0;
  const need = owner.id === state.player.team ? 0 : (inf[owner.id] || 0) + 30 - myPts;
  $("#territoryDetail").innerHTML = `
    <div class="card">
      <h2 style="margin:4px 0">📍 ${t.name}</h2>
      <p class="muted">${t.area}<br>${t.info}</p>
      <p>Dominado por <strong style="color:${owner.color}">${owner.emoji} ${owner.name}</strong></p>
      ${TEAMS.map(x => `<div class="bar-row"><span><span class="dot" style="background:${x.color}"></span>${x.name}</span>
        <span class="bar"><i style="width:${Math.round(((inf[x.id] || 0) / max) * 100)}%;background:${x.color}"></i></span>
        <strong>${inf[x.id] || 0} pts</strong></div>`).join("")}
      <p class="hint">${need > 0
        ? `Faltam <strong>${need} pts</strong> para sua equipe tomar este território (precisa passar a dona por 30).`
        : "Este território é da sua equipe. Treine aqui para defender!"}</p>
      <div class="row" style="justify-content:flex-start">
        <button class="btn primary" id="checkinGpsBtn">Fazer check-in (GPS)</button>
        <button class="btn ghost" id="checkinTestBtn">Check-in de teste</button>
        <a class="btn ghost" style="text-decoration:none" target="_blank" rel="noopener"
           href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.name + " " + t.area)}">Ver rota</a>
      </div>
      <p class="hint">Check-in válido por GPS dentro de 250 m do local. O check-in de teste é só para experimentar o jogo de casa e fica marcado como teste.</p>
    </div>`;
  go("territory");
  $("#checkinTestBtn").addEventListener("click", () => doCheckin("teste"));
  $("#checkinGpsBtn").addEventListener("click", () => {
    if (!navigator.geolocation) { toast("GPS indisponível neste aparelho."); return; }
    toast("Confirmando sua localização…");
    navigator.geolocation.getCurrentPosition(pos => {
      const d = distanceMeters(pos.coords.latitude, pos.coords.longitude, t.lat, t.lng);
      if (d <= 250) doCheckin("gps", d);
      else toast(`Você está a ${formatDistance(d)} daqui. Chegue a até 250 m ou use o check-in de teste.`);
    }, () => toast("Não consegui pegar o GPS. Verifique a permissão."), { timeout: 10000 });
  });
}
function doCheckin(mode, distance) {
  checkin = { territoryId: currentTerritory.id, mode, distance: distance || null };
  $("#workoutWhere").textContent = `Check-in ${mode === "gps" ? "por GPS ✅" : "de TESTE 🧪"} em ${currentTerritory.name}. Bora treinar!`;
  $("#startBtn").disabled = false;
  go("workout");
  toast(mode === "gps" ? "Check-in confirmado!" : "Check-in de teste ativado.");
}

/* ---------- Treino ---------- */
function elapsedMinutes() {
  const sec = timer.elapsedSec + (timer.running ? (Date.now() - timer.startedAt) / 1000 : 0);
  return $("#fastMode").checked ? sec : sec / 60; // acelerado: 1s real = 1 min
}
function pointsPreview(minutes) {
  const mission = state.missionClaimedOn === todayKey() ? 0 : 20;
  return 10 + Math.floor(minutes / 10) * 10 + mission;
}
function tick() {
  const min = elapsedMinutes();
  const mm = String(Math.floor(min)).padStart(2, "0");
  const ss = String(Math.floor((min % 1) * 60)).padStart(2, "0");
  $("#timer").textContent = mm + ":" + ss;
  $("#livePoints").textContent = pointsPreview(min) + " pts neste treino" + ($("#fastMode").checked ? " (modo teste)" : "");
}
$("#startBtn").addEventListener("click", () => {
  if (!checkin) { toast("Faça check-in num território primeiro."); return; }
  timer = { running: true, startedAt: Date.now(), elapsedSec: 0, interval: setInterval(tick, 250) };
  $("#startBtn").disabled = true; $("#finishBtn").disabled = false; tick();
});
$("#finishBtn").addEventListener("click", finishWorkout);
async function finishWorkout() {
  clearInterval(timer.interval); timer.running = false;
  const minutes = Math.max(1, Math.round(elapsedMinutes()));
  const t = territoryById(checkin.territoryId);
  const today = state.workouts.filter(w => w.date === todayKey());
  const usedToday = today.reduce((s, w) => s + w.points, 0);
  const usedTerritory = today.filter(w => w.territoryId === t.id).reduce((s, w) => s + w.points, 0);
  const missionPts = state.missionClaimedOn === todayKey() ? 0 : 20;
  let raw = 10 + Math.floor(minutes / 10) * 10 + missionPts;
  const capped = Math.max(0, Math.min(raw, 120 - usedTerritory, 200 - usedToday));
  const ownerBefore = ownerOf(t.id);
  state.influence[t.id][state.player.team] = (state.influence[t.id][state.player.team] || 0) + capped;
  // Conquista exige superar a dona por 30: se não superou, o dono visual continua o anterior
  // (a barra mostra os pontos; ownerOf usa o maior — ajustamos segurando a virada até +30)
  let conquered = false;
  const ownerAfter = ownerOf(t.id);
  if (ownerBefore !== state.player.team && ownerAfter === state.player.team) {
    const gap = state.influence[t.id][state.player.team] - (state.influence[t.id][ownerBefore] || 0);
    if (gap < 30) {
      // ainda não tomou: devolve a liderança visual reduzindo o excedente exibido via trava
      state.influence[t.id][state.player.team] = (state.influence[t.id][ownerBefore] || 0) + Math.max(0, gap - 1);
    } else conquered = true;
  }
  if (missionPts) state.missionClaimedOn = todayKey();
  state.player.points += capped;
  const workout = { date: todayKey(), territoryId: t.id, type: $("#workoutType").value, minutes, points: capped, checkinMode: checkin.mode, at: new Date().toISOString() };
  state.workouts.push(workout);
  saveState();
  await pushWorkoutToServer(workout);
  const team = teamById(state.player.team);
  $("#resultBox").innerHTML = `
    <div class="card result-hero">
      <div class="big-emoji">${conquered ? "🚩" : "💪"}</div>
      <h2>${conquered ? "Território conquistado!" : "Treino registrado!"}</h2>
      <p class="muted">${conquered
        ? `A equipe ${team.name} tomou ${t.name}!`
        : `Você fortaleceu a equipe ${team.name} em ${t.name}.`}</p>
      <div class="points-breakdown">
        <div><span>Check-in</span><strong>+10</strong></div>
        <div><span>Treino de ${minutes} min</span><strong>+${Math.floor(minutes / 10) * 10}</strong></div>
        <div><span>Missão do dia</span><strong>+${missionPts}</strong></div>
        ${capped < raw ? `<div><span>Teto diário aplicado</span><strong>${capped} pts</strong></div>` : ""}
        <div><span>Total ganho</span><strong style="color:var(--volt)">+${capped} pts</strong></div>
      </div>
      <p class="hint">${checkin.mode === "teste" ? "🧪 Check-in de teste — no jogo valendo, o GPS confirma a presença." : "✅ Check-in confirmado por GPS."}</p>
    </div>`;
  checkin = null;
  $("#startBtn").disabled = true; $("#finishBtn").disabled = true;
  $("#timer").textContent = "00:00"; $("#livePoints").textContent = "0 pts neste treino";
  $("#workoutWhere").textContent = "Faça check-in num território para começar.";
  go("result");
}

/* ---------- Missões / Ranking / Perfil ---------- */
function renderMissions() {
  const doneToday = state.missionClaimedOn === todayKey();
  const weekMinutes = state.workouts.reduce((s, w) => s + w.minutes, 0);
  const visited = new Set(state.workouts.map(w => w.territoryId)).size;
  const missions = [
    { icon: "🎯", title: "Missão do dia: treine uma vez", desc: "Qualquer território, qualquer treino.", reward: "+20 pts", pct: doneToday ? 100 : 0, done: doneToday },
    { icon: "⏱️", title: "150 minutos de treino", desc: `${Math.min(weekMinutes, 150)} de 150 minutos acumulados.`, reward: "Medalha", pct: Math.min(100, (weekMinutes / 150) * 100), done: weekMinutes >= 150 },
    { icon: "🧭", title: "Explorador de praças", desc: `Visite 3 territórios diferentes (${visited}/3).`, reward: "+25 pts", pct: Math.min(100, (visited / 3) * 100), done: visited >= 3 },
    { icon: "🛡️", title: "Defenda seu território", desc: "Treine num território da sua equipe ameaçado.", reward: "+15 pts", pct: 0, done: false },
    { icon: "😴", title: "Descanso também pontua", desc: "Um dia de descanso por semana gera o Escudo de Recuperação.", reward: "Escudo", pct: 0, done: false }
  ];
  $("#missionList").innerHTML = missions.map(m => `
    <div class="mission"><span class="icon">${m.done ? "✅" : m.icon}</span>
      <span style="flex:1"><strong>${m.title}</strong><small>${m.desc}</small>
      <span class="progress"><i style="width:${m.pct}%"></i></span></span>
      <span class="reward">${m.reward}</span></div>`).join("");
}
function renderRanking() {
  const teamStats = TEAMS.map(team => {
    const territories = TERRITORIES.filter(t => ownerOf(t.id) === team.id).length;
    const influence = TERRITORIES.reduce((s, t) => s + (state.influence[t.id][team.id] || 0), 0);
    return { team, territories, influence };
  }).sort((a, b) => b.territories - a.territories || b.influence - a.influence);
  $("#teamRanking").innerHTML = teamStats.map((s, i) => `
    <div class="rank-row"><span class="pos">${["🥇", "🥈", "🥉", "4º"][i]}</span>
      <span><strong><span class="dot" style="background:${s.team.color}"></span>${s.team.name}</strong>
      <small>${s.territories} território(s) · ${s.influence} pts de influência</small></span>
      <span class="score">${s.territories} 🚩</span></div>`).join("");
  const me = state.player;
  $("#playerRanking").innerHTML = `
    <div class="rank-row"><span class="pos">⭐</span>
      <span><strong>${me.nickname} (você)</strong><small>${teamById(me.team).name} · ${state.workouts.length} treino(s)</small></span>
      <span class="score">${me.points} pts</span></div>
    <p class="hint">${ONLINE
      ? "Modo online: novos jogadores entram no ranking conforme jogam (veja o README para a view de ranking)."
      : "Modo local: só você aparece aqui. Configure o Supabase (README) para o ranking entre amigos."}</p>`;
}
function renderProfile() {
  const me = state.player, team = teamById(me.team);
  const minutes = state.workouts.reduce((s, w) => s + w.minutes, 0);
  const visited = new Set(state.workouts.map(w => w.territoryId)).size;
  const level = 1 + Math.floor(me.points / 300);
  $("#profileBox").innerHTML = `
    <div class="card">
      <div class="profile-head">
        <div class="avatar" style="background:${team.color}">${team.emoji}</div>
        <div><strong style="font-size:20px">${me.nickname}</strong>
        <div class="muted">${team.name} · Nível ${level}</div></div>
      </div>
      <div class="stats">
        <div class="stat"><strong>${me.points}</strong><small>pontos</small></div>
        <div class="stat"><strong>${state.workouts.length}</strong><small>treinos</small></div>
        <div class="stat"><strong>${minutes}</strong><small>minutos</small></div>
        <div class="stat"><strong>${visited}/8</strong><small>territórios</small></div>
        <div class="stat"><strong>${TERRITORIES.filter(t => ownerOf(t.id) === me.team).length}</strong><small>da equipe</small></div>
        <div class="stat"><strong>${ONLINE ? "Online" : "Local"}</strong><small>modo</small></div>
      </div>
      ${state.workouts.length ? `<h3>Últimos treinos</h3>` + state.workouts.slice(-5).reverse().map(w =>
        `<div class="rank-row"><span class="pos">🏋️</span><span><strong>${territoryById(w.territoryId).name}</strong>
         <small>${w.type} · ${w.minutes} min · ${w.checkinMode === "gps" ? "GPS ✅" : "teste 🧪"}</small></span>
         <span class="score">+${w.points}</span></div>`).join("") : `<p class="hint">Nenhum treino ainda. Escolha um território no mapa e bora!</p>`}
    </div>`;
}
$("#resetBtn").addEventListener("click", () => {
  if (!confirm("Apagar jogador, pontos e treinos deste aparelho?")) return;
  localStorage.removeItem(LS_KEY); location.reload();
});

/* ---------- Navegação / PWA ---------- */
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", ev => {
  ev.preventDefault(); deferredInstall = ev; $("#installBtn").hidden = false;
});
$("#installBtn").addEventListener("click", async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $("#installBtn").hidden = true;
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(err => console.warn("SW:", err)));
}

/* ---------- Início ---------- */
(function init() {
  const badge = $("#modeBadge");
  badge.textContent = ONLINE ? "🟢 Online (Supabase)" : "Modo local";
  badge.classList.toggle("online", ONLINE);
  if (!ONLINE) $("#onboardingHint").textContent =
    "Modo local: dá para jogar e testar tudo neste aparelho. Para disputar com amigos no mesmo mapa, configure o Supabase gratuito (veja o README).";
  renderTeamChoices();
  if (state.player) enterApp();
  syncFromServer();
})();
