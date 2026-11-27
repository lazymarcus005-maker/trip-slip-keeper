import './globals.css';import type {Metadata} from 'next';
export const metadata:Metadata={title:'Trip Slip Keeper',description:'จดและสรุปค่าใช้จ่ายทริปของคุณ'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="th"><body>{children}</body></html>}
