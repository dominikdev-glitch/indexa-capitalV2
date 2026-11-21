import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  RotateCcw,
  Save,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  OFFICIAL_CRYPTO_WALLETS,
  StandardDepositWalletsMeta,
  saveStandardDepositWallets,
  subscribeStandardDepositWallets,
} from '../../services/financialEngine.ts';

interface AdminWalletsPageProps {
  adminId: string;
  onNotify: (success: string | null, error: string | null) => void;
}

export const AdminWalletsPage: React.FC<AdminWalletsPageProps> = ({
  adminId,
  onNotify,
}) => {
  const [draftAddresses, setDraftAddresses] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    OFFICIAL_CRYPTO_WALLETS.forEach((w) => {
      initial[w.id] = w.address;
    });
    return initial;
  });
  const [savedAddresses, setSavedAddresses] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    OFFICIAL_CRYPTO_WALLETS.forEach((w) => {
      initial[w.id] = w.address;
    });
    return initial;
  });
  const [meta, setMeta] = useState<StandardDepositWalletsMeta | undefined>(undefined);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeStandardDepositWallets((wallets, nextMeta) => {
      const nextMap: Record<string, string> = {};
      wallets.forEach((w) => {
        nextMap[w.id] = w.address;
      });
      setSavedAddresses(nextMap);
      setDraftAddresses((prev) => {
        // Keep unsaved edits if the user has already modified fields, otherwise sync live DB state
        if (!isLoaded) return nextMap;
        const nextDraft: Record<string, string> = { ...prev };
        OFFICIAL_CRYPTO_WALLETS.forEach((w) => {
          if (prev[w.id] === savedAddresses[w.id]) {
            nextDraft[w.id] = nextMap[w.id];
          }
        });
        return nextDraft;
      });
      setMeta(nextMeta);
      setIsLoaded(true);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasUnsavedChanges = useMemo(() => {
    return OFFICIAL_CRYPTO_WALLETS.some(
      (w) => (draftAddresses[w.id] || '').trim() !== (savedAddresses[w.id] || '').trim()
    );
  }, [draftAddresses, savedAddresses]);

  const customizedCount = useMemo(() => {
    return OFFICIAL_CRYPTO_WALLETS.filter(
      (w) => (savedAddresses[w.id] || '').trim() !== w.address
    ).length;
  }, [savedAddresses]);

  const handleCopy = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleResetCoin = (id: string, defaultAddr: string) => {
    setDraftAddresses((prev) => ({ ...prev, [id]: defaultAddr }));
  };

  const handleResetAllDefaults = () => {
    const defaults: Record<string, string> = {};
    OFFICIAL_CRYPTO_WALLETS.forEach((w) => {
      defaults[w.id] = w.address;
    });
    setDraftAddresses(defaults);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onNotify(null, null);

    for (const w of OFFICIAL_CRYPTO_WALLETS) {
      const val = (draftAddresses[w.id] || '').trim();
      if (!val) {
        onNotify(null, `${w.name} address cannot be empty.`);
        return;
      }
      if (val.length < 12) {
        onNotify(null, `${w.name} address looks too short (${val.length} chars).`);
        return;
      }
    }

    setIsSaving(true);
    try {
      const normalized: Record<string, string> = {};
      OFFICIAL_CRYPTO_WALLETS.forEach((w) => {
        normalized[w.id] = (draftAddresses[w.id] || '').trim();
      });

      await saveStandardDepositWallets({
        addresses: normalized,
        adminId,
      });

      setSavedAddresses(normalized);
      onNotify('Deposit wallet addresses updated in database and live for users.', null);
    } catch (err: unknown) {
      onNotify(
        null,
        err instanceof Error ? err.message : 'Failed to save deposit wallets.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Deposit Wallets</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Deposit Wallets
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Manage the live receiving addresses stored in the database for user deposits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetAllDefaults}
            className="text-xs bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 font-medium cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load Default Addresses</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Coins</span>
          <span className="text-xl font-bold text-white font-mono tabular-nums mt-1 block">
            {OFFICIAL_CRYPTO_WALLETS.length} Networks
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Database Status</span>
          <span className="text-sm font-bold text-[#4ADE80] mt-1.5 block">
            {customizedCount > 0
              ? `${customizedCount} custom address${customizedCount === 1 ? '' : 'es'} live`
              : 'Synced with standard addresses'}
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Last Updated</span>
          <span className="text-xs font-mono text-[#D4D4D8] mt-1.5 block">
            {meta?.updatedAt
              ? new Date(meta.updatedAt).toLocaleString()
              : 'Initial system defaults'}
          </span>
        </div>
      </div>

      {/* Editable Wallet Form */}
      <form
        onSubmit={handleSave}
        className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#222226]">
          <div className="flex items-center gap-2">
            <WalletIcon className="w-4 h-4 text-[#D4D4D8]" />
            <h2 className="text-sm font-bold text-white">Receiving Crypto Addresses</h2>
          </div>
          {hasUnsavedChanges && (
            <span className="text-xs text-amber-400 font-medium">
              You have unsaved changes
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {OFFICIAL_CRYPTO_WALLETS.map((w) => {
            const currentVal = draftAddresses[w.id] ?? '';
            const isModified = currentVal.trim() !== (savedAddresses[w.id] || '').trim();
            const isDefault = currentVal.trim() === w.address;

            return (
              <div
                key={w.id}
                className="bg-[#0E0E10] border border-[#242428] rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: w.color }}
                    />
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-white truncate">{w.name}</h3>
                      <span className="text-[11px] text-[#71717A] block truncate">
                        {w.network} · Min ${w.minDepositUsd}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isModified && (
                      <span className="text-[10px] font-semibold text-amber-400">
                        Edited
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(w.id, currentVal)}
                      className="p-1.5 rounded-lg bg-[#18181B] hover:bg-[#222228] border border-[#28282E] text-[#A1A1AA] hover:text-white transition cursor-pointer"
                      title="Copy address"
                      aria-label={`Copy ${w.name} address`}
                    >
                      {copiedId === w.id ? (
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => handleResetCoin(w.id, w.address)}
                        className="px-2 py-1 rounded-lg bg-[#18181B] hover:bg-[#222228] border border-[#28282E] text-[10px] font-medium text-[#A1A1AA] hover:text-white transition cursor-pointer"
                        title="Reset to default address"
                      >
                        Default
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  value={currentVal}
                  onChange={(e) =>
                    setDraftAddresses((prev) => ({
                      ...prev,
                      [w.id]: e.target.value,
                    }))
                  }
                  placeholder={`Enter ${w.symbol} deposit address`}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full bg-[#09090B] border border-[#26262C] focus:border-white rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-[#52525B] focus:outline-none transition"
                />

                <div className="text-[10px] text-[#71717A] font-mono truncate">
                  Default: {w.address}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#222226]">
          <p className="text-xs text-[#8E8E93]">
            Saving updates the live database deposit wallets used across user accounts immediately.
          </p>
          <button
            type="submit"
            disabled={isSaving}
            className="bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] font-bold text-xs px-5 py-2.5 rounded-xl transition inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving Wallets...' : 'Save Deposit Wallets'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
