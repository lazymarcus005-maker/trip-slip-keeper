import { randomUUID, createHash } from 'node:crypto';
import { getDb } from './connection';
import { hashPassword } from '../auth/password';
import { LocalDriveMirror } from '../providers/storage/local-mirror';
import { calculateEqualSplits,validateCustomSplits } from '../domain/split';
const ids={alice:'11111111-1111-4111-8111-111111111111',bob:'22222222-2222-4222-8222-222222222222',chloe:'33333333-3333-4333-8333-333333333333',trip:'44444444-4444-4444-8444-444444444444'};
async function main(){
 const db=await getDb(),storage=new LocalDriveMirror(),stamp=new Date().toISOString(),pass=await hashPassword('DemoPass123!');
 const users=[['alice','อลิซ','alice@demo.local'],['bob','บ็อบ','bob@demo.local'],['chloe','โคลอี้','chloe@demo.local']] as const;
 for(const [key,name,email] of users)await db.run(`INSERT INTO users(id,name,email,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,updated_at=excluded.updated_at`,ids[key],name,email,pass,stamp,stamp);
 const trip=await db.get('SELECT id FROM trips WHERE id=?',ids.trip);
 if(!trip){
  await storage.ensureTripFolder({tripId:ids.trip,tripName:'ทริปเชียงใหม่ 3 วัน 2 คืน'});
  await db.transaction(async tx=>{
   await tx.run(`INSERT INTO trips(id,name,destination,start_date,end_date,currency,budget_minor,owner_id,storage_mode,drive_folder_id,drive_sync_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,ids.trip,'ทริปเชียงใหม่ 3 วัน 2 คืน','Chiang Mai','2026-11-20','2026-11-22','THB',1500000,ids.alice,'local_fallback',`local:${ids.trip}`,'local_only',stamp,stamp);
   for(const [key,role] of [['alice','owner'],['bob','editor'],['chloe','viewer']] as const)await tx.run('INSERT INTO trip_members(id,trip_id,user_id,role,joined_at) VALUES(?,?,?,?,?)',randomUUID(),ids.trip,ids[key],role,stamp);
   const inviteId=randomUUID(),code='CM2026DEMO';await tx.run(`INSERT INTO trip_invites(id,trip_id,created_by,code_hash,code_display,role,target_email,max_uses,uses_count,expires_at,created_at) VALUES(?,?,?,?,?,'editor',NULL,50,0,?,?)`,inviteId,ids.trip,ids.alice,createHash('sha256').update(code).digest('hex'),code,new Date(Date.now()+365*86400000).toISOString(),stamp);
   const expenses=[['โรงแรมริมปิง','hotel',580000,ids.alice,'equal'],['อาหารเย็นนิมมาน','food',18500,ids.bob,'equal'],['รถแดงไปประตูท่าแพ','transport',12000,ids.alice,'equal'],['บัตรเข้าชมวัด','activity',9000,ids.bob,'custom'],['กาแฟเช้า','food',6500,ids.alice,'equal'],['ของฝากตลาดวโรรส','shopping',15600,ids.bob,'equal']] as const;
   for(let i=0;i<expenses.length;i++){const [title,category,amount,paid,split]=expenses[i],id=`55555555-5555-4555-8555-${String(i+1).padStart(12,'0')}`,date=`2026-11-${String(20+Math.min(i,2)).padStart(2,'0')}`;await tx.run(`INSERT INTO expenses(id,trip_id,title,merchant,expense_date,category,amount_minor,currency,paid_by,split_type,note,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,ids.trip,title,title,date,category,amount,'THB',paid,split,'',paid,stamp,stamp);const allocations=split==='custom'?validateCustomSplits(amount,[{userId:ids.alice,shareMinor:Math.floor(amount*.6)},{userId:ids.bob,shareMinor:amount-Math.floor(amount*.6)}]):calculateEqualSplits(amount,[ids.alice,ids.bob,ids.chloe]);for(const share of allocations)await tx.run('INSERT INTO expense_splits(id,expense_id,user_id,share_minor) VALUES(?,?,?,?)',randomUUID(),id,share.userId,share.shareMinor);}
  });
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZioAAAAASUVORK5CYII=','base64');
  for(let i=1;i<=2;i++){const safeFileName=`${randomUUID()}.png`,stored=await storage.uploadReceipt({tripId:ids.trip,safeFileName,mimeType:'image/png',bytes:png}),rid=randomUUID(),draft={expenseDate:`2026-11-${19+i}`,merchant:i===1?'hotel':'cafe',category:i===1?'hotel':'food',totalMinor:i===1?580000:18500,currency:'THB',items:[],confidence:{},needsReview:true as const,provider:'local' as const,status:'local_fallback' as const,warnings:['ตัวอย่างสำหรับทดลอง']};await db.run(`INSERT INTO receipts(id,trip_id,expense_id,uploaded_by,original_file_name,safe_file_name,mime_type,file_size_bytes,storage_mode,local_path,sync_status,ai_provider,ai_status,ai_draft_json,ai_raw_result,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,rid,ids.trip,null,ids.alice,`sample-receipt-${i}.png`,safeFileName,'image/png',png.length,stored.storageMode,stored.localPath,stored.syncStatus,'local','local_fallback',JSON.stringify(draft),'{}',stamp,stamp);}
 }
 console.log('Demo seed ready: alice@demo.local, bob@demo.local, chloe@demo.local / DemoPass123!');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
