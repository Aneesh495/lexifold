// Offline entry point for the finite fictional puzzle mathematics study.
import {minimumProbeStudy,minimumProbeFamily,probeFamilyAt,probeFamilyRank} from '../../src/probe-study.mjs';
import {makeProbeCertificate,verifyProbeCertificate} from '../../src/probe-study-certificate.mjs';
import {robustProbeMinimum} from '../../src/robust-probe-study.mjs';
import {makeRobustProbeCertificate,verifyRobustProbeCertificate} from '../../src/robust-probe-certificate.mjs';
import {replayRobustProbeCertificate} from '../../src/robust-probe-replay.mjs';

try{
  const args=process.argv.slice(2);
  let budget=1_000_000;
  if(args[0]==='--budget'){
    const raw=args[1];
    if(typeof raw!=='string'||!/^(0|[1-9][0-9]{0,6})$/.test(raw))throw new Error('Invalid budget');
    budget=Number(raw);args.splice(0,2);
  }
  const [command,input,value]=args;
  const options={budget};
  const needsValue=['at','rank','robust-minimum','robust-certificate','robust-replay'].includes(command);
  if(!['minimum','family','at','rank','certificate','verify','robust-minimum',
      'robust-certificate','robust-verify','robust-replay'].includes(command) ||
     args.length !== (needsValue ? 3 : 2)) {
    throw new Error('Expected minimum|family|at|rank|certificate|verify|robust-minimum|robust-certificate|robust-verify|robust-replay JSON [index, selection, erased rows or observations]');
  }
  const data=JSON.parse(input);
  if(['robust-minimum','robust-certificate'].includes(command)){
    if(typeof value!=='string'||!/^[0-3]$/.test(value))throw new Error('Expected erased row count 0..3');
    options.erased=Number(value);
  }
  const result=command==='minimum'?minimumProbeStudy(data,options):
    command==='family'?minimumProbeFamily(data,options):
    command==='at'?probeFamilyAt(data,value,options):
    command==='rank'?probeFamilyRank(data,JSON.parse(value),options):
    command==='certificate'?makeProbeCertificate(data,options):
    command==='robust-minimum'?robustProbeMinimum(data,options):
    command==='robust-certificate'?makeRobustProbeCertificate(data,options):
    command==='robust-verify'?verifyRobustProbeCertificate(data,options):
    command==='robust-replay'?replayRobustProbeCertificate(data,JSON.parse(value),options):
    verifyProbeCertificate(data,options);
  console.log(JSON.stringify(result));
  if(result.status==='invalid')process.exitCode=2;
  else if(result.status==='unknown')process.exitCode=3;
}catch(error){
  console.error(error.message);
  process.exitCode=2;
}
