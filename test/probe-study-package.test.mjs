import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const packager=fileURLToPath(new URL('../studies/probe-sets/package.mjs',import.meta.url));
test('standalone probe study archive is reproducible and runs isolated native tests',()=>{
  const dir=mkdtempSync(join(tmpdir(),'probe-study-'));
  try{
    const one=join(dir,'one.tar'),two=join(dir,'two.tar'),third=join(dir,'third.tar'),isolated=join(dir,'isolated');
    const hash=execFileSync(process.execPath,[packager,one],{encoding:'utf8'}).trim();
    assert.equal(hash,createHash('sha256').update(readFileSync(one)).digest('hex'));
    assert.equal(execFileSync(process.execPath,[packager,two],{encoding:'utf8'}).trim(),hash);
    assert.deepEqual(readFileSync(one),readFileSync(two));
    mkdirSync(isolated);
    execFileSync('tar',['-xf',one,'-C',isolated]);
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    const run=execFileSync(process.execPath,['--test','test/probe-study.test.mjs','test/probe-study-certificate.test.mjs','test/probe-study-cli.test.mjs','test/robust-probe-study.test.mjs','test/robust-probe-certificate.test.mjs','test/robust-probe-cli.test.mjs','test/robust-probe-replay.test.mjs'],{cwd:isolated,env,encoding:'utf8',timeout:20000});
    assert.match(run,/pass 22/);
    assert.match(run,/full bounded 16-answer 20-probe robustness curve/);
    assert.match(run,/robust CLI cleanly distinguishes/);
    assert.match(run,/local certified design replays/);
    const rebuilt=execFileSync(process.execPath,['studies/probe-sets/package.mjs',third],{cwd:isolated,encoding:'utf8'}).trim();
    assert.equal(rebuilt,hash);
    assert.deepEqual(readFileSync(one),readFileSync(third));
  }finally{rmSync(dir,{force:true,recursive:true});}
});
