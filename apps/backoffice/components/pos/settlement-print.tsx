'use client'

import Big from 'big.js'
import type { ShiftBreakdownSummary } from '@petshop/shared'
import { formatWIB } from '@petshop/shared'
import { buildDayRecapView, dayRecapShiftTitle } from '@/lib/settlement-day-recap'

interface SettlementPrintProps {
  summary: ShiftBreakdownSummary
  branchName: string
  storeName?: string
  storeAddress?: string | null
  storePhone?: string | null
  closedByName: string
  shiftNumber: number
  /** Multi laci: nama laci (toko 2 laci saja). */
  drawerName?: string | null
}

function formatRupiahSimple(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value)
}

function formatDate(date: Date | string | null | undefined): string {
  return formatWIB(date, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDateShort(date: Date | string): string {
  return formatWIB(date, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function SettlementPrint({
  summary,
  branchName,
  storeName = 'HAMMIELION',
  storeAddress,
  storePhone,
  closedByName,
  shiftNumber,
  drawerName = null,
}: SettlementPrintProps) {
  const { shift, breakdowns } = summary
  const nonCashPayments = summary.nonCashPayments ?? []
  const nonCashTotals = nonCashPayments.reduce((totals, payment) => {
    totals.set(payment.paymentMethodName, (totals.get(payment.paymentMethodName) ?? 0) + payment.amount)
    return totals
  }, new Map<string, number>())
  const debtPaymentsReceived = summary.debtPaymentsReceived ?? []
  const debtPaymentCash = summary.totalDebtPaymentCash ?? 0
  const expenses = summary.expenses ?? []
  const expectedCash = summary.totalExpectedCash
  const realCash = summary.totalRealCash ?? 0
  const variance = summary.totalVariance ?? new Big(realCash).minus(expectedCash).toNumber()
  const isShort = variance < 0

  const rowStyle = { display: 'flex', justifyContent: 'space-between' } as const

  // Total lintas kasir (ditampilkan bila lebih dari satu kasir)
  const totals = breakdowns.reduce(
    (acc, b) => ({
      cash: acc.cash + b.totalSalesCash,
      nonCash:
        acc.nonCash + b.totalSalesQris + b.totalSalesDebit + b.totalSalesCredit,
      debt: acc.debt + b.totalSalesDebt,
      discount: acc.discount + (b.totalDiscount ?? 0),
      expenses: acc.expenses + b.totalExpenses,
      expectedCash: acc.expectedCash + b.expectedCash,
    }),
    { cash: 0, nonCash: 0, debt: 0, discount: 0, expenses: 0, expectedCash: 0 }
  )

  // Omzet = total penjualan = kas penjualan (net kembalian) + non-tunai + hutang.
  // expectedCash sudah dikurangi pengeluaran, jadi ditambah kembali (pengeluaran bukan bagian penjualan).
  const totalOmzet = breakdowns.reduce(
    (sum, b) =>
      new Big(sum)
        .add(b.expectedCash)
        .add(b.totalExpenses)
        .add(b.totalSalesQris)
        .add(b.totalSalesDebit)
        .add(b.totalSalesCredit)
        .add(b.totalSalesDebt)
        .toNumber(),
    0
  )
  // Komponen tunai omzet = kas penjualan net kembalian (sebelum dipotong pengeluaran).
  const omzetTunai = new Big(totals.expectedCash).add(totals.expenses).toNumber()
  // Estafet: struk shift ke-2 dst. menampilkan rekap semua shift hari ini (lihat escpos-settlement.ts).
  const dayRecap = buildDayRecapView(summary.dayRecap)
  const thisShift = dayRecap ? ` SHIFT #${shiftNumber}` : ''

  const recapRows = (
    v: { cashSales: number; nonCash: number; debt: number; discount: number; expenses: number; debtPaymentCash: number; omzet: number },
    realCash: string
  ) => (
    <div style={{ paddingLeft: '8px' }}>
      <div style={rowStyle}><span>Tunai</span><span>{formatRupiahSimple(v.cashSales)}</span></div>
      <div style={rowStyle}><span>Non-Tunai</span><span>{formatRupiahSimple(v.nonCash)}</span></div>
      {v.discount > 0 && <div style={rowStyle}><span>Diskon</span><span>-{formatRupiahSimple(v.discount)}</span></div>}
      {v.debt > 0 && <div style={rowStyle}><span>Hutang</span><span>{formatRupiahSimple(v.debt)}</span></div>}
      {v.expenses > 0 && <div style={rowStyle}><span>Pengeluaran</span><span>-{formatRupiahSimple(v.expenses)}</span></div>}
      <div style={{ ...rowStyle, fontWeight: 'bold' }}><span>OMZET</span><span>{formatRupiahSimple(v.omzet)}</span></div>
      {v.debtPaymentCash > 0 && <div style={rowStyle}><span>Pelunasan Piutang Tunai</span><span>+{formatRupiahSimple(v.debtPaymentCash)}</span></div>}
      <div style={rowStyle}><span>Kas Disetor</span><span>{realCash}</span></div>
    </div>
  )

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: 80mm auto;
              margin: 3mm;
            }
            @media print {
              body * {
                visibility: hidden !important;
              }
              .print-container-settlement,
              .print-container-settlement * {
                visibility: visible !important;
              }
              .print-container-settlement {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                background: white !important;
                color: black !important;
                padding: 0 !important;
              }
            }
          `,
        }}
      />
      <div
        className="hidden print:block fixed top-0 left-0 w-full z-[9999] bg-white text-black print-container-settlement"
        style={{
          fontFamily: '"Arial Narrow", "Liberation Sans Narrow", Arial, Helvetica, sans-serif',
          fontSize: '17px',
          lineHeight: 1.25,
          letterSpacing: '-0.4px',
          padding: '0 4mm',
        }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '8px' }}>
          <p style={{ fontWeight: 'bold', fontSize: '21px' }}>{storeName}</p>
          {storeAddress && <p>{storeAddress}</p>}
          {storePhone && <p>Telp: {storePhone}</p>}
          <p style={{ borderTop: '1px dashed #000', marginTop: '4px', paddingTop: '4px', fontWeight: 'bold' }}>
            LAPORAN SETTLEMENT SHIFT
          </p>
        </div>

        {/* Info */}
        <div style={{ marginBottom: '8px' }}>
          {drawerName && <p style={{ fontWeight: 'bold' }}>{drawerName.toUpperCase()}</p>}
          <p>Shift #{shiftNumber}</p>
          <p>Buka: {formatDate(shift.openedAt)}</p>
          <p>Tutup: {formatDate(shift.closedAt)}</p>
          <p>Ditutup oleh: {closedByName}</p>
        </div>

        {/* Penjualan (omzet) per metode */}
        <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
          <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>PENJUALAN{thisShift}</p>
          <div style={rowStyle}>
            <span>Tunai</span>
            <span>{formatRupiahSimple(omzetTunai)}</span>
          </div>
          <div style={rowStyle}>
            <span>Non-Tunai</span>
            <span>{formatRupiahSimple(totals.nonCash)}</span>
          </div>
          {totals.discount > 0 && (
            <div style={rowStyle}>
              <span>Diskon</span>
              <span>-{formatRupiahSimple(totals.discount)}</span>
            </div>
          )}
          {totals.debt > 0 && (
            <div style={rowStyle}>
              <span>Hutang</span>
              <span>{formatRupiahSimple(totals.debt)}</span>
            </div>
          )}
          <div style={{ ...rowStyle, fontWeight: 'bold', fontSize: '18px', borderTop: '1px dashed #000', paddingTop: '2px', marginTop: '2px' }}>
            <span>OMZET</span>
            <span>{formatRupiahSimple(totalOmzet)}</span>
          </div>
        </div>

        {/* Rincian per kasir */}
        <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
          <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>RINCIAN PER KASIR</p>
          {breakdowns.map((b) => {
            const nonCash = new Big(b.totalSalesQris).add(b.totalSalesDebit).add(b.totalSalesCredit).toNumber()
            const tunaiNet = new Big(b.expectedCash).add(b.totalExpenses).toNumber()
            return (
              <div key={b.cashierId} style={{ marginBottom: '6px' }}>
                <p style={{ fontWeight: 'bold' }}>
                  {b.cashierName ?? 'Kasir'} ({b.totalTransactions} trx)
                </p>
                <div style={rowStyle}>
                  <span>Tunai</span>
                  <span>{formatRupiahSimple(tunaiNet)}</span>
                </div>
                <div style={rowStyle}>
                  <span>Non-Tunai</span>
                  <span>{formatRupiahSimple(nonCash)}</span>
                </div>
                {(b.totalDiscount ?? 0) > 0 && (
                  <div style={rowStyle}>
                    <span>Diskon</span>
                    <span>-{formatRupiahSimple(b.totalDiscount)}</span>
                  </div>
                )}
                {b.totalSalesDebt > 0 && (
                  <div style={rowStyle}>
                    <span>Hutang</span>
                    <span>{formatRupiahSimple(b.totalSalesDebt)}</span>
                  </div>
                )}
                {b.totalExpenses > 0 && (
                  <div style={rowStyle}>
                    <span>Pengeluaran</span>
                    <span>-{formatRupiahSimple(b.totalExpenses)}</span>
                  </div>
                )}
                <div style={{ ...rowStyle, fontWeight: 'bold' }}>
                  <span>Kas Bersih</span>
                  <span>{formatRupiahSimple(b.expectedCash)}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Rekap estafet — hanya informasi, rekonsiliasi tetap shift ini saja */}
        {dayRecap && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>REKAP HARI INI (SEMUA SHIFT)</p>
            {dayRecap.shifts.map((s) => (
              <div key={s.shiftId} style={{ marginBottom: '6px' }}>
                <p style={{ fontWeight: 'bold' }}>{dayRecapShiftTitle(s)}</p>
                {recapRows(s, s.realCash != null ? formatRupiahSimple(s.realCash) : 'belum dihitung')}
              </div>
            ))}
            <div style={{ borderTop: '1px dashed #000', paddingTop: '4px' }}>
              <p style={{ fontWeight: 'bold' }}>TOTAL HARI INI</p>
              {recapRows(dayRecap.total, formatRupiahSimple(dayRecap.total.realCash))}
            </div>
          </div>
        )}

        {/* Daftar transaksi non-tunai — saat estafet, seluruh shift hari ini */}
        {dayRecap && dayRecap.nonCashByShift.length > 0 && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>TRANSAKSI NON-TUNAI (HARI INI)</p>
            <div style={{ ...rowStyle, fontSize: '14px', fontWeight: 'bold' }}>
              <span style={{ flex: '0 0 34%' }}>Tgl</span>
              <span style={{ flex: '0 0 30%' }}>Nominal</span>
              <span style={{ flex: '0 0 36%', textAlign: 'right' }}>Metode</span>
            </div>
            {dayRecap.nonCashByShift.map((g, gi) => (
              <div key={gi}>
                <p style={{ fontSize: '14px', fontWeight: 'bold' }}>-- Shift #{g.shiftNumber} --</p>
                {g.payments.map((p, idx) => (
                  <div key={idx} style={{ ...rowStyle, fontSize: '15px' }}>
                    <span style={{ flex: '0 0 34%' }}>{formatDateShort(p.createdAt)}</span>
                    <span style={{ flex: '0 0 30%' }}>{formatRupiahSimple(p.amount)}</span>
                    <span style={{ flex: '0 0 36%', textAlign: 'right' }}>{p.paymentMethodName}</span>
                  </div>
                ))}
              </div>
            ))}
            <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginTop: '4px' }}>
              <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>TOTAL PER METODE (HARI INI)</p>
              {dayRecap.nonCashTotals.map(([method, amount]) => (
                <div key={method} style={rowStyle}>
                  <span>{method}</span>
                  <span>{formatRupiahSimple(amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Daftar transaksi non-tunai */}
        {!dayRecap && nonCashPayments.length > 0 && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>TRANSAKSI NON-TUNAI</p>
            <div style={{ ...rowStyle, fontSize: '14px', fontWeight: 'bold' }}>
              <span style={{ flex: '0 0 34%' }}>Tgl</span>
              <span style={{ flex: '0 0 30%' }}>Nominal</span>
              <span style={{ flex: '0 0 36%', textAlign: 'right' }}>Metode</span>
            </div>
            {nonCashPayments.map((p, idx) => (
              <div key={idx} style={{ ...rowStyle, fontSize: '15px' }}>
                <span style={{ flex: '0 0 34%' }}>{formatDateShort(p.createdAt)}</span>
                <span style={{ flex: '0 0 30%' }}>{formatRupiahSimple(p.amount)}</span>
                <span style={{ flex: '0 0 36%', textAlign: 'right' }}>{p.paymentMethodName}</span>
              </div>
            ))}
            <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginTop: '4px' }}>
              <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>TOTAL PER METODE</p>
              {Array.from(nonCashTotals, ([method, amount]) => (
                <div key={method} style={rowStyle}>
                  <span>{method}</span>
                  <span>{formatRupiahSimple(amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pelunasan piutang yang diterima selama shift — uang masuk, bukan omzet shift ini */}
        {debtPaymentsReceived.length > 0 && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>PELUNASAN PIUTANG</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.8fr 1.2fr 1fr', fontSize: '13px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
              <span>Pelanggan</span>
              <span>Tgl</span>
              <span>Metode</span>
              <span style={{ textAlign: 'right' }}>Nominal</span>
            </div>
            {debtPaymentsReceived.map((p, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.8fr 1.2fr 1fr', fontSize: '13px', whiteSpace: 'nowrap' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.customerName ?? 'Customer'}</span>
                <span>{formatDateShort(p.createdAt)}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.paymentMethodName}</span>
                <span style={{ textAlign: 'right' }}>{formatRupiahSimple(p.amount)}</span>
              </div>
            ))}
            <div style={{ ...rowStyle, fontWeight: 'bold', borderTop: '1px dashed #000', paddingTop: '2px', marginTop: '2px' }}>
              <span>Diterima Tunai</span>
              <span>{formatRupiahSimple(debtPaymentCash)}</span>
            </div>
            <p style={{ fontSize: '14px', marginTop: '2px' }}>
              Tidak dihitung sebagai omzet shift — omzetnya sudah tercatat saat transaksi hutang dibuat.
            </p>
          </div>
        )}

        {/* Rincian pengeluaran */}
        {expenses.length > 0 && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>RINCIAN PENGELUARAN</p>
            {expenses.map((e, idx) => (
              <div key={idx} style={{ marginBottom: '4px' }}>
                <div style={rowStyle}>
                  <span>{e.categoryName ?? e.categoryCustom ?? 'Lainnya'}</span>
                  <span>-{formatRupiahSimple(e.amount)}</span>
                </div>
                <div style={{ ...rowStyle, fontSize: '14px' }}>
                  <span>{formatDateShort(e.createdAt)}{e.cashierName ? ` · ${e.cashierName}` : ''}</span>
                  {e.note && <span style={{ flex: '0 0 55%', textAlign: 'right' }}>{e.note}</span>}
                </div>
              </div>
            ))}
            <div style={{ ...rowStyle, fontWeight: 'bold', borderTop: '1px dashed #000', paddingTop: '2px', marginTop: '2px' }}>
              <span>Total Pengeluaran</span>
              <span>-{formatRupiahSimple(totals.expenses)}</span>
            </div>
          </div>
        )}

        {/* Rekonsiliasi kas */}
        <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
          <p style={{ fontWeight: 'bold', marginBottom: '4px' }}>
            REKONSILIASI KAS{dayRecap ? ` (SHIFT #${shiftNumber} SAJA)` : ''}
          </p>
          {(totals.expenses > 0 || debtPaymentCash > 0) && (
            <>
              <div style={rowStyle}>
                <span>Kas Penjualan Tunai</span>
                <span>{formatRupiahSimple(omzetTunai)}</span>
              </div>
              {totals.expenses > 0 && (
                <div style={rowStyle}>
                  <span>Pengeluaran</span>
                  <span>-{formatRupiahSimple(totals.expenses)}</span>
                </div>
              )}
              {debtPaymentCash > 0 && (
                <div style={rowStyle}>
                  <span>Pelunasan Piutang Tunai</span>
                  <span>+{formatRupiahSimple(debtPaymentCash)}</span>
                </div>
              )}
            </>
          )}
          <div style={{ ...rowStyle, fontWeight: 'bold' }}>
            <span>Kas Harus Ada</span>
            <span>{formatRupiahSimple(expectedCash)}</span>
          </div>
          <div style={{ ...rowStyle, fontWeight: 'bold' }}>
            <span>Kas Disetor</span>
            <span>{formatRupiahSimple(realCash)}</span>
          </div>
          <div style={{ ...rowStyle, fontWeight: 'bold', borderTop: '1px dashed #000', paddingTop: '4px', marginTop: '4px' }}>
            <span>SELISIH</span>
            <span>
              {variance >= 0 ? '+' : ''}
              {formatRupiahSimple(variance)}
              {isShort ? ' (Kurang)' : variance > 0 ? ' (Lebih)' : ''}
            </span>
          </div>
          <div style={{ ...rowStyle, fontSize: '15px', marginTop: '4px' }}>
            <span>Modal awal (terpisah, dikembalikan)</span>
            <span>{formatRupiahSimple(shift.openingCash)}</span>
          </div>
        </div>

        {/* Catatan */}
        {shift.settlementNotes && (
          <div style={{ borderTop: '1px dashed #000', paddingTop: '4px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 'bold' }}>Catatan:</p>
            <p>{shift.settlementNotes}</p>
          </div>
        )}
      </div>
    </>
  )
}
