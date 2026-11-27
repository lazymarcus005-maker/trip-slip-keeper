export type Transfer={fromUserId:string;toUserId:string;amountMinor:number};
export type Balance={userId:string;paidMinor:number;shareMinor:number;netMinor:number};
export function calculateBalances(rows:Array<{paidBy:string;amountMinor:number;splits:Array<{userId:string;shareMinor:number}>}>):Balance[]{
 const map=new Map<string,{paidMinor:number;shareMinor:number}>(); const get=(id:string)=>{if(!map.has(id))map.set(id,{paidMinor:0,shareMinor:0});return map.get(id)!};
 for(const r of rows){get(r.paidBy).paidMinor+=r.amountMinor;for(const s of r.splits)get(s.userId).shareMinor+=s.shareMinor;}
 const out=[...map].map(([userId,v])=>({...v,userId,netMinor:v.paidMinor-v.shareMinor}));
 if(out.reduce((s,x)=>s+x.netMinor,0)!==0)throw new Error('INVARIANT_VIOLATION'); return out;
}
export function greedySettlement(balances:Array<{userId:string;netMinor:number}>):Transfer[]{
 const debtors=balances.filter(x=>x.netMinor<0).map(x=>({userId:x.userId,left:-x.netMinor})).sort((a,b)=>b.left-a.left||a.userId.localeCompare(b.userId,'en'));
 const creditors=balances.filter(x=>x.netMinor>0).map(x=>({userId:x.userId,left:x.netMinor})).sort((a,b)=>b.left-a.left||a.userId.localeCompare(b.userId,'en'));
 const out:Transfer[]=[];let i=0,j=0;while(i<debtors.length&&j<creditors.length){const amountMinor=Math.min(debtors[i].left,creditors[j].left);out.push({fromUserId:debtors[i].userId,toUserId:creditors[j].userId,amountMinor});debtors[i].left-=amountMinor;creditors[j].left-=amountMinor;if(!debtors[i].left)i++;if(!creditors[j].left)j++;}return out;
}
