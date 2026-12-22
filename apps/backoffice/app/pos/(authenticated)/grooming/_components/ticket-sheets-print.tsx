'use client'

import type { TicketSheet } from '@/lib/escpos-hotel-ticket'

/** Jalur cadangan cetak karcis hotel lewat `window.print()`; tidak terlihat di layar. */
export default function TicketSheetsPrint({ sheets }: { sheets: TicketSheet[] }) {
  if (sheets.length === 0) return null
  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page { size: 80mm auto; margin: 3mm; }
            @media print {
              body * { visibility: hidden !important; }
              .print-container-ticket-sheets, .print-container-ticket-sheets * { visibility: visible !important; }
              .print-container-ticket-sheets {
                position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important;
                background: white !important; color: black !important; padding: 0 !important;
              }
              .ticket-sheet { page-break-after: always; break-after: page; }
            }
          `,
        }}
      />
      <div
        className="hidden print:block fixed top-0 left-0 w-full z-[9999] bg-white text-black print-container-ticket-sheets"
        style={{ fontFamily: '"Courier New", Courier, monospace', fontSize: '11px', lineHeight: 1.3, padding: '0 3mm' }}
      >
        {sheets.map((s) => (
          <div key={s.key} className="ticket-sheet">
            <div style={{ textAlign: 'center', fontWeight: 700, fontSize: '14px' }}>{s.storeName}</div>
            <div style={{ textAlign: 'center', fontWeight: 700 }}>{s.title}</div>
            {s.isReprint && <div style={{ textAlign: 'center', fontWeight: 700 }}>*** CETAK ULANG ***</div>}
            <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
            <pre style={{ margin: 0, fontFamily: 'inherit', whiteSpace: 'pre-wrap' }}>{s.lines.join('\n')}</pre>
            <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
            <div style={{ textAlign: 'center' }}>{s.footer}</div>
          </div>
        ))}
      </div>
    </>
  )
}
