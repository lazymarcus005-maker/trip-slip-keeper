const buckets=new Map<string,number[]>();
export function rateLimit(key:string,limit:number,windowMs:number){if(process.env.DISABLE_RATE_LIMIT==='true')return;const now=Date.now(),times=(buckets.get(key)??[]).filter(t=>now-t<windowMs);if(times.length>=limit)throw Object.assign(new Error('เรียกใช้งานถี่เกินไป กรุณาลองใหม่'),{status:429,code:'RATE_LIMITED'});times.push(now);buckets.set(key,times);}
