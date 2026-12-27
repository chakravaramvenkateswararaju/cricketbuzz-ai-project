const express = require('express'), http = require('http'), path = require('path');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const {WebSocketServer,WebSocket}=require('ws');
const {state,persist}=require('./store');
const {id,newMatch,chooseAction,commentary,insight,publicMatch,analytics,leaderboard}=require('./cricket');
const app=express(); const server=http.createServer(app); const wss=new WebSocketServer({server,path:'/ws'});
const secret=process.env.JWT_SECRET||'dev-only-replace-with-real-secret';
if(!process.env.JWT_SECRET) console.warn('WARNING: Set JWT_SECRET for production.');
app.use(express.json({limit:'20kb'})); app.use(express.static(path.join(__dirname,'../public')));
const wrap=fn=>(req,res)=>Promise.resolve(fn(req,res)).catch(e=>res.status(e.status||400).json({error:e.message||'Request failed'}));
function authenticate(req,res,next) {try {const token=(req.headers.authorization||'').replace(/^Bearer /,''); req.user=jwt.verify(token,secret);next();}catch(_) {res.status(401).json({error:'Sign in required'});}}
function admin(req,m) {if(m.hostId!==req.user.id) throw Error('Host access required');}
function match(req) {const m=state.matches.find(x=>x.id===req.params.id);if(!m){const e=Error('Match not found');e.status=404;throw e;}return m;}
function publish(m) {const value=JSON.stringify({type:'match',match:publicMatch(m,state.users)});for(const c of wss.clients) if(c.readyState===WebSocket.OPEN && c.matchId===m.id) c.send(value);}
app.post('/api/auth/signup',wrap(async(req,res)=>{const name=String(req.body.name||'').trim().slice(0,60),email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||'');if(!name||!/^\S+@\S+\.\S+$/.test(email)||password.length<8)throw Error('Name, valid email and password (8+ characters) required');if(state.users.some(x=>x.email===email))throw Error('Email already registered');const user={id:id(),name,email,passwordHash:await bcrypt.hash(password,10),role:state.users.length===0?'admin':'user'};state.users.push(user);persist();res.status(201).json({token:jwt.sign({id:user.id,name:user.name,role:user.role},secret,{expiresIn:'7d'}),user:{id:user.id,name:user.name,role:user.role}});}));
app.post('/api/auth/signin',wrap(async(req,res)=>{const user=state.users.find(x=>x.email===String(req.body.email||'').trim().toLowerCase());if(!user||!await bcrypt.compare(String(req.body.password||''),user.passwordHash)){const e=Error('Incorrect email or password');e.status=401;throw e;}res.json({token:jwt.sign({id:user.id,name:user.name,role:user.role},secret,{expiresIn:'7d'}),user:{id:user.id,name:user.name,role:user.role}});}));
app.get('/api/me',authenticate,wrap((req,res)=>res.json(req.user)));
app.get('/api/matches',wrap((req,res)=>res.json(state.matches.map(x=>publicMatch(x,state.users)).reverse())));
app.post('/api/matches',authenticate,wrap((req,res)=>{const m=newMatch(req.user,req.body);state.matches.push(m);persist();res.status(201).json(publicMatch(m,state.users));}));
app.get('/api/matches/:id',wrap((req,res)=>res.json(publicMatch(match(req),state.users))));
app.post('/api/matches/:id/join',authenticate,wrap((req,res)=>{const m=match(req);if(m.status!=='lobby')throw Error('Match already started');if(!m.players.includes(req.user.id)){if(m.players.length>=2)throw Error('Match is full');m.players.push(req.user.id);persist();publish(m);}res.json(publicMatch(m,state.users));}));
app.post('/api/matches/:id/start',authenticate,wrap((req,res)=>{const m=match(req);admin(req,m);if(m.status!=='lobby'||m.players.length!==2)throw Error('Two players must join before starting');m.status='live';persist();publish(m);res.json(publicMatch(m,state.users));}));
app.post('/api/matches/:id/ball',authenticate,wrap((req,res)=>{const m=match(req);const {event}=chooseAction(m,req.user.id,String(req.body.action||''),req.body.runs);m.commentary.push(commentary(m,event));persist();publish(m);res.json({event,match:publicMatch(m,state.users)});}));
app.get('/api/matches/:id/commentary',wrap((req,res)=>res.json(match(req).commentary)));
app.post('/api/matches/:id/ai',authenticate,wrap((req,res)=>{const m=match(req);const question=String(req.body.question||'summary').slice(0,180);res.json({answer:insight(m,question),groundedIn:m.timeline.slice(-5).map(e=>e.id),model:'deterministic match analyst'});}));
app.get('/api/matches/:id/timeline',authenticate,wrap((req,res)=>{const m=match(req);if(req.user.role!=='admin'&&m.hostId!==req.user.id)throw Error('Admin or host access required');res.json(m.timeline);}));
app.get('/api/matches/:id/analytics',wrap((req,res)=>res.json(analytics(match(req)))));
app.get('/api/leaderboard',wrap((req,res)=>res.json(leaderboard(state.matches).map(row=>({...row,name:state.users.find(u=>u.id===row.userId)?.name||'Player'})))));
app.get('/api/history',wrap((req,res)=>res.json(state.matches.filter(m=>m.status==='finished').reverse().map(m=>({id:m.id,title:m.title,winner:m.winner,scores:m.scores,createdAt:m.createdAt})))));
app.get('/api/health',(_req,res)=>res.json({ok:true}));
wss.on('connection',(socket,req)=>{const url=new URL(req.url,'http://localhost');const m=state.matches.find(x=>x.id===url.searchParams.get('match'));if(!m){socket.close(1008,'Unknown match');return;}socket.matchId=m.id;socket.send(JSON.stringify({type:'match',match:publicMatch(m,state.users)}));});
app.use((_req,res)=>res.status(404).json({error:'Route not found'}));
const port=Number(process.env.PORT)||3000;
if(require.main===module)server.listen(port,()=>console.log(`CricketBuzz AI running at http://localhost:${port}`));
module.exports={app,server};
