const crypto = require('crypto');
const id = () => crypto.randomUUID();
const oversText = balls => `${Math.floor(balls/6)}.${balls%6}`;
function newMatch(host, body) {
  const overs = Number(body.overs ?? 2);
  if (!Number.isInteger(overs) || overs < 1 || overs > 20) throw Error('Overs must be 1 to 20');
  const teamA = String(body.teamA || 'Thunder Strikers').trim().slice(0,35);
  const teamB = String(body.teamB || 'Royal Chargers').trim().slice(0,35);
  if (!teamA || !teamB || teamA === teamB) throw Error('Enter two distinct team names');
  return {id:id(), hostId:host.id, title:`${teamA} vs ${teamB}`, teams:[teamA,teamB], players:[host.id], overs, status:'lobby', innings:0, scores:[{runs:0,wickets:0,balls:0},{runs:0,wickets:0,balls:0}], timeline:[], commentary:[], createdAt:new Date().toISOString(), winner:null};
}
function battingIndex(match) { return match.innings === 0 ? 0 : 1; }
function legalBallCount(m) { return m.scores[battingIndex(m)].balls; }
function standings(m) { return m.scores.map((s,i)=>({team:m.teams[i], ...s, overs:oversText(s.balls)})); }
function chooseAction(m, actor, action, optionalRuns) {
  if(m.status !== 'live') throw Error('Match is not live');
  if(!m.players.includes(actor)) throw Error('Join the match first');
  // Only the batting-side controller may record a ball.
  if(m.players[battingIndex(m)] !== actor) throw Error('Only the batting team can submit this ball');
  const b = battingIndex(m), score = m.scores[b];
  const allowed = ['0','1','2','3','4','6','W','wide','noball'];
  if(!allowed.includes(action)) throw Error('Invalid ball action');
  const extras = action === 'wide' || action === 'noball';
  const w = action === 'W';
  const runs = extras ? 1 : w ? 0 : Number(action);
  if(optionalRuns !== undefined && optionalRuns !== null) throw Error('Extra runs are not supported; choose a fixed ball outcome');
  const previous = {runs:score.runs,wickets:score.wickets,balls:score.balls};
  score.runs += runs; if(w) score.wickets++; if(!extras) score.balls++;
  const event = {id:id(), innings:m.innings+1, team:m.teams[b], action, runs, wicket:w, extra:extras? action:null, over:oversText(score.balls), timestamp:new Date().toISOString(), score:`${score.runs}/${score.wickets}`};
  m.timeline.push(event);
  const wonChase = m.innings === 1 && score.runs > m.scores[0].runs;
  const inningsDone = score.balls >= m.overs*6 || score.wickets >= 10 || wonChase;
  if(inningsDone) {
    if(m.innings === 0) {m.innings=1; event.transition='innings';}
    else {m.status='finished'; m.winner=m.scores[0].runs === m.scores[1].runs ? 'Tie' : m.teams[m.scores[0].runs > m.scores[1].runs ? 0 : 1]; event.transition='finished';}
  }
  return {event, previous};
}
function prediction(m) {
  if(m.status==='finished') return {text: m.winner==='Tie'?'Match tied':`${m.winner} won`, confidence:100};
  if(m.status!=='live') return {text:'Prediction begins when the match starts.',confidence:null};
  const a=m.scores[0], b=m.scores[1];
  if(m.innings===0) {
    const projected=Math.round(a.runs/Math.max(1,a.balls)*m.overs*6);
    return {text:`${m.teams[0]} projected around ${projected} runs at the current rate.`,confidence:null};
  }
  const remaining=m.overs*6-b.balls, needed=a.runs+1-b.runs;
  const requiredRate=remaining>0 ? (needed*6/remaining):999;
  const currentRate=b.balls ? b.runs*6/b.balls : 0;
  const rating=Math.max(5,Math.min(95,Math.round(50+(currentRate-requiredRate)*7+(10-b.wickets)*2)));
  return {text:`${m.teams[1]} need ${Math.max(0,needed)} from ${remaining} legal balls. Required rate ${requiredRate.toFixed(1)}. Indicative chase chance ${rating}%.`,confidence:rating};
}
function commentary(m,e) {
  let text;
  if(e.wicket) text=`WICKET! ${e.team} lose a batter at ${e.score}.`;
  else if(e.extra) text=`${e.extra==='wide'?'Wide ball':'No-ball'}! One extra to ${e.team}. Score ${e.score}.`;
  else if(e.runs===6) text=`SIX! ${e.team} launch it over the rope. ${e.score}.`;
  else if(e.runs===4) text=`FOUR! Crisp boundary for ${e.team}. ${e.score}.`;
  else if(e.runs===0) text=`Dot ball. The pressure builds on ${e.team}. ${e.score}.`;
  else text=`${e.runs} run${e.runs===1?'':'s'} added by ${e.team}. ${e.score}.`;
  if(e.transition==='innings') text+= ` Innings break. Target: ${m.scores[0].runs+1}.`;
  if(e.transition==='finished') text+= ` Match over: ${m.winner==='Tie'?'a tie':m.winner+' win'}!`;
  return {id:id(),eventId:e.id,text,createdAt:e.timestamp,source:'match-event'};
}
function insight(m, question) {
  const q=(question||'summary').toLowerCase(); const a=m.scores[0], b=m.scores[1];
  if(q.includes('last') || q.includes('recent')) {
    return m.timeline.length ? m.timeline.slice(-5).map(e=>`${e.team}: ${e.action} (${e.score})`).join('; ') : 'No balls recorded yet.';
  }
  if(q.includes('predict')||q.includes('win')||q.includes('chance')) return prediction(m).text;
  if(q.includes('target')||q.includes('need')) return m.innings===1 ? `${m.teams[1]} need ${Math.max(0,a.runs+1-b.runs)} from ${Math.max(0,m.overs*6-b.balls)} legal balls.` : 'A chase target will be set after the first innings.';
  return `${m.teams[0]} ${a.runs}/${a.wickets} (${oversText(a.balls)} ov); ${m.teams[1]} ${b.runs}/${b.wickets} (${oversText(b.balls)} ov). ${prediction(m).text}`;
}
function publicMatch(m, users) {return {...m, players:m.players.map(id=>({id,name:users.find(u=>u.id===id)?.name||'Player'})), scores:standings(m), prediction:prediction(m), timeline:m.timeline.slice(-40), commentary:m.commentary.slice(-40)};}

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

module.exports={id,newMatch,chooseAction,commentary,prediction,insight,publicMatch,analytics,leaderboard};
