import { randomUUID } from 'node:crypto';
export const MAX_UPLOAD_BYTES=Number(process.env.MAX_UPLOAD_BYTES??10_485_760);
export type ImageMime='image/jpeg'|'image/png'|'image/webp';
export function validateImage(bytes:Uint8Array,declaredMime?:string){
 if(bytes.byteLength>MAX_UPLOAD_BYTES)throw Object.assign(new Error('File exceeds 10 MiB'),{status:413,code:'PAYLOAD_TOO_LARGE'});
 let mime:ImageMime|undefined,ext='';
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff){mime='image/jpeg';ext='jpg';}
 else if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){mime='image/png';ext='png';}
 else if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'){mime='image/webp';ext='webp';}
 if(!mime)throw Object.assign(new Error('Unsupported image type'),{status:415,code:'UNSUPPORTED_MEDIA_TYPE'});
 if(declaredMime&&declaredMime!=='application/octet-stream'&&declaredMime!==mime)throw Object.assign(new Error('File type does not match content'),{status:415,code:'UNSUPPORTED_MEDIA_TYPE'});
 return {mimeType:mime,safeFileName:`${randomUUID()}.${ext}`};
}
