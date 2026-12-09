/* Generate a synthetic-only PAD JSON fixture. No real files are read; no .vhmx is decrypted.
 * Usage: node _dev/phis-simulator/generate-pad-variables-fixture.js ./synthetic-pad-vars.json
 * Only writes to explicit destination; overwriting an existing path is refused. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {exportSyntheticPadVariables,verifyExportRoundTrip}=require('./workos-pad-variables');
const destination=process.argv[2];
if(!destination||process.argv.length!==3||path.extname(destination).toLowerCase()!=='.json'){
 console.error('Use: node _dev/phis-simulator/generate-pad-variables-fixture.js <new-output.json>');
 process.exitCode=2;
}else{
 const raw='TEST_WORKOS_001\r\n가상 방문상담: 혈압 확인, 복약 안내.\n줄바꿈 / ① 😀 \t 한글\r\n';
 const payload=exportSyntheticPadVariables({plainText:raw,registrationNumber:'00000001',consultationDate:'2026-12-10',jobId:'sim-job-workos-0001'});
 const json=JSON.stringify(payload,null,2);
 verifyExportRoundTrip(raw,json);
 try{
  // wx refuses overwrite, avoids modifying user's existing files.
  fs.writeFileSync(destination,json,{encoding:'utf8',flag:'wx',mode:0o600});
  console.log('Synthetic PAD variables fixture written:',path.basename(destination));
  console.log('Environment: PHIS_SIMULATOR_ONLY; no real patient data, PHIS connection or decryption.');
 }catch(e){console.error('Unable to write new fixture:',e.code||'WRITE_FAILED');process.exitCode=1;}
}
