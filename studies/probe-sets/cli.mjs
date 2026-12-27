// Offline entry point for the finite fictional puzzle mathematics study.
import {minimumProbeStudy,minimumProbeFamily,probeFamilyAt,probeFamilyRank} from '../../src/probe-study.mjs';
import {makeProbeCertificate,verifyProbeCertificate} from '../../src/probe-study-certificate.mjs';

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
  if(!['minimum','family','at','rank','certificate','verify'].includes(command)||
     args.length!==(['at','rank'].includes(command)?3:2))throw new Error('Expected minimum|family|at|rank|certificate|verify JSON [index or selection]');
  const data=JSON.parse(input);
  const result=command==='minimum'?minimumProbeStudy(data,options):
    command==='family'?minimumProbeFamily(data,options):
    command==='at'?probeFamilyAt(data,value,options):
    command==='rank'?probeFamilyRank(data,JSON.parse(value),options):
    command==='certificate'?makeProbeCertificate(data,options):verifyProbeCertificate(data,options);
  console.log(JSON.stringify(result));
  if(result.status==='invalid')process.exitCode=2;
  else if(result.status==='unknown')process.exitCode=3;
}catch(error){
  console.error(error.message);
  process.exitCode=2;
}
