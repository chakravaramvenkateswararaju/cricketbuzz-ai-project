const test=require('node:test'),assert=require('node:assert/strict');
const {newMatch,chooseAction,commentary,insight}=require('./cricket');
function setup(){const m=newMatch({id:'one'}, {teamA:'A',teamB:'B',overs:1});m.players.push('two');m.status='live';return m;}
test('legal deliveries and wides counted correctly',()=>{const m=setup();chooseAction(m,'one','wide');assert.equal(m.scores[0].runs,1);assert.equal(m.scores[0].balls,0);chooseAction(m,'one','4');assert.equal(m.scores[0].runs,5);assert.equal(m.scores[0].balls,1)});
test('only active innings owner can score',()=>{const m=setup();assert.throws(()=>chooseAction(m,'two','1'),/batting team/)});
test('innings switch and chase ends',()=>{const m=setup();for(let i=0;i<6;i++)chooseAction(m,'one','1');assert.equal(m.innings,1);for(let i=0;i<2;i++)chooseAction(m,'two','4');assert.equal(m.status,'finished');assert.equal(m.winner,'B')});
test('generated commentary grounded in event',()=>{const m=setup();const {event}=chooseAction(m,'one','6');assert.match(commentary(m,event).text,/6\/0/);assert.match(insight(m,'recent'),/6\/0/)});
