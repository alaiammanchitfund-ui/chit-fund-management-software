import {it, expect, vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createReceiptDocument} from '../src/lib/pdfGenerator';
import {AuthPage} from '../src/pages/AuthPage';
import {changeLanguage} from '../src/lib/language';

vi.mock('../src/context/AuthContext',()=>({useAuth:()=>({needsInitialSetup:false})}));

it('renders both languages on the sign-in page',()=>{
  vi.stubGlobal('document',{documentElement:{}});
  try {
    changeLanguage('ta');
    const html=renderToStaticMarkup(<AuthPage/>);
    expect(html).toContain('முன்னோட்டத்தைத் திற');
    expect(html).toContain('கடவுச்சொல்');
    changeLanguage('en');
    expect(renderToStaticMarkup(<AuthPage/>)).toContain('Open Preview');
  } finally {changeLanguage('en');vi.unstubAllGlobals();}
});

it('writes each receipt to the generated PDF across page breaks',()=>{
  const history=Array.from({length:40},(_,i)=>({
    month_number:Math.floor(i/2)+1,receipt_number:'RCPT-'+(100+i),payment_method:'CASH',
    payment_date:'2026-01-01',amount_paise:40000,payment_status:'COMPLETED'
  }));
  const doc=createReceiptDocument({history,status:'COMPLETED',receiptNumber:'RCPT-139',companyName:'Test',
    companyAddress:'',companyPhone:'',companyEmail:'',customerName:'Test',customerCode:'T1',customerMobile:'',
    groupName:'A',chitCategory:'FIXED',monthNumber:20,issuedDate:'2026-01-01',amountPaise:40000,
    remainingMonths:0,paymentMethod:'CASH',transactionRef:null,footerNote:''});
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  const bytes=doc.output();
  for(const row of history)expect(bytes).toContain(row.receipt_number);
});

it('prints an unpaid monthly bill with prior dues and months remaining', () => {
  const doc = createReceiptDocument({
    history: [1, 2].map(month_number => ({ month_number, payment_status: 'UNPAID', amount_paise: 500000 })),
    status: 'UNPAID', receiptNumber: 'BILL-FIXED-1-2', companyName: 'ALAIAMMAN CHIT FUND',
    companyAddress: '', companyPhone: '', companyEmail: '', customerName: 'Sam', customerCode: 'C1',
    customerMobile: '', groupName: 'A1', chitCategory: 'FIXED', monthNumber: 2, issuedDate: '2026-12-01',
    amountPaise: 500000, remainingMonths: 18, paymentMethod: '-', transactionRef: null, footerNote: '',
  });
  const pdf = doc.output();
  for (const text of ['MONTHLY BILL', 'ALAIAMMAN CHIT FUND', 'Status: Unpaid', 'Remaining months:', 'INR 10,000', 'INR 5,000']) {
    expect(pdf.includes(text), text).toBe(true);
  }
  expect(pdf.includes('Remaining Outstanding')).toBe(false);
});
