import {z} from 'zod';
import {CURRENCIES} from '../domain/money';
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>!Number.isNaN(Date.parse(`${v}T00:00:00Z`))&&new Date(`${v}T00:00:00Z`).toISOString().slice(0,10)===v,'วันที่ไม่ถูกต้อง');
export const RegisterSchema=z.object({name:z.string().trim().min(1).max(80),email:z.email(),password:z.string().min(8).max(128)});
export const LoginSchema=z.object({email:z.email(),password:z.string().min(1).max(128)});
export const TripCreateSchema=z.object({name:z.string().trim().min(1).max(120),destination:z.string().max(120).optional(),startDate:date,endDate:date,currency:z.enum(CURRENCIES),budgetMinor:z.number().int().min(0).nullable().optional()}).refine(v=>v.endDate>=v.startDate,{path:['endDate'],message:'วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น'});
export const SplitSchema=z.object({userId:z.uuid(),shareMinor:z.number().int().min(0)});
export const ExpenseSchema=z.object({title:z.string().trim().min(1).max(160),merchant:z.string().max(120).optional(),expenseDate:date,category:z.enum(['food','transport','hotel','shopping','activity','other']),amountMinor:z.number().int().min(1).max(99_999_999_99),currency:z.enum(CURRENCIES),paidBy:z.uuid(),splitType:z.enum(['equal','custom']),splitMemberIds:z.array(z.uuid()).min(1).optional(),splits:z.array(SplitSchema).min(1).optional(),note:z.string().max(1000).optional(),receiptId:z.uuid().nullable().optional()});
export const InviteCreateSchema=z.object({role:z.enum(['editor','viewer']),targetEmail:z.union([z.email(),z.literal('')]).optional(),expiresInDays:z.number().int().min(1).max(30).optional(),maxUses:z.number().int().min(1).max(100).optional()});
export function validate<T>(schema:z.ZodType<T>,value:unknown):T{const result=schema.safeParse(value);if(!result.success)throw Object.assign(new Error('ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบช่องที่ระบุ'),{status:422,code:'VALIDATION_ERROR',details:{fieldErrors:result.error.flatten().fieldErrors}});return result.data;}
