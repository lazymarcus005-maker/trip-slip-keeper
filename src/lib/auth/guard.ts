import { NextRequest } from 'next/server';
import { getUserFromToken, COOKIE } from './session';
import { getDb } from '../db/connection';
export function requireAuth(req:NextRequest){const user=getUserFromToken(req.cookies.get(COOKIE)?.value);if(!user)throw Object.assign(new Error('กรุณาเข้าสู่ระบบ'),{status:401,code:'UNAUTHENTICATED'});return user;}
export function requireTripRole(tripId:string,userId:string,allowed?:string[]){const m=getDb().prepare('SELECT role FROM trip_members WHERE trip_id=? AND user_id=? AND left_at IS NULL').get(tripId,userId) as {role:string}|undefined;if(!m)throw Object.assign(new Error('ไม่มีสิทธิ์เข้าถึงทริปนี้'),{status:403,code:'FORBIDDEN'});if(allowed&&!allowed.includes(m.role))throw Object.assign(new Error('ไม่มีสิทธิ์ดำเนินการนี้'),{status:403,code:'FORBIDDEN'});return m.role;}
export function assertSameOrigin(req:NextRequest){const origin=req.headers.get('origin')??req.headers.get('referer');if(!origin)return;try{const host=req.headers.get('x-forwarded-host')??req.headers.get('host');if(new URL(origin).host!==host)throw new Error();}catch{throw Object.assign(new Error('คำขอไม่ถูกต้อง'),{status:403,code:'CSRF_REJECTED'});}}
