/* Synthetic-only adapter for the OUTPUT of an existing .vhmx decryptor.
 * Does not parse .vhmx, handle passwords, write files, access PHIS or send data. */
'use strict';
const {validateSyntheticJob}=require('./workos-handoff-contract');
const {sha}=require('./workos-review-readback');
const fail=code=>{const e=new Error(code);e.code=code;throw e;};

/**
 * Accepts the exact text already restored by the existing decryptor.
 * Registration number and consultation date are supplied separately by a
 * verified local operator: the .vhmx plaintext is NOT assumed to contain them.
 */
function fromDecryptedSyntheticText({plainText,registrationNumber,consultationDate,jobId}={}){
 if(typeof plainText!=='string')fail('PLAINTEXT_REQUIRED');
 if(typeof registrationNumber!=='string'||typeof consultationDate!=='string'||typeof jobId!=='string')fail('IDENTITY_FIELDS_REQUIRED');
 // No trim, Unicode normalization, BOM removal, CRLF translation or encoding conversion.
 const job=validateSyntheticJob({
  schemaVersion:1,
  environment:'PHIS_SIMULATOR_ONLY',
  jobId,
  target:{registrationNumber},
  consultationDate,
  memo:{text:plainText}
 });
 const memoSha256=sha(job.memo.text);
 return Object.freeze({job,memoSha256});
}

/** Check the PAD-bound value against the original plaintext immediately before use. */
function verifyMemoRoundTrip(plainText,job){
 if(typeof plainText!=='string')fail('PLAINTEXT_REQUIRED');
 const accepted=validateSyntheticJob(job);
 const same=accepted.memo.text===plainText && sha(accepted.memo.text)===sha(plainText);
 if(!same)fail('MEMO_ROUNDTRIP_MISMATCH');
 return Object.freeze({ok:true,memoSha256:sha(plainText)});
}
module.exports=Object.freeze({fromDecryptedSyntheticText,verifyMemoRoundTrip});
