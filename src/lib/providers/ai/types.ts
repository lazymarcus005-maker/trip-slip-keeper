import type { Currency } from '../../domain/money';
export type Category='food'|'transport'|'hotel'|'shopping'|'activity'|'other';
export type ReceiptDraft={expenseDate:string|null;merchant:string|null;category:Category|null;totalMinor:number|null;currency:Currency|null;items:Array<{name:string;quantity?:number|null;totalMinor?:number|null}>;confidence:Partial<Record<'expenseDate'|'merchant'|'category'|'totalMinor'|'currency',number>>;needsReview:true;provider:'local'|'openai'|'gemini';status:'ai_extracted'|'local_fallback'|'needs_review';warnings?:string[]};
export type ExtractInput={bytes:Uint8Array;mimeType:'image/jpeg'|'image/png'|'image/webp';originalFileName:string;tripCurrency:Currency;locale?:string};
export interface ReceiptExtractor{readonly providerName:'local'|'openai'|'gemini';extract(input:ExtractInput):Promise<{draft:ReceiptDraft;rawResult:Record<string,unknown>}>}
