import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  History,
  Printer,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';
import { formatINR } from '@/lib/format';
import { PeriodBillingReport } from '@/components/PeriodBillingReport';
import {
  BillReceiptModal,
  CustomerBillMaker,
  loadSavedCustomerBills,
  PAY_METHOD_LABELS,
  type SavedCustomerBill,
} from '@/components/CustomerBillMaker';

export function BillingPage() {
  const [searchParams] = useSearchParams();
  const tableParam = Number(searchParams.get('table'));
  const defaultTableValue =
    Number.isInteger(tableParam) && tableParam >= 1 && tableParam <= 12
      ? `table-${tableParam}`
      : 'table-1';

  const [activeTab, setActiveTab] = useState<'periods' | 'create' | 'history'>('periods');
  const [selectedTableValue] = useState(defaultTableValue);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [savedBills, setSavedBills] = useState<SavedCustomerBill[]>(() =>
    loadSavedCustomerBills(),
  );
  const [viewingBill, setViewingBill] = useState<SavedCustomerBill | null>(null);

  const handleBillSaved = () => {
    setSavedBills(loadSavedCustomerBills());
    setRefreshSignal((s) => s + 1);
  };

  const handleDeleteBill = (id: string) => {
    const next = savedBills.filter((b) => b.id !== id);
    setSavedBills(next);
    setRefreshSignal((s) => s + 1);
    try {
      localStorage.setItem('rqr_saved_customer_bills_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const historyTotalPaise = savedBills.reduce((sum, b) => sum + b.totalPaise, 0);

  return (
    <div className="min-h-screen bg-[#FCF7FA] text-[#1A1719]">
      <header className="sticky top-0 z-30 border-b border-[#EFE2EC] bg-[#FCF7FA]/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-10 lg:px-16">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              aria-label="Back to home"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4CFE0] bg-white text-[#1A1719] hover:bg-[#F6EBF3]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9B6A8E]">
                {DEFAULT_BRAND_NAME}
              </p>
              <h1 className="font-serif text-3xl font-semibold leading-none text-[#1A1719]">
                Billing &amp; Reports
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-full border border-[#E4CFE0] bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('periods')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === 'periods'
                  ? 'bg-[#1A1719] text-white'
                  : 'text-[#5F545B] hover:text-[#1A1719]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Day / Month / Year
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === 'create'
                  ? 'bg-[#1A1719] text-white'
                  : 'text-[#5F545B] hover:text-[#1A1719]'
              }`}
            >
              <ReceiptText className="h-3.5 w-3.5" />
              Create Bill
            </button>
            <button
              type="button"
              onClick={() => {
                setSavedBills(loadSavedCustomerBills());
                setActiveTab('history');
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === 'history'
                  ? 'bg-[#1A1719] text-white'
                  : 'text-[#5F545B] hover:text-[#1A1719]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Saved Bills ({savedBills.length})
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full px-5 py-7 sm:px-10 lg:px-16">
        {activeTab === 'periods' && (
          <PeriodBillingReport
            refreshSignal={refreshSignal}
            onCreateBill={() => setActiveTab('create')}
          />
        )}

        {activeTab === 'create' && (
          <CustomerBillMaker
            initialTableValue={selectedTableValue}
            onBillSaved={handleBillSaved}
          />
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9B6A8E]">
                  Generated Customer Bills
                </p>
                <h2 className="font-serif text-3xl font-semibold text-[#1A1719]">
                  {savedBills.length} Bill{savedBills.length === 1 ? '' : 's'} ·{' '}
                  {formatINR(historyTotalPaise)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="btn-leaf-blush"
              >
                + New Customer Bill
              </button>
            </div>

            {savedBills.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DEC2D7] bg-white p-12 text-center">
                <ReceiptText className="mx-auto h-10 w-10 text-[#C89EC0]" />
                <p className="mt-3 font-serif text-2xl font-semibold text-[#1A1719]">
                  No bills created yet
                </p>
                <p className="mt-1 text-sm text-[#5F545B]">
                  Use the Create Bill tab to bill any customer and print their receipt.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-[#E8D5E4] bg-white shadow-card">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#EFE2EC] bg-[#FCF7FA] text-[11px] font-bold uppercase tracking-wider text-[#6B5D66]">
                      <th className="px-5 py-3.5">Bill No</th>
                      <th className="px-3 py-3.5">Table</th>
                      <th className="px-3 py-3.5">Customer</th>
                      <th className="px-3 py-3.5">Date</th>
                      <th className="px-3 py-3.5 text-center">Payment</th>
                      <th className="px-3 py-3.5 text-right">Total</th>
                      <th className="px-5 py-3.5 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3E7F0]">
                    {savedBills.map((bill) => (
                      <tr key={bill.id} className="hover:bg-[#FCF7FA]">
                        <td className="px-5 py-3.5 font-mono text-xs font-bold text-[#1A1719]">
                          {bill.billNumber}
                        </td>
                        <td className="px-3 py-3.5 font-semibold">{bill.tableLabel}</td>
                        <td className="px-3 py-3.5">
                          <div className="font-semibold text-[#1A1719]">{bill.customerName}</div>
                          {bill.customerPhone && (
                            <div className="text-[11px] text-[#6B5D66]">{bill.customerPhone}</div>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-[#5F545B]">
                          {new Date(bill.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              bill.status === 'paid'
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {PAY_METHOD_LABELS[bill.paymentMethod]}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-serif text-lg font-semibold text-[#9B6A8E]">
                          {formatINR(bill.totalPaise)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingBill(bill)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#9B6A8E] px-3 text-[11px] font-bold text-white hover:bg-[#825477]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBill(bill.id)}
                              aria-label={`Delete ${bill.billNumber}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {viewingBill && (
        <BillReceiptModal bill={viewingBill} onClose={() => setViewingBill(null)} />
      )}
    </div>
  );
}
