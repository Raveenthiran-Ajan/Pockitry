import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownRight,
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { db, type Investment, type InvestmentAssetType } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import { formatCurrency, formatDate, getTodayISO } from '../../utils/formatters';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { EmptyState } from '../../components/ui/EmptyState';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';

interface InvestmentMetrics {
  isSold: boolean;
  isPartial: boolean;
  remainingShares: number;
  costOfSold: number;
  profit: number;
  returnPct: number;
}

export function calculateInvestmentMetrics(inv: {
  assetType?: InvestmentAssetType;
  buyShares: number;
  investedAmount: number;
  sellShares?: number;
  soldAmount?: number;
}): InvestmentMetrics {
  const hasSale = inv.soldAmount !== undefined && inv.soldAmount >= 0 && (inv.sellShares === undefined || inv.sellShares > 0);

  if (!hasSale) {
    return {
      isSold: false,
      isPartial: false,
      remainingShares: inv.buyShares,
      costOfSold: 0,
      profit: 0,
      returnPct: 0,
    };
  }

  const sellShares = inv.sellShares ?? inv.buyShares;
  const soldAmount = inv.soldAmount ?? 0;
  const canPartial = (inv.assetType ?? 'shares') !== 'fd' && inv.buyShares > 0;
  const effectiveSoldShares = canPartial ? Math.min(sellShares, inv.buyShares) : inv.buyShares;
  const costOfSold = canPartial
    ? (inv.investedAmount / inv.buyShares) * effectiveSoldShares
    : inv.investedAmount;
  const profit = soldAmount - costOfSold;
  const returnPct = costOfSold > 0 ? (profit / costOfSold) * 100 : 0;
  const remainingShares = canPartial ? Math.max(0, inv.buyShares - sellShares) : 0;

  return {
    isSold: true,
    isPartial: remainingShares > 0,
    remainingShares,
    costOfSold,
    profit,
    returnPct,
  };
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatQty(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString('en-US')
    : n.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

interface AssetTypeMeta {
  id: InvestmentAssetType;
  label: string;
  badgeClass: string;
  nameLabel: string;
  namePlaceholder: string;
  buySectionTitle: string;
  saleSectionTitle: string;
  buyDateLabel: string;
  saleDateLabel: string;
  investedLabel: string;
  soldLabel: string;
  qtyUnit?: string;
}

const ASSET_TYPES: AssetTypeMeta[] = [
  {
    id: 'shares',
    label: 'Shares',
    badgeClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    nameLabel: 'Share Name',
    namePlaceholder: 'e.g., JKH.N0000, AAPL, COMB',
    buySectionTitle: 'Buy Details',
    saleSectionTitle: 'Sale Details (Optional)',
    buyDateLabel: 'Buy Date',
    saleDateLabel: 'Sale Date',
    investedLabel: 'Invested Amount',
    soldLabel: 'Sold Amount',
  },
  {
    id: 'gold',
    label: 'Gold',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    nameLabel: 'Gold Item / Carat',
    namePlaceholder: 'e.g., 22K Coin, Sovereign, Chain',
    buySectionTitle: 'Purchase Details',
    saleSectionTitle: 'Sale Details (Optional)',
    buyDateLabel: 'Purchase Date',
    saleDateLabel: 'Sale Date',
    investedLabel: 'Total Amount Paid',
    soldLabel: 'Total Amount Received',
    qtyUnit: 'g',
  },
  {
    id: 'land',
    label: 'Land',
    badgeClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    nameLabel: 'Property / Plot Name',
    namePlaceholder: 'e.g., Kandy 10P Plot, Home Land',
    buySectionTitle: 'Purchase Details',
    saleSectionTitle: 'Sale Details (Optional)',
    buyDateLabel: 'Purchase Date',
    saleDateLabel: 'Sale Date',
    investedLabel: 'Purchase Price (Total)',
    soldLabel: 'Sale Price (Total)',
  },
  {
    id: 'fd',
    label: 'FD',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    nameLabel: 'Bank / Plan Name',
    namePlaceholder: 'e.g., Commercial Bank 1Y FD',
    buySectionTitle: 'Deposit Details',
    saleSectionTitle: 'Maturity / Closed (Optional)',
    buyDateLabel: 'Start Date',
    saleDateLabel: 'Maturity Date',
    investedLabel: 'Deposit Amount',
    soldLabel: 'Maturity / Received Amount',
  },
  {
    id: 'other',
    label: 'Other',
    badgeClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    nameLabel: 'Asset Name',
    namePlaceholder: 'e.g., Mutual Fund, Crypto, Vehicle',
    buySectionTitle: 'Buy Details',
    saleSectionTitle: 'Sale Details (Optional)',
    buyDateLabel: 'Buy Date',
    saleDateLabel: 'Sale Date',
    investedLabel: 'Total Invested',
    soldLabel: 'Total Sold',
  },
];

const ASSET_TYPE_MAP = new Map<InvestmentAssetType, AssetTypeMeta>(
  ASSET_TYPES.map((t) => [t.id, t]),
);

function getAssetMeta(type?: InvestmentAssetType): AssetTypeMeta {
  return ASSET_TYPE_MAP.get(type ?? 'shares') ?? ASSET_TYPES[0];
}

interface InvestmentsViewProps {
  addTrigger?: number;
}

export function InvestmentsView({ addTrigger = 0 }: InvestmentsViewProps) {
  const { settings } = useSettings();
  const investments =
    useLiveQuery(() => db.investments.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const [filter, setFilter] = useState<'all' | 'holding' | 'sold'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Form fields
  const [assetType, setAssetType] = useState<InvestmentAssetType>('shares');
  const [shareName, setShareName] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [buyDate, setBuyDate] = useState(getTodayISO());
  const [buyShares, setBuyShares] = useState('');
  const [investedAmount, setInvestedAmount] = useState('');
  const [investedManual, setInvestedManual] = useState(false);

  const [sellPrice, setSellPrice] = useState('');
  const [sellDate, setSellDate] = useState(getTodayISO());
  const [sellShares, setSellShares] = useState('');
  const [soldAmount, setSoldAmount] = useState('');
  const [soldManual, setSoldManual] = useState(false);

  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearErr = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const errBorder = (field: string) =>
    errors[field] ? 'border-[var(--status-expense)]' : 'border-[var(--border-subtle)]';

  const renderErr = (field: string) =>
    errors[field] ? (
      <p className="text-[11px] font-semibold text-[var(--status-expense)] mt-1">{errors[field]}</p>
    ) : null;

  const activeMeta = getAssetMeta(assetType);

  const summary = useMemo(() => {
    let totalInvested = 0;
    let totalSold = 0;
    let totalCostOfSold = 0;
    let totalProfit = 0;
    let holdingCount = 0;
    let soldCount = 0;

    for (const inv of investments) {
      totalInvested += inv.investedAmount;
      const m = calculateInvestmentMetrics(inv);
      if (m.isSold) {
        totalSold += inv.soldAmount ?? 0;
        totalCostOfSold += m.costOfSold;
        totalProfit += m.profit;
        if (m.isPartial) holdingCount += 1;
        else soldCount += 1;
      } else {
        holdingCount += 1;
      }
    }

    const overallReturnPct = totalCostOfSold > 0 ? (totalProfit / totalCostOfSold) * 100 : 0;
    return { totalInvested, totalSold, totalProfit, overallReturnPct, holdingCount, soldCount };
  }, [investments]);

  const filteredInvestments = useMemo(() => {
    return investments.filter((inv) => {
      const m = calculateInvestmentMetrics(inv);
      if (filter === 'holding') return !m.isSold || m.isPartial;
      if (filter === 'sold') return m.isSold;
      return true;
    });
  }, [investments, filter]);

  const openModal = (inv?: Investment) => {
    setErrors({});
    setConfirmDeleteId(null);
    if (inv) {
      const type = inv.assetType ?? 'shares';
      setEditing(inv);
      setAssetType(type);
      setShareName(inv.shareName);
      setBuyPrice(type === 'shares' ? String(inv.buyPrice) : '');
      setBuyDate(inv.buyDate);
      setBuyShares(type === 'fd' ? '' : inv.buyShares > 0 ? String(inv.buyShares) : '');
      setInvestedAmount(String(inv.investedAmount));
      setInvestedManual(
        type === 'shares' ? Math.abs(inv.investedAmount - inv.buyPrice * inv.buyShares) > 0.01 : true,
      );
      setSellPrice(type === 'shares' && inv.sellPrice !== undefined ? String(inv.sellPrice) : '');
      setSellDate(inv.sellDate ?? getTodayISO());
      setSellShares(type === 'fd' ? '' : inv.sellShares !== undefined ? String(inv.sellShares) : '');
      setSoldAmount(inv.soldAmount !== undefined ? String(inv.soldAmount) : '');
      setSoldManual(
        type === 'shares' && inv.sellPrice !== undefined && inv.sellShares !== undefined && inv.soldAmount !== undefined
          ? Math.abs(inv.soldAmount - inv.sellPrice * inv.sellShares) > 0.01
          : true,
      );
      setNote(inv.note ?? '');
    } else {
      setEditing(null);
      setAssetType('shares');
      setShareName('');
      setBuyPrice('');
      setBuyDate(getTodayISO());
      setBuyShares('');
      setInvestedAmount('');
      setInvestedManual(false);
      setSellPrice('');
      setSellDate(getTodayISO());
      setSellShares('');
      setSoldAmount('');
      setSoldManual(false);
      setNote('');
    }
    setModalOpen(true);
  };

  useEffect(() => {
    if (addTrigger > 0) {
      openModal();
    }
  }, [addTrigger]);

  const handleSelectAssetType = (next: InvestmentAssetType) => {
    setAssetType(next);
    setErrors({});
    if (next === 'shares') {
      setInvestedManual(false);
      setSoldManual(false);
    }
  };

  const handleBuyPriceChange = (val: string) => {
    setBuyPrice(val);
    if (assetType === 'shares' && !investedManual) {
      const p = parseFloat(val);
      const s = parseFloat(buyShares);
      if (!Number.isNaN(p) && !Number.isNaN(s) && p > 0 && s > 0) {
        setInvestedAmount(String(roundMoney(p * s)));
      }
    }
  };

  const handleBuySharesChange = (val: string) => {
    setBuyShares(val);
    if (assetType === 'shares' && !investedManual) {
      const p = parseFloat(buyPrice);
      const s = parseFloat(val);
      if (!Number.isNaN(p) && !Number.isNaN(s) && p > 0 && s > 0) {
        setInvestedAmount(String(roundMoney(p * s)));
      }
    }
  };

  const handleSellPriceChange = (val: string) => {
    setSellPrice(val);
    if (assetType === 'shares' && !soldManual) {
      const p = parseFloat(val);
      const s = parseFloat(sellShares);
      if (!Number.isNaN(p) && !Number.isNaN(s) && p > 0 && s > 0) {
        setSoldAmount(String(roundMoney(p * s)));
      }
    }
  };

  const handleSellSharesChange = (val: string) => {
    setSellShares(val);
    if (assetType === 'shares' && !soldManual) {
      const p = parseFloat(sellPrice);
      const s = parseFloat(val);
      if (!Number.isNaN(p) && !Number.isNaN(s) && p > 0 && s > 0) {
        setSoldAmount(String(roundMoney(p * s)));
      }
    }
  };

  // Live calculation preview inside the modal
  const livePreview = useMemo(() => {
    const invAmt = parseFloat(investedAmount);
    const sAmt = parseFloat(soldAmount);
    if (Number.isNaN(invAmt) || invAmt <= 0 || Number.isNaN(sAmt) || sAmt < 0) {
      return null;
    }
    const bQtyRaw = parseFloat(buyShares);
    const sQtyRaw = parseFloat(sellShares);
    const bQty = assetType === 'fd' ? 1 : Number.isNaN(bQtyRaw) || bQtyRaw <= 0 ? 1 : bQtyRaw;
    const sQty = assetType === 'fd' ? 1 : Number.isNaN(sQtyRaw) || sQtyRaw <= 0 ? bQty : sQtyRaw;

    if (assetType === 'shares' && (Number.isNaN(bQtyRaw) || bQtyRaw <= 0 || Number.isNaN(sQtyRaw) || sQtyRaw <= 0)) {
      return null;
    }
    return calculateInvestmentMetrics({
      assetType,
      buyShares: bQty,
      investedAmount: invAmt,
      sellShares: sQty,
      soldAmount: sAmt,
    });
  }, [assetType, buyShares, investedAmount, sellShares, soldAmount]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const trimmedName = shareName.trim();
    const invAmt = parseFloat(investedAmount);

    if (!trimmedName) {
      nextErrors.shareName = 'Required';
    }

    let finalBuyPrice = 0;
    let finalBuyShares = 1;

    if (assetType === 'shares') {
      const p = parseFloat(buyPrice);
      const s = parseFloat(buyShares);
      if (Number.isNaN(p) || p <= 0) {
        nextErrors.buyPrice = 'Enter valid value';
      }
      if (Number.isNaN(s) || s <= 0) {
        nextErrors.buyShares = 'Enter valid shares';
      }
      finalBuyPrice = p;
      finalBuyShares = s;
    } else if (assetType === 'gold') {
      const g = parseFloat(buyShares);
      if (Number.isNaN(g) || g <= 0) {
        nextErrors.buyShares = 'Enter weight in grams';
      }
      finalBuyShares = g;
    } else if (assetType === 'land' || assetType === 'other') {
      const q = buyShares.trim() === '' ? 1 : parseFloat(buyShares);
      if (Number.isNaN(q) || q <= 0) {
        nextErrors.buyShares = assetType === 'land' ? 'Enter valid size' : 'Enter valid quantity';
      }
      finalBuyShares = q;
    }

    if (Number.isNaN(invAmt) || invAmt <= 0) {
      nextErrors.investedAmount = 'Enter valid amount';
    }

    if (!nextErrors.investedAmount && !nextErrors.buyShares && assetType !== 'shares') {
      finalBuyPrice = roundMoney(invAmt / finalBuyShares);
    }

    const hasAnySaleInput =
      soldAmount.trim() !== '' ||
      (assetType === 'shares' && (sellPrice.trim() !== '' || sellShares.trim() !== '')) ||
      (assetType !== 'fd' && sellShares.trim() !== '');

    let finalSellPrice: number | undefined;
    let finalSellShares: number | undefined;
    let finalSoldAmount: number | undefined;
    let finalSellDate: string | undefined;

    if (hasAnySaleInput) {
      const sAmt = parseFloat(soldAmount);

      if (assetType === 'shares') {
        const sp = parseFloat(sellPrice);
        const ss = parseFloat(sellShares);
        if (Number.isNaN(sp) || sp <= 0) {
          nextErrors.sellPrice = 'Enter valid value';
        }
        if (Number.isNaN(ss) || ss <= 0) {
          nextErrors.sellShares = 'Enter valid shares';
        } else if (!nextErrors.buyShares && ss > finalBuyShares) {
          nextErrors.sellShares = 'Exceeds bought shares';
        }
        finalSellPrice = sp;
        finalSellShares = ss;
      } else if (assetType === 'gold') {
        const sg = sellShares.trim() === '' ? finalBuyShares : parseFloat(sellShares);
        if (Number.isNaN(sg) || sg <= 0) {
          nextErrors.sellShares = 'Enter valid weight';
        } else if (!nextErrors.buyShares && sg > finalBuyShares) {
          nextErrors.sellShares = 'Exceeds bought weight';
        }
        finalSellShares = sg;
      } else if (assetType === 'land' || assetType === 'other') {
        const sq = sellShares.trim() === '' ? finalBuyShares : parseFloat(sellShares);
        if (Number.isNaN(sq) || sq <= 0) {
          nextErrors.sellShares = 'Enter valid quantity';
        } else if (!nextErrors.buyShares && sq > finalBuyShares) {
          nextErrors.sellShares = 'Exceeds bought quantity';
        }
        finalSellShares = sq;
      } else {
        finalSellShares = 1;
      }

      if (Number.isNaN(sAmt) || sAmt < 0) {
        nextErrors.soldAmount = 'Enter valid amount';
      }

      if (!nextErrors.soldAmount) {
        finalSoldAmount = roundMoney(sAmt);
        if (assetType !== 'shares' && finalSellShares && finalSellShares > 0) {
          finalSellPrice = roundMoney(finalSoldAmount / finalSellShares);
        }
      }
      finalSellDate = sellDate || getTodayISO();
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    const payload: Omit<Investment, 'id'> = {
      assetType,
      shareName: trimmedName,
      buyPrice: finalBuyPrice,
      buyDate: buyDate || getTodayISO(),
      buyShares: finalBuyShares,
      investedAmount: roundMoney(invAmt),
      sellPrice: finalSellPrice,
      sellDate: finalSellDate,
      sellShares: finalSellShares,
      soldAmount: finalSoldAmount,
      note: note.trim() || undefined,
      createdAt: editing?.createdAt ?? Date.now(),
    };

    if (editing?.id) {
      await db.investments.update(editing.id, payload);
    } else {
      await db.investments.add(payload);
    }
    setModalOpen(false);
  };

  const handleDelete = async (id: number) => {
    await db.investments.delete(id);
    setConfirmDeleteId(null);
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Portfolio Summary Card */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)] flex items-center justify-center">
              {summary.totalProfit >= 0 ? (
                <TrendingUp className="w-5 h-5" />
              ) : (
                <TrendingDown className="w-5 h-5" />
              )}
            </span>
            <div>
              <h2 className="font-display text-sm font-bold">Assets</h2>
              <p className="text-[12.5px] text-[var(--text-muted)]">
                {summary.holdingCount} holding • {summary.soldCount} sold
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openModal()}
            className="px-3 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Add Asset
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]">
            <p className="text-[11.5px] text-[var(--text-muted)] font-medium">Total Invested</p>
            <p className="font-display text-sm font-bold tabular-nums mt-0.5">
              {formatCurrency(summary.totalInvested, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]">
            <p className="text-[11.5px] text-[var(--text-muted)] font-medium">Total Received</p>
            <p className="font-display text-sm font-bold tabular-nums mt-0.5">
              {formatCurrency(summary.totalSold, settings.currency)}
            </p>
          </div>
        </div>

        <div
          className={`rounded-xl p-3 flex items-center justify-between ${
            summary.totalProfit >= 0
              ? 'bg-[var(--status-income)]/10 text-[var(--status-income)]'
              : 'bg-[var(--status-expense)]/10 text-[var(--status-expense)]'
          }`}
        >
          <div>
            <p className="text-[11.5px] font-medium opacity-85">Realized Profit / Loss</p>
            <p className="font-display text-base font-bold tabular-nums">
              {summary.totalProfit >= 0 ? '+' : ''}
              {formatCurrency(summary.totalProfit, settings.currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11.5px] font-medium opacity-85">Return %</p>
            <p className="font-display text-base font-bold tabular-nums inline-flex items-center gap-0.5">
              {summary.totalProfit >= 0 ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownRight className="w-4 h-4" />
              )}
              {summary.overallReturnPct >= 0 ? '+' : ''}
              {summary.overallReturnPct.toFixed(2)}%
            </p>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      {investments.length > 0 && (
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${investments.length})` },
              { id: 'holding', label: `Holding (${summary.holdingCount})` },
              { id: 'sold', label: `Sold (${summary.soldCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                filter === item.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Assets List */}
      {filteredInvestments.length === 0 ? (
        <EmptyState
          icon={<TrendingUp className="w-6 h-6" />}
          title={investments.length === 0 ? 'No assets tracked yet' : 'No matching assets'}
          description={
            investments.length === 0
              ? 'Track shares, gold, land, FDs, or other assets with buy/sell details and automatic profit & return %.'
              : 'Try switching the filter above to view your other assets.'
          }
          action={
            investments.length === 0 ? (
              <button
                type="button"
                onClick={() => openModal()}
                className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer active:scale-95 transition"
              >
                Add First Asset
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredInvestments.map((inv) => {
            const type = inv.assetType ?? 'shares';
            const meta = getAssetMeta(type);
            const m = calculateInvestmentMetrics(inv);
            const isPositive = m.profit >= 0;

            return (
              <article
                key={inv.id}
                className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold truncate">{inv.shareName}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                          !m.isSold
                            ? 'bg-[var(--status-info)]/12 text-[var(--status-info)]'
                            : m.isPartial
                              ? 'bg-[var(--status-warning)]/12 text-[var(--status-warning)]'
                              : isPositive
                                ? 'bg-[var(--status-income)]/12 text-[var(--status-income)]'
                                : 'bg-[var(--status-expense)]/12 text-[var(--status-expense)]'
                        }`}
                      >
                        {!m.isSold
                          ? type === 'fd'
                            ? 'Active'
                            : 'Holding'
                          : m.isPartial
                            ? `Partial • ${formatQty(m.remainingShares)}${meta.qtyUnit ?? ''} left`
                            : type === 'fd'
                              ? 'Matured'
                              : 'Sold'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal(inv)}
                    aria-label={`Edit ${inv.shareName}`}
                    className="w-8 h-8 rounded-lg bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Buy / Purchase / Deposit Section */}
                <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]/70 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-primary)]">
                    {meta.buySectionTitle}
                  </p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {type === 'shares' && (
                      <>
                        <div>
                          <span className="text-[var(--text-muted)]">Share Value: </span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(inv.buyPrice, settings.currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)]">Shares: </span>
                          <span className="font-semibold tabular-nums">{formatQty(inv.buyShares)}</span>
                        </div>
                      </>
                    )}
                    {type === 'gold' && (
                      <div>
                        <span className="text-[var(--text-muted)]">Weight: </span>
                        <span className="font-semibold tabular-nums">{formatQty(inv.buyShares)} g</span>
                      </div>
                    )}
                    {(type === 'land' || type === 'other') && inv.buyShares > 0 && inv.buyShares !== 1 && (
                      <div>
                        <span className="text-[var(--text-muted)]">{type === 'land' ? 'Size: ' : 'Qty: '}</span>
                        <span className="font-semibold tabular-nums">{formatQty(inv.buyShares)}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-[var(--text-muted)]">
                        {type === 'fd' ? 'Deposit: ' : type === 'gold' ? 'Paid: ' : type === 'land' ? 'Price: ' : 'Invested: '}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(inv.investedAmount, settings.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)]">Date: </span>
                      <span className="font-semibold">{formatDate(inv.buyDate, settings.dateFormat)}</span>
                    </div>
                  </div>
                </div>

                {/* Sale / Maturity Section */}
                {m.isSold ? (
                  <>
                    <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]/70 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        {type === 'fd' ? 'Maturity Details' : 'Sale Details'}
                      </p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        {type === 'shares' && (
                          <>
                            <div>
                              <span className="text-[var(--text-muted)]">Value: </span>
                              <span className="font-semibold tabular-nums">
                                {formatCurrency(inv.sellPrice ?? 0, settings.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[var(--text-muted)]">Shares: </span>
                              <span className="font-semibold tabular-nums">
                                {formatQty(inv.sellShares ?? 0)}
                              </span>
                            </div>
                          </>
                        )}
                        {type === 'gold' && inv.sellShares !== undefined && (
                          <div>
                            <span className="text-[var(--text-muted)]">Sold: </span>
                            <span className="font-semibold tabular-nums">{formatQty(inv.sellShares)} g</span>
                          </div>
                        )}
                        {(type === 'land' || type === 'other') &&
                          inv.sellShares !== undefined &&
                          inv.sellShares !== 1 && (
                            <div>
                              <span className="text-[var(--text-muted)]">{type === 'land' ? 'Size: ' : 'Qty: '}</span>
                              <span className="font-semibold tabular-nums">{formatQty(inv.sellShares)}</span>
                            </div>
                          )}
                        <div>
                          <span className="text-[var(--text-muted)]">
                            {type === 'fd' || type === 'gold' ? 'Received: ' : 'Sold: '}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(inv.soldAmount ?? 0, settings.currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)]">Date: </span>
                          <span className="font-semibold">
                            {inv.sellDate ? formatDate(inv.sellDate, settings.dateFormat) : '-'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Profit & Return % */}
                    <div
                      className={`rounded-xl p-3 flex items-center justify-between ${
                        isPositive
                          ? 'bg-[var(--status-income)]/10 text-[var(--status-income)]'
                          : 'bg-[var(--status-expense)]/10 text-[var(--status-expense)]'
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-semibold opacity-85">
                          {isPositive ? 'Profit' : 'Loss'}
                        </p>
                        <p className="font-display text-sm font-bold tabular-nums">
                          {isPositive ? '+' : ''}
                          {formatCurrency(m.profit, settings.currency)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-semibold opacity-85">Return %</p>
                        <p className="font-display text-sm font-bold tabular-nums inline-flex items-center gap-0.5">
                          {isPositive ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownRight className="w-4 h-4" />
                          )}
                          {isPositive ? '+' : ''}
                          {m.returnPct.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => openModal(inv)}
                    className="w-full py-2.5 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)]/60 transition cursor-pointer"
                  >
                    {type === 'fd'
                      ? '+ Add Maturity Amount to Calculate Profit'
                      : '+ Add Sale Details to Calculate Profit'}
                  </button>
                )}

                {inv.note && (
                  <p className="text-xs text-[var(--text-muted)] italic truncate">{inv.note}</p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Asset Bottom Sheet with Sticky Footer */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Asset' : 'Add Asset'}
        subtitle="Enter buy details now; add sale details anytime"
        footer={
          <div className="flex gap-2.5">
            {editing?.id &&
              (confirmDeleteId === editing.id ? (
                <button
                  type="button"
                  onClick={() => handleDelete(editing.id!)}
                  className="px-4 py-3 rounded-xl bg-[var(--status-expense)] text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(editing.id!)}
                  aria-label="Delete asset"
                  className="px-3.5 py-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] cursor-pointer flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ))}

            <button
              type="submit"
              form="asset-form"
              className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display text-sm font-bold shadow-sm cursor-pointer active:scale-[0.98] transition"
            >
              {editing ? 'Save Changes' : 'Save Asset'}
            </button>
          </div>
        }
      >
        <form id="asset-form" onSubmit={handleSave} className="space-y-4">
          {/* Asset Type Chip Selector */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Asset Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ASSET_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectAssetType(t.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    assetType === t.id
                      ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Asset Name */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              {activeMeta.nameLabel} <span className="text-[var(--status-expense)]">*</span>
            </label>
            <input
              type="text"
              value={shareName}
              onChange={(e) => {
                setShareName(e.target.value);
                clearErr('shareName');
              }}
              placeholder={activeMeta.namePlaceholder}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('shareName')}`}
            />
            {renderErr('shareName')}
          </div>

          {/* BUY / PURCHASE / DEPOSIT Section */}
          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)]/60 border border-[var(--border-subtle)] space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-primary)]">
              {activeMeta.buySectionTitle}
            </p>

            {assetType === 'shares' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Share Value <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={buyPrice}
                      onChange={(e) => {
                        handleBuyPriceChange(e.target.value);
                        clearErr('buyPrice');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('buyPrice')}`}
                    />
                    {renderErr('buyPrice')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Number of Shares <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={buyShares}
                      onChange={(e) => {
                        handleBuySharesChange(e.target.value);
                        clearErr('buyShares');
                      }}
                      placeholder="0"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('buyShares')}`}
                    />
                    {renderErr('buyShares')}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.investedLabel} <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={investedAmount}
                      onChange={(e) => {
                        setInvestedAmount(e.target.value);
                        setInvestedManual(true);
                        clearErr('investedAmount');
                      }}
                      placeholder="Auto"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('investedAmount')}`}
                    />
                    {renderErr('investedAmount')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.buyDateLabel}
                    </label>
                    <PremiumDatePicker value={buyDate} onChange={setBuyDate} label={activeMeta.buyDateLabel} />
                  </div>
                </div>
              </>
            )}

            {assetType === 'gold' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Weight (Grams) <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={buyShares}
                      onChange={(e) => {
                        setBuyShares(e.target.value);
                        clearErr('buyShares');
                      }}
                      placeholder="e.g. 8"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('buyShares')}`}
                    />
                    {renderErr('buyShares')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Total Amount Paid <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={investedAmount}
                      onChange={(e) => {
                        setInvestedAmount(e.target.value);
                        clearErr('investedAmount');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('investedAmount')}`}
                    />
                    {renderErr('investedAmount')}
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.buyDateLabel}
                  </label>
                  <PremiumDatePicker value={buyDate} onChange={setBuyDate} label={activeMeta.buyDateLabel} />
                </div>
              </>
            )}

            {(assetType === 'land' || assetType === 'other') && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.investedLabel} <span className="text-[var(--status-expense)]">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={investedAmount}
                      onChange={(e) => {
                        setInvestedAmount(e.target.value);
                        clearErr('investedAmount');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('investedAmount')}`}
                    />
                    {renderErr('investedAmount')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {assetType === 'land' ? 'Size (Optional)' : 'Qty (Optional)'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={buyShares}
                      onChange={(e) => {
                        setBuyShares(e.target.value);
                        clearErr('buyShares');
                      }}
                      placeholder={assetType === 'land' ? 'e.g. 10 perches' : 'e.g. 1'}
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('buyShares')}`}
                    />
                    {renderErr('buyShares')}
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.buyDateLabel}
                  </label>
                  <PremiumDatePicker value={buyDate} onChange={setBuyDate} label={activeMeta.buyDateLabel} />
                </div>
              </>
            )}

            {assetType === 'fd' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.investedLabel} <span className="text-[var(--status-expense)]">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={investedAmount}
                    onChange={(e) => {
                      setInvestedAmount(e.target.value);
                      clearErr('investedAmount');
                    }}
                    placeholder="0.00"
                    className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('investedAmount')}`}
                  />
                  {renderErr('investedAmount')}
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.buyDateLabel}
                  </label>
                  <PremiumDatePicker value={buyDate} onChange={setBuyDate} label={activeMeta.buyDateLabel} />
                </div>
              </div>
            )}
          </div>

          {/* SALE / MATURITY Section */}
          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)]/60 border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {activeMeta.saleSectionTitle}
              </p>
              {(sellPrice || sellShares || soldAmount) && (
                <button
                  type="button"
                  onClick={() => {
                    setSellPrice('');
                    setSellShares('');
                    setSoldAmount('');
                    setSoldManual(false);
                  }}
                  className="text-[11px] font-semibold text-[var(--status-expense)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {assetType === 'shares' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Sale Value
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={sellPrice}
                      onChange={(e) => {
                        handleSellPriceChange(e.target.value);
                        clearErr('sellPrice');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('sellPrice')}`}
                    />
                    {renderErr('sellPrice')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Number of Shares
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={sellShares}
                      onChange={(e) => {
                        handleSellSharesChange(e.target.value);
                        clearErr('sellShares');
                      }}
                      placeholder="0"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('sellShares')}`}
                    />
                    {renderErr('sellShares')}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.soldLabel}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={soldAmount}
                      onChange={(e) => {
                        setSoldAmount(e.target.value);
                        setSoldManual(true);
                        clearErr('soldAmount');
                      }}
                      placeholder="Auto"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('soldAmount')}`}
                    />
                    {renderErr('soldAmount')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.saleDateLabel}
                    </label>
                    <PremiumDatePicker value={sellDate} onChange={setSellDate} label={activeMeta.saleDateLabel} />
                  </div>
                </div>
              </>
            )}

            {assetType === 'gold' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Sold Weight (Grams)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={sellShares}
                      onChange={(e) => {
                        setSellShares(e.target.value);
                        clearErr('sellShares');
                      }}
                      placeholder="All if empty"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('sellShares')}`}
                    />
                    {renderErr('sellShares')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Total Amount Received
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={soldAmount}
                      onChange={(e) => {
                        setSoldAmount(e.target.value);
                        clearErr('soldAmount');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('soldAmount')}`}
                    />
                    {renderErr('soldAmount')}
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.saleDateLabel}
                  </label>
                  <PremiumDatePicker value={sellDate} onChange={setSellDate} label={activeMeta.saleDateLabel} />
                </div>
              </>
            )}

            {(assetType === 'land' || assetType === 'other') && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {activeMeta.soldLabel}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={soldAmount}
                      onChange={(e) => {
                        setSoldAmount(e.target.value);
                        clearErr('soldAmount');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('soldAmount')}`}
                    />
                    {renderErr('soldAmount')}
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      {assetType === 'land' ? 'Sold Size (Optional)' : 'Sold Qty (Optional)'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={sellShares}
                      onChange={(e) => {
                        setSellShares(e.target.value);
                        clearErr('sellShares');
                      }}
                      placeholder="All if empty"
                      className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('sellShares')}`}
                    />
                    {renderErr('sellShares')}
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.saleDateLabel}
                  </label>
                  <PremiumDatePicker value={sellDate} onChange={setSellDate} label={activeMeta.saleDateLabel} />
                </div>
              </>
            )}

            {assetType === 'fd' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.soldLabel}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={soldAmount}
                    onChange={(e) => {
                      setSoldAmount(e.target.value);
                      clearErr('soldAmount');
                    }}
                    placeholder="0.00"
                    className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${errBorder('soldAmount')}`}
                  />
                  {renderErr('soldAmount')}
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                    {activeMeta.saleDateLabel}
                  </label>
                  <PremiumDatePicker value={sellDate} onChange={setSellDate} label={activeMeta.saleDateLabel} />
                </div>
              </div>
            )}
          </div>

          {/* Live Profit & Return % Calculation Preview */}
          {livePreview && (
            <div
              className={`rounded-2xl p-3.5 flex items-center justify-between ${
                livePreview.profit >= 0
                  ? 'bg-[var(--status-income)]/12 text-[var(--status-income)]'
                  : 'bg-[var(--status-expense)]/12 text-[var(--status-expense)]'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold opacity-85">
                  Estimated {livePreview.profit >= 0 ? 'Profit' : 'Loss'}
                  {livePreview.isPartial ? ` (${formatQty(livePreview.remainingShares)}${activeMeta.qtyUnit ?? ''} left)` : ''}
                </p>
                <p className="font-display text-base font-bold tabular-nums">
                  {livePreview.profit >= 0 ? '+' : ''}
                  {formatCurrency(livePreview.profit, settings.currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold opacity-85">Return %</p>
                <p className="font-display text-base font-bold tabular-nums">
                  {livePreview.returnPct >= 0 ? '+' : ''}
                  {livePreview.returnPct.toFixed(2)}%
                </p>
              </div>
            </div>
          )}

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Interest rate, broker fees, or remarks"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
