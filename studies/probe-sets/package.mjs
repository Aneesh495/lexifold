// Deterministic plain USTAR, source-only finite mathematical study.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const files=[
  'LICENSE',
  'src/feedback.mjs',
  'src/probe-study-certificate.mjs',
  'src/probe-study.mjs',
  'src/robust-probe-certificate.mjs',
  'src/robust-probe-replay.mjs',
  'src/robust-probe-study.mjs',
  'studies/probe-sets/README.md',
  'studies/probe-sets/cli.mjs',
  'studies/probe-sets/package.mjs',
  'test/probe-study-certificate.test.mjs',
  'test/probe-study-cli.test.mjs',
  'test/probe-study-package.test.mjs',
  'test/probe-study.test.mjs',
  'test/robust-probe-certificate.test.mjs',
  'test/robust-probe-cli.test.mjs',
  'test/robust-probe-replay.test.mjs',
  'test/robust-probe-study.test.mjs'
];
function header(name,size){
  const h=Buffer.alloc(512);
  const oct=(offset,width,n)=>h.write(n.toString(8).padStart(width-1,'0')+'\0',offset,width,'ascii');
  h.write(name,0,100,'ascii');oct(100,8,0o644);oct(108,8,0);oct(116,8,0);
  oct(124,12,size);oct(136,12,0);h.fill(32,148,156);h.write('0',156,1,'ascii');
  h.write('ustar\0',257,6,'ascii');h.write('00',263,2,'ascii');
  h.write(h.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148,8,'ascii');
  return h;
}
if(process.argv.length!==3){console.error('Expected OUTPUT.tar');process.exitCode=2;}
else{
  const blocks=[];
  for(const name of files){
    const content=readFileSync(new URL(name,root));
    blocks.push(header(name,content.length),content,Buffer.alloc((512-content.length%512)%512));
  }
  blocks.push(Buffer.alloc(1024));
  const archive=Buffer.concat(blocks);
  writeFileSync(process.argv[2],archive);
  console.log(createHash('sha256').update(archive).digest('hex'));
}
