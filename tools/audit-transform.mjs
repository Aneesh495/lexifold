import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {auditFeedbackTransform} from '../src/isomorphism.mjs';

try {
  if(process.argv.length!==3)throw new Error('usage: node tools/audit-transform.mjs PROBE.json');
  const file=await open(process.argv[2],constants.O_RDONLY|constants.O_NONBLOCK);
  let value;
  try {
    const stat=await file.stat();
    if(!stat.isFile()||stat.size>65536)throw new Error('Expected bounded regular probe file');
    const bytes=Buffer.alloc(stat.size+1);
    let offset=0;
    while(offset<bytes.length) {
      const r=await file.read(bytes,offset,bytes.length-offset,offset);
      if(!r.bytesRead)break;
      offset+=r.bytesRead;
    }
    if(offset!==stat.size)throw new Error('Probe file changed during read');
    value=JSON.parse(bytes.subarray(0,offset).toString('utf8'));
  } finally {await file.close();}
  if(!value||typeof value!=='object'||Array.isArray(value)||!Array.isArray(value.words)) {
    throw new Error('Expected words and optional transform');
  }
  console.log(JSON.stringify(auditFeedbackTransform(value.words,value.transform),null,2));
} catch(error) {
  console.error('Error: '+error.message);
  process.exitCode=1;
}
