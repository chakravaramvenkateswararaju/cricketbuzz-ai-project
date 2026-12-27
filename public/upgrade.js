
// CricketBuzz analytics upgrade, loaded after the original app script.
(()=>{
 const $=s=>document.querySelector(s);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&quot;'}[c]));
 async function get(p){const r=await fetch('/api'+p);if(!r.ok)throw Error('API '+r.status);return r.json()}
 async function loadOverview(){
  try{
   const [leaders,history]=await Promise.all([get('/leaderboard'),get('/history')]);
   $('#leaderboard').innerHTML=leaders.length?leaders.map((p,i)=>`<div class="upgrade-row">${i+1}. <b>${esc(p.name)}</b> · ${p.wins} wins / ${p.matches} matches · ${p.teamRuns} team runs</div>`).join(''):'No completed matches yet.';
   $('#history').innerHTML=history.length?history.slice(0,12).map(m=>`<div class="upgrade-row"><b>${esc(m.title)}</b><br>Winner: ${esc(m.winner)}</div>`).join(''):'No completed matches yet.';
  }catch(e){$('#leaderboard').textContent='Stats temporarily unavailable.'}
 }
 async function loadActive(){
  const title=$('#matchTitle')?.textContent;
  if(!title||$('#live')?.classList.contains('hidden'))return;
  try{
   const matches=await get('/matches');const m=matches.find(m=>m.title===title);
   if(!m)return;
   const a=await get('/matches/'+encodeURIComponent(m.id)+'/analytics');
   $('#matchAnalytics').innerHTML=a.innings.map(i=>`<div class="upgrade-row">${esc(i.team)}: RR <b>${i.runRate}</b> · 4s: ${i.fours} · 6s: ${i.sixes} · Dots: ${i.dotBalls}</div>`).join('')+(a.target!==null?`<div class="upgrade-row">Need ${a.needed} from ${a.remaining} balls · Required RR: ${a.requiredRate??'N/A'}</div>`:'');
   const chance=m.prediction?.confidence;
   $('#winFill').style.width=m.innings===1&&m.status==='live'&&Number.isFinite(chance)?chance+'%':'0%';
   $('#winLabel').textContent=m.innings===1&&m.status==='live'&&Number.isFinite(chance)?`Indicative chase chance: ${chance}% (heuristic, not calibrated)`:'Chase probability shown during second innings.';
  }catch(e){/* Original match centre remains usable if analytics fail. */}
 }
 loadOverview();loadActive();setInterval(()=>{if(!document.hidden){loadOverview();loadActive()}},5000);
})();
