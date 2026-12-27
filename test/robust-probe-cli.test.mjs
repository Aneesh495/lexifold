import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../studies/probe-sets/cli.mjs',import.meta.url));
const input={answers:['aaa','bbb'],probes:['aaa','aba','bbb']};
const call=(...args)=>{
  const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});
  assert.equal(r.error,undefined);
  return {status:r.status,value:r.stdout?JSON.parse(r.stdout):null};
};
test('robust CLI reports exact minimum and detached replay for missing fictional observations',()=>{
  const min=call('robust-minimum',JSON.stringify(input),'1');
  assert.equal(min.status,0);
  assert.deepEqual(min.value.witness,['aaa','aba']);
  assert.equal(min.value.size,2);
  const cert=call('robust-certificate',JSON.stringify(input),'1');
  assert.equal(cert.status,0);
  const verified=call('robust-verify',JSON.stringify(cert.value.certificate));
  assert.equal(verified.status,0);
  assert.equal(verified.value.status,'verified');
  const bad=structuredClone(cert.value.certificate);
  bad.claim.witness=['aaa','bbb'];
  assert.equal(call('robust-verify',JSON.stringify(bad)).status,2);
});
test('robust CLI cleanly distinguishes impossible, unknown and invalid',()=>{
  const impossible=call('robust-certificate',JSON.stringify(input),'3');
  assert.equal(impossible.status,0);
  assert.equal(impossible.value.certificate.claim.kind,'impossible');
  assert.equal(call('robust-verify',JSON.stringify(impossible.value.certificate)).value.status,'verified');
  const unknown=call('--budget','0','robust-minimum',JSON.stringify(input),'1');
  assert.equal(unknown.status,3);
  assert.equal(unknown.value.status,'unknown');
  assert.equal(call('robust-minimum',JSON.stringify(input),'4').status,2);
  assert.equal(call('robust-minimum',JSON.stringify(input),'01').status,2);
  assert.equal(call('robust-minimum',JSON.stringify(input)).status,2);
  assert.equal(call('robust-verify',JSON.stringify(impossible.value.certificate),'1').status,2);
  assert.equal(call('--budget','0','robust-verify',JSON.stringify(impossible.value.certificate)).status,3);
});

test('robust CLI replays a certified local observation set',()=>{
  const c=call('robust-certificate',JSON.stringify(input),'1').value.certificate;
  const replay=call('robust-replay',JSON.stringify(c),JSON.stringify([['aaa',26]]));
  assert.equal(replay.status,0);
  assert.equal(replay.value.status,'unique');
  assert.equal(replay.value.answer,'aaa');
  assert.equal(call('robust-replay',JSON.stringify(c),'[]').status,3);
});
