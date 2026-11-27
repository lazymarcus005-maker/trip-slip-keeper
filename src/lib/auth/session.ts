import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { NextResponse } from 'next/server';
import { getDb } from '../db/connection';
export const COOKIE='tsk_session';
export function hashSessionToken(token:string){return createHash('sha256').update(token).digest('hex');}
function cookieOptions(){const secure=process.env.COOKIE_SECURE==='true'?true:process.env.COOKIE_SECURE==='false'?false:process.env.NODE_ENV==='production'&&(process.env.APP_URL?.startsWith('https://')??false);return {httpOnly:true,sameSite:'lax' as const,path:'/',secure};}
export async function createSession(userId:string){const token=randomBytes(32).toString('base64url'),createdAt=new Date(),expiresAt=new Date(createdAt.getTime()+Number(process.env.SESSION_TTL_DAYS??30)*86400000).toISOString();await (await getDb()).run('INSERT INTO sessions(id,user_id,token_hash,created_at,expires_at) VALUES(?,?,?,?,?)',randomUUID(),userId,hashSessionToken(token),createdAt.toISOString(),expiresAt);return {token,expiresAt};}
export function setSessionCookie(res:NextResponse,token:string){res.cookies.set(COOKIE,token,{...cookieOptions(),maxAge:Number(process.env.SESSION_TTL_DAYS??30)*86400});}
export function clearSessionCookie(res:NextResponse){res.cookies.set(COOKIE,'',{...cookieOptions(),maxAge:0});}
export async function getUserFromToken(token?:string){if(!token)return null;return (await getDb()).get(`SELECT u.id,u.name,u.email,u.avatar_color AS avatarColor,u.created_at AS createdAt FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?`,hashSessionToken(token),new Date().toISOString()) as any??null;}
export async function revokeToken(token?:string){if(token)await (await getDb()).run('UPDATE sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL',new Date().toISOString(),hashSessionToken(token));}
