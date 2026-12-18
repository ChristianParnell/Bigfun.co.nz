import {webcrypto} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
await writeFile('licence.private.json',JSON.stringify(await webcrypto.subtle.exportKey('jwk',keys.privateKey)),{flag:'wx',mode:0o600});
await writeFile('licence-public.json',JSON.stringify(await webcrypto.subtle.exportKey('jwk',keys.publicKey)),{flag:'wx'});
console.log('Private key: store securely and upload as Worker secret; never commit. Public key: embed in Kiwi-Booth.');
