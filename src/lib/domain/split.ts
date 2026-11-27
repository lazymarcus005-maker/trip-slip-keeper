export type ShareInput={userId:string;shareMinor:number};
export function calculateEqualSplits(amountMinor:number,userIds:string[]):ShareInput[] {
 if(!Number.isSafeInteger(amountMinor)||amountMinor<0||!userIds.length||new Set(userIds).size!==userIds.length) throw new Error('Invalid equal split');
 const ids=[...userIds].sort((a,b)=>a<b?-1:a>b?1:0),base=Math.floor(amountMinor/ids.length),remainder=amountMinor%ids.length;
 return ids.map((userId,i)=>({userId,shareMinor:base+(i<remainder?1:0)}));
}
export function validateCustomSplits(amountMinor:number,splits:ShareInput[]):ShareInput[] {
 if(!splits.length||new Set(splits.map(x=>x.userId)).size!==splits.length||splits.some(x=>!Number.isSafeInteger(x.shareMinor)||x.shareMinor<0)||!splits.some(x=>x.shareMinor>0)||splits.reduce((s,x)=>s+x.shareMinor,0)!==amountMinor) throw new Error('Custom split must exactly equal amount');
 return [...splits].sort((a,b)=>a.userId.localeCompare(b.userId,'en'));
}
