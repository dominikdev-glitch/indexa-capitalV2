import React, { useMemo, useState } from 'react';
import { Search, X, Download, AlertTriangle, RefreshCw } from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import { AdminSharedData } from './adminTypes.ts';
import { formatMadridDateTime } from '../../utils/serverTime.ts';

interface AdminLedgerPageProps {
  data: AdminSharedData;
  isReconciling?: boolean;
  onReconcileLedger?: () => void;
}

export const AdminLedgerPage: React.FC<AdminLedgerPageProps> = ({
  data,
  isReconciling = false,
  onReconcileLedger,
}) => {
  const { ledgerEntries, auditLogs, userMap } = data;
  const [subTab, setSubTab] = useState<'entries' | 'audit'>('entries');
  const [search, setSearch] = useState('');

  const totalDebits = roundCurrency(ledgerEntries.reduce((sum, e) => sum + (e.debit || 0), 0));
  const totalCredits = roundCurrency(ledgerEntries.reduce((sum, e) => sum + (e.credit || 0), 0));
  const netVariance = roundCurrency(totalDebits - totalCredits);
  const isLedgerBalanced = Math.abs(netVariance) < 0.01;

  const unbalancedGroups = useMemo(() => {
    const map = new Map<string, { transactionId: string; dr: number; cr: number; memo: string; accountId: string }>();
    for (const e of ledgerEntries) {
      const key = e.transactionId || e.entryId;
      const cur = map.get(key) || {
        transactionId: key,
        dr: 0,
        cr: 0,
        memo: e.memo || '',
        accountId: e.accountId,
      };
      cur.dr = roundCurrency(cur.dr + (e.debit || 0));
      cur.cr = roundCurrency(cur.cr + (e.credit || 0));
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((g) => ({ ...g, diff: roundCurrency(g.dr - g.cr) }))
      .filter((g) => Math.abs(g.diff) >= 0.01);
  }, [ledgerEntries]);

  const qLower = search.trim().toLowerCase();

  const filteredLedger = ledgerEntries.filter((entry) => {
    if (!qLower) return true;
    const owner = userMap[entry.accountId];
    return (
      entry.entryId.toLowerCase().includes(qLower) ||
      entry.accountId.toLowerCase().includes(qLower) ||
      (owner?.email || '').toLowerCase().includes(qLower) ||
      (entry.memo || '').toLowerCase().includes(qLower)
    );
  });

  const filteredAudit = auditLogs.filter((log) => {
    if (!qLower) return true;
    const actor = userMap[log.actorId];
    return (
      log.action.toLowerCase().includes(qLower) ||
      log.actorId.toLowerCase().includes(qLower) ||
      (actor?.email || '').toLowerCase().includes(qLower) ||
      log.targetId.toLowerCase().includes(qLower) ||
      (log.metadata || '').toLowerCase().includes(qLower)
    );
  });

  const handleExportCsv = () => {
    const csvEscape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    if (subTab === 'entries') {
      const rows = [
        ['Entry ID', 'Account', 'Type', 'Debit (USD)', 'Credit (USD)', 'Memo', 'Timestamp'],
        ...filteredLedger.map((l) => [
          l.entryId,
          userMap[l.accountId]?.email || l.accountId,
          l.entryType,
          l.debit,
          l.credit,
          l.memo || '',
          l.createdAt,
        ]),
      ];
      const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `indexa-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const rows = [
        ['Log ID', 'Action', 'Actor', 'Target', 'Metadata', 'Timestamp'],
        ...filteredAudit.map((log) => [
          log.logId,
          log.action,
          userMap[log.actorId]?.email || log.actorId,
          log.targetId,
          log.metadata || '',
          log.timestamp,
        ]),
      ];
      const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `indexa-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Ledger &amp; Audit</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            {subTab === 'entries' ? 'Double-Entry Accounting Ledger' : 'Administrative Audit Trail'}
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            {subTab === 'entries'
              ? 'Debit and credit verification across treasury and user accounts.'
              : 'Chronological security log of approvals, role updates, and settlements.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, account, memo..."
              className="w-full bg-[#141416] border border-[#242428] focus:border-white rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-xs font-medium px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Proof KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Debits (DR)</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            ${roundCurrency(totalDebits).toLocaleString()}
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Credits (CR)</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            ${roundCurrency(totalCredits).toLocaleString()}
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Reconciliation Proof</span>
          <span
            className={`text-lg font-bold mt-1 block ${
              isLedgerBalanced ? 'text-[#4ADE80]' : 'text-rose-400'
            }`}
          >
            {isLedgerBalanced ? 'Balanced' : 'Mismatch'}
          </span>
          {!isLedgerBalanced && (
            <span className="text-[11px] text-rose-300/90 font-mono tabular-nums mt-0.5 block">
              {netVariance > 0 ? 'DR exceeds CR' : 'CR exceeds DR'} by ${Math.abs(netVariance).toLocaleString()}
            </span>
          )}
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Audit Events</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {auditLogs.length}
          </span>
        </div>
      </div>

      {!isLedgerBalanced && unbalancedGroups.length > 0 && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                {unbalancedGroups.length} unpaired transaction{unbalancedGroups.length === 1 ? '' : 's'} detected
                ({netVariance > 0 ? `+$${netVariance.toLocaleString()} Debit` : `+$${Math.abs(netVariance).toLocaleString()} Credit`})
              </span>
            </div>
            <p className="text-[11px] text-rose-200/80 font-mono truncate">
              {unbalancedGroups
                .slice(0, 3)
                .map((g) => `${g.transactionId} (${g.diff > 0 ? `missing CR $${g.diff.toLocaleString()}` : `missing DR $${Math.abs(g.diff).toLocaleString()}`})`)
                .join(' · ')}
              {unbalancedGroups.length > 3 ? ` · +${unbalancedGroups.length - 3} more` : ''}
            </p>
          </div>
          {onReconcileLedger && (
            <button
              type="button"
              disabled={isReconciling}
              onClick={onReconcileLedger}
              className="bg-white hover:bg-[#EAEAEA] disabled:opacity-60 text-[#0A0A0B] font-bold text-xs px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
              <span>{isReconciling ? 'Balancing...' : 'Balance Unpaired Entries'}</span>
            </button>
          )}
        </div>
      )}

      {/* Data Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start">
            <button
              type="button"
              onClick={() => setSubTab('entries')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                subTab === 'entries'
                  ? 'bg-white text-[#0A0A0B] font-semibold'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Ledger ({ledgerEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                subTab === 'audit'
                  ? 'bg-white text-[#0A0A0B] font-semibold'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Audit Trail ({auditLogs.length})
            </button>
          </div>
          <span className="text-xs text-[#71717A] font-mono tabular-nums">
            Showing latest {subTab === 'entries' ? Math.min(filteredLedger.length, 100) : Math.min(filteredAudit.length, 100)} records
          </span>
        </div>

        {subTab === 'entries' ? (
          filteredLedger.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
              No ledger entries match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Entry ID</th>
                    <th className="py-2.5 px-3 font-medium">Account</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium text-right">Debit (USD)</th>
                    <th className="py-2.5 px-3 font-medium text-right">Credit (USD)</th>
                    <th className="py-2.5 px-3 font-medium">Memo</th>
                    <th className="py-2.5 px-3 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222226]">
                  {filteredLedger.slice(0, 100).map((l) => (
                    <tr key={l.entryId} className="hover:bg-[#19191D] transition">
                      <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                        {l.entryId}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#D4D4D8] whitespace-nowrap">
                        {userMap[l.accountId]?.email || l.accountId.slice(0, 18)}
                      </td>
                      <td className="py-2.5 px-3 uppercase font-mono text-[10px] font-bold">
                        <span className={l.entryType === 'debit' ? 'text-amber-300' : 'text-[#4ADE80]'}>
                          {l.entryType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                        {l.debit > 0 ? `$${l.debit.toLocaleString()}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                        {l.credit > 0 ? `$${l.credit.toLocaleString()}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#8E8E93] truncate max-w-xs" title={l.memo}>
                        {l.memo}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                        {formatMadridDateTime(l.createdAt, { includeZone: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredAudit.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
            No audit events match your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Actor</th>
                  <th className="py-2.5 px-3 font-medium">Target</th>
                  <th className="py-2.5 px-3 font-medium">Metadata</th>
                  <th className="py-2.5 px-3 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filteredAudit.slice(0, 100).map((log) => (
                  <tr key={log.logId} className="hover:bg-[#19191D] transition">
                    <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#D4D4D8] whitespace-nowrap">
                      {userMap[log.actorId]?.email || log.actorId.slice(0, 18)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#A1A1AA] whitespace-nowrap">
                      {log.targetId.slice(0, 20)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#8E8E93] truncate max-w-sm" title={log.metadata}>
                      {log.metadata}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                      {formatMadridDateTime(log.timestamp, { includeZone: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
