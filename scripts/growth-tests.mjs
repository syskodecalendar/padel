import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
// Generating a client is offline and never migrates/connects to a database.
const env={...process.env,DATABASE_URL:process.env.GROWTH_TEST_DATABASE_URL||process.env.DATABASE_URL||'postgresql://test@127.0.0.1:1/padel_club_local'};
for(const args of [
  [path.join(root,'node_modules/prisma/build/index.js'),'generate','--schema','apps/api/prisma/schema.prisma'],
  ['--test','apps/api/test/growth-engine.test.js','apps/api/test/tournament-bracket.test.js','apps/api/test/growth.integration.test.js']
]){
  const result=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}
