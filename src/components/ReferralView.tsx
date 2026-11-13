import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Copy,
  Check,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { ReferralRecord, ReferralCommission } from '../types/index.ts';
import { buildReferralLink, getUserReferralCode } from '../utils/referral.ts';
import { roundCurrency } from '../services/financialEngine.ts';

interface ReferralViewProps {
  setActiveTab?: (tab: string) => void;
}

export const ReferralView: React.FC<ReferralViewProps> = () => {
  const { userProfile, wallet } = useAuth();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [commissions, setCommissions] = useState<ReferralCommission[]>([]);

  const currentUid = userProfile?.uid;
  const referralCode = getUserReferralCode(currentUid, userProfile?.referralCode) || 'PARTNER';
  const referralLink = buildReferralLink(referralCode);

  useEffect(() => {
    if (!currentUid || !auth.currentUser) {
      setReferrals([]);
      setCommissions([]);
      return;
    }

    const refsQ = query(collection(db, 'referrals'), where('referrerUid', '==', currentUid));
    const unsubRefs = onSnapshot(
      refsQ,
      (snap) => {
        const list: ReferralRecord[] = [];
        snap.forEach((d) => list.push(d.data() as ReferralRecord));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReferrals(list);
      },
      (err) => console.warn('Referrals snapshot notice:', err.message)
    );

    const commsQ = query(
      collection(db, 'referralCommissions'),
      where('referrerUid', '==', currentUid)
    );
    const unsubComms = onSnapshot(
      commsQ,
      (snap) => {
        const list: ReferralCommission[] = [];
        snap.forEach((d) => list.push(d.data() as ReferralCommission));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setCommissions(list);
      },
      (err) => console.warn('Referral commissions snapshot notice:', err.message)
    );

    return () => {
      unsubRefs();
      unsubComms();
    };
  }, [currentUid]);

  const stats = useMemo(() => {
    const directPartners = referrals.filter((r) => r.tier === 1).length;
    const subNetworkPartners = referrals.filter((r) => r.tier > 1).length;
    const totalCommissionCredited = roundCurrency(
      referrals.reduce((acc, r) => acc + (r.commissionEarned || 0), 0)
    );
    const pendingCommission = roundCurrency(
      commissions
        .filter((c) => c.status === 'pending')
        .reduce((acc, c) => acc + (c.commissionAmount || 0), 0)
    );
    const activeAllocations = referrals.reduce(
      (acc, r) => acc + (r.activeAllocationsCount || 0),
      0
    );
    const activePartnersCount = referrals.filter((r) => r.status === 'active').length;

    return {
      directPartners,
      subNetworkPartners,
      totalCommissionCredited,
      pendingCommission,
      activeAllocations,
      activePartnersCount,
    };
  }, [referrals, commissions]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    confetti({
      particleCount: 40,
      spread: 50,
      origin: { y: 0.6 },
    });
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShare = (platform: 'whatsapp' | 'telegram' | 'twitter') => {
    const text = encodeURIComponent(
      `Join Indexa Capital with my partnership link and earn 5% daily returns on crypto investments: ${referralLink}`
    );
    let url = '';
    if (platform === 'whatsapp') {
      url = `https://api.whatsapp.com/send?text=${text}`;
    } else if (platform === 'telegram') {
      url = `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent('Join Indexa Capital for 5% daily crypto term yields')}`;
    } else if (platform === 'twitter') {
      url = `https://twitter.com/intent/tweet?text=${text}`;
    }
    window.open(url, '_blank');
  };

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 text-[#F4F4F5] max-w-5xl mx-auto pb-8">
      {/* Top Banner: Partnership Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-xl bg-[#222226] text-white">
                <Users className="w-4 h-4 text-[#4ADE80]" />
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Referral &amp; Partnership
              </h1>
              <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                10% Direct Commission
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] max-w-xl">
              Invite colleagues and investors to Indexa Capital. Earn instant 10% commission on every approved deposit and contract activation made through your referral link.
            </p>
          </div>

          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex sm:flex-col justify-between items-start sm:items-end gap-1 shrink-0">
            <span className="text-[11px] text-[#8E8E93] font-medium">Available Balance</span>
            <span className="text-lg sm:text-2xl text-white font-bold tabular-nums">
              ${(wallet?.availableBalance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Referral Link & Code Share Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
            Your Unique Partner Link &amp; Code
          </h2>
          <span className="text-[11px] text-[#4ADE80]">Live Attribution Active</span>
        </div>

        {/* Link Input Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              readOnly
              value={referralLink}
              className="w-full bg-[#101012] border border-[#242428] rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#D4D4D8] focus:outline-none select-all"
            />
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2.5 rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 shadow-sm"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Referral Link</span>
              </>
            )}
          </button>
        </div>

        {/* Referral Code & Social Share Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1F1F24]">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#8E8E93]">Partner Code:</span>
            <span className="font-mono text-xs font-bold text-white bg-[#101012] border border-[#242428] px-2.5 py-1 rounded-lg">
              {referralCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="p-1.5 rounded-lg bg-[#18181A] hover:bg-[#222226] text-[#A1A1AA] hover:text-white transition cursor-pointer"
              title="Copy Code"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Social Quick Share */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#71717A] hidden sm:inline">Share on:</span>
            <button
              type="button"
              onClick={() => handleShare('whatsapp')}
              className="text-[11px] font-medium bg-[#101012] hover:bg-[#18181B] text-[#D4D4D8] hover:text-white border border-[#242428] px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => handleShare('telegram')}
              className="text-[11px] font-medium bg-[#101012] hover:bg-[#18181B] text-[#D4D4D8] hover:text-white border border-[#242428] px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              Telegram
            </button>
            <button
              type="button"
              onClick={() => handleShare('twitter')}
              className="text-[11px] font-medium bg-[#101012] hover:bg-[#18181B] text-[#D4D4D8] hover:text-white border border-[#242428] px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              X (Twitter)
            </button>
          </div>
        </div>
      </div>

      {/* 4 Live Partnership Performance Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-3.5 sm:p-4 shadow-md">
          <span className="text-[11px] text-[#8E8E93] block font-medium">Total Commission</span>
          <span className="text-lg sm:text-2xl text-[#4ADE80] font-bold tabular-nums mt-1 block">
            ${stats.totalCommissionCredited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-[#71717A] mt-0.5 block">
            {stats.pendingCommission > 0
              ? `$${stats.pendingCommission.toLocaleString(undefined, { minimumFractionDigits: 2 })} pending settlement`
              : 'Lifetime referral payout'}
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-3.5 sm:p-4 shadow-md">
          <span className="text-[11px] text-[#8E8E93] block font-medium">Direct Partners</span>
          <span className="text-lg sm:text-2xl text-white font-bold tabular-nums mt-1 block">
            {stats.directPartners}
          </span>
          <span className="text-[10px] text-[#71717A] mt-0.5 block">
            {stats.subNetworkPartners > 0
              ? `+${stats.subNetworkPartners} Tier 2/3 sub-affiliates`
              : 'Registered via your link'}
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-3.5 sm:p-4 shadow-md">
          <span className="text-[11px] text-[#8E8E93] block font-medium">Active Allocations</span>
          <span className="text-lg sm:text-2xl text-white font-bold tabular-nums mt-1 block">
            {stats.activeAllocations > 0 ? stats.activeAllocations : stats.activePartnersCount}
          </span>
          <span className="text-[10px] text-[#71717A] mt-0.5 block">
            {stats.activePartnersCount} funded partner{stats.activePartnersCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-3.5 sm:p-4 shadow-md">
          <span className="text-[11px] text-[#8E8E93] block font-medium">Commission Rate</span>
          <span className="text-lg sm:text-2xl text-white font-bold tabular-nums mt-1 block">
            10.00%
          </span>
          <span className="text-[10px] text-[#4ADE80] mt-0.5 block">Instant balance credit</span>
        </div>
      </div>

      {/* Multi-Tier Partnership Structure */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl">
        <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide mb-3">
          Partnership Commission Tiers
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[#101012] border border-[#242428] p-3.5 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-white">Tier 1: Direct Referrals</span>
                <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                  10.00%
                </span>
              </div>
              <p className="text-[11px] text-[#8E8E93]">
                Paid immediately when any investor signs up via your link and completes a deposit or plan activation.
              </p>
            </div>
          </div>

          <div className="bg-[#101012] border border-[#242428] p-3.5 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-white">Tier 2: Sub-Affiliates</span>
                <span className="text-[10px] bg-[#1A1A22] border border-[#2E2E3A] text-purple-300 font-semibold px-2 py-0.5 rounded-full">
                  3.00%
                </span>
              </div>
              <p className="text-[11px] text-[#8E8E93]">
                Second-line network commission paid when your referred partners invite other investors.
              </p>
            </div>
          </div>

          <div className="bg-[#101012] border border-[#242428] p-3.5 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-white">Tier 3: Syndicate Bonus</span>
                <span className="text-[10px] bg-[#221D17] border border-[#3E2F20] text-amber-300 font-semibold px-2 py-0.5 rounded-full">
                  2.00%
                </span>
              </div>
              <p className="text-[11px] text-[#8E8E93]">
                High-volume network volume incentive for institutional partner accounts.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Invited Partners Ledger Table */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
            Referred Partners ({referrals.length})
          </h3>
          <span className="text-[11px] text-[#8E8E93]">Real-time Network Ledger</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#222226] text-[#71717A] text-[10px]">
                <th className="pb-2 pr-3 font-medium">Partner</th>
                <th className="pb-2 pr-3 font-medium">Tier</th>
                <th className="pb-2 pr-3 font-medium">Total Volume</th>
                <th className="pb-2 pr-3 font-medium">Commission Earned</th>
                <th className="pb-2 pr-3 font-medium">Status</th>
                <th className="pb-2 font-medium text-right">Registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1C1F]">
              {referrals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#71717A] text-xs">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Users className="w-5 h-5 text-[#3F3F46]" />
                      <span className="text-white font-medium">No referred partners yet</span>
                      <span className="text-[11px] text-[#71717A] max-w-sm">
                        Copy your partner link above and share it with investors to start tracking signups and accumulating 10% instant commissions.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                referrals.map((r) => {
                  const totalVol = roundCurrency((r.totalDepositedVolume || 0) + (r.totalInvestedVolume || 0));
                  return (
                    <tr key={r.referralId} className="hover:bg-[#19191D] transition">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="font-semibold text-white block">{r.referredName}</span>
                        <span className="text-[10px] font-mono text-[#71717A]">
                          {r.referredPartnerCode} · {r.referredMaskedEmail}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            r.tier === 1
                              ? 'bg-[#18261E] border-[#234A31] text-[#4ADE80]'
                              : r.tier === 2
                              ? 'bg-[#1A1A22] border-[#2E2E3A] text-purple-300'
                              : 'bg-[#221D17] border-[#3E2F20] text-amber-300'
                          }`}
                        >
                          Tier {r.tier} ({r.commissionRate}%)
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-white whitespace-nowrap">
                        ${totalVol.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums font-semibold text-[#4ADE80] whitespace-nowrap">
                        +${(r.commissionEarned || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            r.status === 'active'
                              ? 'bg-[#18261E] border-[#234A31] text-[#4ADE80]'
                              : 'bg-[#1C1C21] border-[#2E2E36] text-[#D4D4D8]'
                          }`}
                        >
                          {r.status === 'active' ? 'Funded / Active' : 'Registered'}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                        {new Date(r.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Commission Payout Events */}
      {commissions.length > 0 && (
        <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
              Commission Ledger ({commissions.length})
            </h3>
            <span className="text-[11px] text-[#8E8E93]">Deposit &amp; Contract Attribution</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#222226] text-[#71717A] text-[10px]">
                  <th className="pb-2 pr-3 font-medium">Partner</th>
                  <th className="pb-2 pr-3 font-medium">Source</th>
                  <th className="pb-2 pr-3 font-medium">Base Amount</th>
                  <th className="pb-2 pr-3 font-medium">Commission</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1C1F]">
                {commissions.map((c) => (
                  <tr key={c.commissionId} className="hover:bg-[#19191D] transition">
                    <td className="py-2.5 pr-3 font-medium text-white whitespace-nowrap">
                      {c.referredName}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[#A1A1AA] capitalize">
                      {c.sourceType} · Tier {c.tier} ({c.ratePercent}%)
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-[#D4D4D8] whitespace-nowrap">
                      ${c.sourceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-[#4ADE80] whitespace-nowrap">
                      +${c.commissionAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {c.status === 'credited' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#4ADE80]">
                          <CheckCircle2 className="w-3 h-3" />
                          Credited
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                          <Clock className="w-3 h-3" />
                          Pending Review
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                      {new Date(c.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
