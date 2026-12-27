"""Upgrade the original CricketBuzz AI MVP in place. Run from any folder:
python apply_upgrade.py "D:\\Raju projects\\cricketbuzz-ai"
"""
from pathlib import Path
import sys
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path.cwd()
cricket=root/'server/cricket.js'; server=root/'server/index.js'; html=root/'public/index.html'; css=root/'public/styles.css'; app=root/'public/app.js'
for f in (cricket,server,html,css,app):
    if not f.is_file(): raise SystemExit(f'Missing {f}. Make sure this is the original CricketBuzz project root.')

def change(f, needle, replacement):
    s=f.read_text(encoding='utf-8')
    if replacement in s: return
    if needle not in s: raise SystemExit(f'Could not find expected marker in {f}; no changes made to this file.')
    f.write_text(s.replace(needle,replacement,1),encoding='utf-8')

# Derived solely from recorded match events. Never invent named players or performance stats.
analytics='''
function analytics(m) {
  const runRate = s => s.balls ? +(s.runs * 6 / s.balls).toFixed(2) : 0;
  const oversText = balls => `${Math.floor(balls/6)}.${balls % 6}`;
  const innings = m.scores.map((s,i) => ({
    team: m.teams[i], runs:s.runs, wickets:s.wickets, balls:s.balls,
    overs:oversText(s.balls), runRate:runRate(s),
    boundaries:m.timeline.filter(e=>e.innings===i+1 && (e.action==='4'||e.action==='6')).length,
    fours:m.timeline.filter(e=>e.innings===i+1 && e.action==='4').length,
    sixes:m.timeline.filter(e=>e.innings===i+1 && e.action==='6').length,
    dotBalls:m.timeline.filter(e=>e.innings===i+1 && e.action==='0').length
  }));
  const target=m.innings===1 || m.status==='finished' ? m.scores[0].runs+1 : null;
  const remaining=Math.max(0,m.overs*6-m.scores[1].balls);
  const needed=target===null ? null : Math.max(0,target-m.scores[1].runs);
  const requiredRate=target===null || remaining===0 ? null : +(needed*6/remaining).toFixed(2);
  const points=[]; const running=[0,0]; const balls=[0,0];
  for(const e of m.timeline){
    const i=e.innings-1;
    if(i<0||i>1) continue;
    running[i]+=e.runs;
    if(!e.extra)balls[i]++;
    points.push({innings:e.innings,ball:balls[i],runs:running[i],over:oversText(balls[i])});
  }
  return {innings,target,remaining,needed,requiredRate,points};
}
function leaderboard(matches) {
  const byUser=new Map();
  for(const m of matches){
    if(m.status!=='finished'||m.players.length!==2)continue;
    m.players.forEach((id,i)=>{
      const row=byUser.get(id)||{userId:id,matches:0,wins:0,losses:0,ties:0,teamRuns:0};
      row.matches++;row.teamRuns+=m.scores[i].runs;
      if(m.winner==='Tie')row.ties++;
      else if(m.winner===m.teams[i])row.wins++;
      else row.losses++;
      byUser.set(id,row);
    });
  }
  return [...byUser.values()].sort((a,b)=>b.wins-a.wins||b.teamRuns-a.teamRuns).slice(0,20);
}
'''
change(cricket,'module.exports={id,newMatch,chooseAction,commentary,prediction,insight,publicMatch};',analytics+'\nmodule.exports={id,newMatch,chooseAction,commentary,prediction,insight,publicMatch,analytics,leaderboard};')
change(server,"const {id,newMatch,chooseAction,commentary,insight,publicMatch}=require('./cricket');","const {id,newMatch,chooseAction,commentary,insight,publicMatch,analytics,leaderboard}=require('./cricket');")
newroutes='''app.get('/api/matches/:id/analytics',wrap((req,res)=>res.json(analytics(match(req)))));
app.get('/api/leaderboard',wrap((req,res)=>res.json(leaderboard(state.matches).map(row=>({...row,name:state.users.find(u=>u.id===row.userId)?.name||'Player'})))));
app.get('/api/history',wrap((req,res)=>res.json(state.matches.filter(m=>m.status==='finished').reverse().map(m=>({id:m.id,title:m.title,winner:m.winner,scores:m.scores,createdAt:m.createdAt})))));
'''
change(server,"app.get('/api/health'",newroutes+"app.get('/api/health'")
widget='''<section class="section" id="extras"><div class="section-head"><div><span class="kicker">CRICKET INTELLIGENCE</span><h2>Stats &amp; match history</h2></div></div><div class="upgrade-grid"><div class="panel"><h3>🏆 Leaderboard</h3><div id="leaderboard" class="upgrade-data">Complete matches to see rankings.</div></div><div class="panel"><h3>📜 Completed matches</h3><div id="history" class="upgrade-data">No completed matches yet.</div></div></div></section>
'''
change(html,'</main>',widget+'</main>')
change(html,'<div id="prediction" class="prediction"></div>','<div id="prediction" class="prediction"></div><div id="matchAnalytics" class="upgrade-data">Run rate and chase analytics appear here.</div><div id="winGraph" class="win-graph" aria-label="Indicative chase chance"><div id="winFill"></div></div><small id="winLabel" class="muted">Graph appears during chase.</small>')
cssadd='''
/* CricketBuzz upgrade: statistics, leaderboard and win bar */
.upgrade-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}.upgrade-data{font-size:13px;line-height:1.8;margin:12px 0}.upgrade-row{padding:8px 0;border-bottom:1px solid #e5eaf1}.win-graph{height:13px;background:#e4eaf5;border-radius:20px;overflow:hidden;margin:12px 0 5px}.win-graph>div{height:100%;width:0;background:linear-gradient(90deg,#fd7748,#35b879);transition:width .35s}@media(max-width:760px){.upgrade-grid{grid-template-columns:1fr}}
'''
if '/* CricketBuzz upgrade:' not in css.read_text(encoding='utf-8'):
    with css.open('a',encoding='utf-8') as f:f.write(cssadd)
js='''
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
'''
(root/'public/upgrade.js').write_text(js,encoding='utf-8')
change(html,'</body>','<script src="upgrade.js"></script></body>')
print('Upgrade applied successfully to',root)
