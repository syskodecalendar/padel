import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const requireAdmin=createRequire(new URL('../../Admin Panel/package.json',import.meta.url));
const ts=requireAdmin('typescript');

const source=readFileSync(new URL('../../Admin Panel/src/pages/growth/bracketLayout.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {bracketLayout,cardWidth,cardHeight}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
function fixtures(size){const result=[];for(let round=1,count=size/2;count>=1;round++,count/=2)for(let position=0;position<count;position++)result.push({id:`${round}:${position}`,stage:'KNOCKOUT',round,position,nextSlot:position%2?'B':'A',nextMatchId:count>1?`${round+1}:${Math.floor(position/2)}`:null});return result;}
test('bracket cards never overlap; all feeders connect to the real destination for 2–128 teams',()=>{
  for(const size of [2,4,8,16,32,64,128]){
    const matches=fixtures(size),graph=bracketLayout(matches);
    assert.equal(graph.nodes.length,size-1);assert.equal(graph.edges.length,size-2);
    for(const node of graph.nodes){assert.ok(node.x>=0&&node.y>=0&&node.x+cardWidth<=graph.width&&node.y+cardHeight<=graph.height);for(const other of graph.nodes.filter(n=>n.match.id!==node.match.id&&n.x===node.x))assert.ok(Math.abs(node.y-other.y)>=cardHeight);}
    for(const edge of graph.edges){assert.equal(edge.from.nextMatchId,edge.to.id);assert.ok(!edge.path.includes('NaN'));}
    const final=graph.nodes.find(n=>!n.match.nextMatchId),first=graph.nodes.filter(n=>n.match.round===1);assert.equal(final.y,(first[0].y+first[first.length-1].y)/2);
  }
});
test('group fixtures produce no fake knockout graph and unresolved feeders remain connected',()=>{
  assert.equal(bracketLayout([{stage:'GROUP',round:1,position:0}]).nodes.length,0);
  const graph=bracketLayout(fixtures(8).reverse());assert.equal(graph.edges.length,6);assert.equal(graph.nodes[0].match.id,'1:0');
});

test('bracket renders real scores, unresolved feeders, byes and group fixtures without inventing winners',async()=>{
  const {build}=requireAdmin('esbuild');
  const file=fileURLToPath(new URL('../../Admin Panel/src/pages/growth/TournamentBracket.tsx',import.meta.url));
  const bundled=await build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,loader:{'.css':'empty'},define:{'import.meta.env':'{}'},jsx:'automatic',external:['react','react/jsx-runtime']});
  const compiled=new Module(file);compiled.filename=file;compiled.paths=Module._nodeModulePaths(path.dirname(file));compiled._compile(bundled.outputFiles[0].text,file);
  const {TournamentBracket,GroupStandings}=compiled.exports;
  const React=requireAdmin('react'),{renderToStaticMarkup}=requireAdmin('react-dom/server');
  const entries=[1,2,3].map(n=>({id:`team-${n}`,teamName:`Team ${n}`,status:'CONFIRMED',roster:[{level:3},{level:4}],seed:n}));
  const matches=fixtures(4).map(m=>({...m,teamAId:null,teamBId:null,winnerId:null,status:'PENDING',outcome:null,score:[],startsAt:null}));
  Object.assign(matches[0],{teamAId:'team-1',teamBId:'team-2',winnerId:'team-1',status:'COMPLETED',outcome:'PLAYED',score:[[6,4],[6,3]]});
  Object.assign(matches[1],{teamAId:'team-3',winnerId:'team-3',status:'COMPLETED',outcome:'BYE'});
  Object.assign(matches[2],{teamAId:'team-1',teamBId:'team-3'});
  const category={name:'Club doubles',format:'KNOCKOUT',entries,matches,drawPublishedAt:null,standings:[]};
  const render=c=>renderToStaticMarkup(React.createElement(TournamentBracket,{category:c,courts:[],onSchedule:()=>{},onScore:()=>{},busy:false}));
  const html=render(category);assert.match(html,/Road to the trophy/);assert.match(html,/Automatic advancement/);assert.match(html,/The title awaits/);assert.match(html,/Average club level/);assert.match(html,/6<\/span>/);assert.match(html,/Semi-finals/);
  matches[0].status='PENDING';matches[0].winnerId=null;matches[2].teamAId=null;
  assert.match(render(category),/Winner of R1/);
  const league={...category,format:'ROUND_ROBIN',matches:[{...matches[0],stage:'GROUP',group:'League'}]};
  assert.match(render(league),/League fixtures/);assert.ok(!render(league).includes('Road to the trophy'));
  const groups=renderToStaticMarkup(React.createElement(GroupStandings,{category:{...league,standings:[{group:'League',rows:[{entryId:'team-1',teamName:'Team 1',position:1,played:1,wins:1,losses:0,setDifference:2,gameDifference:5,tablePoints:2}]}]}}));
  assert.match(groups,/Table rules &amp; fixtures/);assert.match(groups,/Team 1 vs Team 2/);
});


test('initial tournament form exposes playing format, level eligibility, fees and prizes together',async()=>{
  const {build}=requireAdmin('esbuild');
  const file=fileURLToPath(new URL('../../Admin Panel/src/pages/growth/TournamentSetupDialog.tsx',import.meta.url));
  const bundled=await build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,loader:{'.css':'empty'},define:{'import.meta.env':'{}'},jsx:'automatic',external:['react','react/jsx-runtime']});
  const compiled=new Module(file);compiled.filename=file;compiled.paths=Module._nodeModulePaths(path.dirname(file));compiled._compile(bundled.outputFiles[0].text,file);
  const React=requireAdmin('react'),{renderToStaticMarkup}=requireAdmin('react-dom/server');
  const html=renderToStaticMarkup(React.createElement(compiled.exports.TournamentSetupDialog,{createEvent:true,rulesLocked:true,eventFields:[{key:'title',label:'Tournament title',required:true},{key:'rules',label:'Tournament rules',type:'textarea',required:true}],categoryFields:[{key:'format',label:'Tournament format',type:'select',options:[{value:'KNOCKOUT',label:'Knockout'},{value:'ROUND_ROBIN',label:'Round robin'},{value:'GROUP_KNOCKOUT',label:'Groups + knockout'}]}],initialEvent:{title:''},busy:false,onClose:()=>{},onSave:async()=>true}));
  for(const text of ['Create tournament','Singles','Doubles','Knockout','Round robin','Groups + knockout','Free entry','BHD only','Loyalty points only','Points + BHD','Letter categories','Tournament prizes','Create tournament &amp; first category'])assert.ok(html.includes(text),`Creation form missing ${text}`);
  assert.match(html,/Each player pays their own BHD and points share/);assert.ok(!html.match(/<textarea[^>]*>/)?.[0].includes('disabled'),'Starting a new event from a published event page must not lock new rules');
});

async function loadGrowthComponent(filename){
  const {build}=requireAdmin('esbuild'),file=fileURLToPath(new URL(`../../Admin Panel/src/pages/growth/${filename}`,import.meta.url));
  const bundled=await build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,loader:{'.css':'empty'},define:{'import.meta.env':'{}'},jsx:'automatic',external:['react','react/jsx-runtime']});
  const compiled=new Module(file);compiled.filename=file;compiled.paths=Module._nodeModulePaths(path.dirname(file));compiled._compile(bundled.outputFiles[0].text,file);return compiled.exports;
}
test('editing tournament keeps fee controls available after entry while locking playing structure',async()=>{
  const {TournamentSetupDialog}=await loadGrowthComponent('TournamentSetupDialog.tsx'),React=requireAdmin('react'),{renderToStaticMarkup}=requireAdmin('react-dom/server');
  const category={id:'cat',name:'Open',format:'KNOCKOUT',playType:'DOUBLES',capacity:8,entryMode:'MIXED',entryFeeFils:10000,entryPoints:200,scoreRules:{bestOf:3,gamesPerSet:6},entries:[{id:'entry'}],matches:[],allowedLevelCodes:[],prizeDefinitions:[],version:1};
  const html=renderToStaticMarkup(React.createElement(TournamentSetupDialog,{createEvent:false,editingEvent:true,category,eventFields:[{key:'title',label:'Tournament title',required:true}],categoryFields:[{key:'format',label:'Format',type:'select',options:[{value:'KNOCKOUT',label:'Knockout'}]}],initialEvent:{title:'Existing event'},busy:false,onClose:()=>{},onSave:async()=>true}));
  assert.match(html,/Edit tournament &amp; category/);assert.match(html,/Existing player fee shares and receipts stay unchanged/);assert.match(html,/Save tournament &amp; category/);
  const fee=html.match(/<input[^>]*value="10"[^>]*>/)?.[0];assert.ok(fee);assert.ok(!fee.includes('disabled'));assert.match(html,/<select[^>]*disabled/);
});
test('manual generated-draw editor prefills opponents and requires a change reason',async()=>{
  const {DrawSetup}=await loadGrowthComponent('DrawSetup.tsx'),React=requireAdmin('react'),{renderToStaticMarkup}=requireAdmin('react-dom/server');
  const entries=[1,2,3,4].map(n=>({id:`team-${n}`,teamName:`Team ${n}`,status:'CONFIRMED',roster:[{level:3},{level:4}]}));
  const matches=fixtures(4).map(m=>({...m,teamAId:m.round===1?`team-${m.position*2+1}`:null,teamBId:m.round===1?`team-${m.position*2+2}`:null}));
  const html=renderToStaticMarkup(React.createElement(DrawSetup,{category:{name:'Open',format:'KNOCKOUT',entries,matches,groupCount:2,version:1},editing:true,busy:false,onClose:()=>{},onSave:async()=>true}));
  assert.match(html,/Edit generated draw/);assert.match(html,/Reason for draw change/);assert.match(html,/Save draw changes/);assert.match(html,/clears their court schedules/);assert.match(html,/<option value="team-1" selected/);
});
test('draw-edit scope protects played group results while leaving unplayed qualifier knockout editable',async()=>{
  const code=ts.transpileModule(readFileSync(new URL('../../Admin Panel/src/pages/growth/tournamentOptions.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
  const{drawEditState}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  const matches=[{id:'group',stage:'GROUP',status:'COMPLETED',outcome:'PLAYED'},{id:'semi',stage:'KNOCKOUT',status:'PENDING',round:1,teamAId:'a',teamBId:'b'}],category={format:'GROUP_KNOCKOUT',matches,entries:[{id:'a'},{id:'b'},{id:'c'}]};
  const state=drawEditState(category);assert.equal(state.scope,'KNOCKOUT');assert.equal(state.reason,'');assert.equal(state.category.matches.length,1);assert.equal(state.category.entries.length,2);
  assert.match(drawEditState({...category,winnersPublishedAt:new Date().toISOString()}).reason,/Winners are published/);
  assert.match(drawEditState({...category,matches:[{...matches[1],status:'COMPLETED',outcome:'PLAYED'}]}).reason,/approved results/);
});
