export const CURRENCIES = ['THB','USD','EUR','GBP','SGD','MYR','AUD','JPY','KRW','VND'] as const;
export type Currency = typeof CURRENCIES[number];
export const EXPONENT: Record<Currency,number> = {THB:2,USD:2,EUR:2,GBP:2,SGD:2,MYR:2,AUD:2,JPY:0,KRW:0,VND:0};
export function toMinor(amount:number,currency:Currency):number { if(!Number.isFinite(amount)) throw new Error('Invalid amount'); return Math.round(amount*10**EXPONENT[currency]); }
export function fromMinor(minor:number,currency:Currency):number { return minor/10**EXPONENT[currency]; }
export function formatMoney(minor:number,currency:Currency,locale='th-TH'):string { return new Intl.NumberFormat(locale,{style:'currency',currency,minimumFractionDigits:EXPONENT[currency],maximumFractionDigits:EXPONENT[currency]}).format(fromMinor(minor,currency)); }
