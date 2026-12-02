import { SiteData, TimePeriod } from '../types';

export interface CalculatedMetrics {
  totalDL: number;
  totalIDL: number;
  totalOnlineDL: number;
  totalOfflineDL: number;
  idlRatio: string;
  ratioPercent: number;
  netGap: number;
  hasDeficit: boolean;
  // Manufacturing Segment
  manufacturingDlSum: number;
  manufacturingOnlineDlSum: number;
  manufacturingOfflineDlSum: number;
  smtDlSum: number;
  smtOnlineDlSum: number;
  smtOfflineDlSum: number;
  pcaDlSum: number;
  pcaOnlineDlSum: number;
  pcaOfflineDlSum: number;
  cpuAssyDlSum: number;
  cpuOnlineDlSum: number;
  cpuOfflineDlSum: number;
  // Other Support Segments
  qcDlSum: number;
  tsDlSum: number;
  whDlSum: number;
  engDlSum: number;
}

export function calculateSiteMetrics(site: SiteData, timePeriod: TimePeriod): CalculatedMetrics {
  const multiplier = timePeriod === 'QUARTERLY' ? 3 : 1;

  // SMT DL (Online = Std DL * Shift count; Offline = per-line Offline STD DL * Offline Shift + Common DL pool)
  const smtOnlineDlRaw = (site.smtLines || []).reduce((acc, l) => {
    const shiftCount = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
    return acc + (l.onlineStdDL || 0) * shiftCount;
  }, 0);
  const smtLineOfflineDlRaw = (site.smtLines || []).reduce((acc, l) => {
    const lineShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
    const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : lineShift;
    return acc + (l.offlineDL || 0) * offShift;
  }, 0);
  const smtOfflineDlRaw = (site.smtOfflineDL ?? 0) + smtLineOfflineDlRaw;
  const smtDlSumRaw = smtOnlineDlRaw + smtOfflineDlRaw;

  // PCA DL (Online = FA*FA_Shift + TEST*TEST_Shift + PACK*PACK_Shift; Offline = per-line Offline STD DL * Offline Shift + Common DL pool)
  const pcaOnlineDlRaw = (site.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : (typeof l.shift === 'number' ? l.shift : 1);
    const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : (typeof l.shift === 'number' ? l.shift : 1);
    const lineOnline =
      (l.faStdDL || 0) * faShifts +
      (l.testStdDL || 0) * testShifts +
      (l.packingStdDL || 0) * packShifts;
    return acc + lineOnline;
  }, 0);
  const pcaLineOfflineDlRaw = (site.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : (typeof l.shift === 'number' ? l.shift : 1);
    const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : (typeof l.shift === 'number' ? l.shift : 1);
    const fallbackShift = Math.max(faShifts, testShifts, packShifts);
    const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : fallbackShift;
    return acc + (l.offlineDL || 0) * offShift;
  }, 0);
  const pcaOfflineDlRaw = (site.pcaOfflineDL ?? 0) + pcaLineOfflineDlRaw;
  const pcaDlSumRaw = pcaOnlineDlRaw + pcaOfflineDlRaw;

  // System Assembly DL: CPU組裝 + Rack組裝 (Online = ASSY*ASSY_Shift + TEST*TEST_Shift + PACK*PACK_Shift; Offline is independent)
  const cpuAssyOnlineDlRaw = (site.cpuAssemblyLines || []).reduce((acc, l) => {
    const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : (typeof l.shift === 'number' ? l.shift : 1);
    const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
    const packShifts = typeof l.packShift === 'number' ? l.packShift : (typeof l.shift === 'number' ? l.shift : 1);
    const lineOnline =
      (l.assyDL || 0) * assyShifts +
      (l.testDL || 0) * testShifts +
      (l.packDL || 0) * packShifts;
    return acc + lineOnline;
  }, 0);

  const rackAssyOnlineDlRaw = (site.rackAssemblyLines || []).reduce((acc, l) => {
    const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : (typeof l.shift === 'number' ? l.shift : 1);
    const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
    const packShifts = typeof l.packShift === 'number' ? l.packShift : (typeof l.shift === 'number' ? l.shift : 1);
    const lineOnline =
      (l.assyDL || 0) * assyShifts +
      (l.testDL || 0) * testShifts +
      (l.packDL || 0) * packShifts;
    return acc + lineOnline;
  }, 0);

  const totalAssyOnlineDlRaw = cpuAssyOnlineDlRaw + rackAssyOnlineDlRaw;
  const calcAssyLineOffline = (lines?: typeof site.cpuAssemblyLines) =>
    (lines || []).reduce((acc, l) => {
      const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : (typeof l.shift === 'number' ? l.shift : 1);
      const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
      const packShifts = typeof l.packShift === 'number' ? l.packShift : (typeof l.shift === 'number' ? l.shift : 1);
      const fallbackShift = Math.max(assyShifts, testShifts, packShifts);
      const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : fallbackShift;
      return acc + (l.offlineDL || 0) * offShift;
    }, 0);
  const assyLineOfflineDlRaw =
    calcAssyLineOffline(site.cpuAssemblyLines) + calcAssyLineOffline(site.rackAssemblyLines);
  const cpuOfflineDlRaw = (site.assemblyOfflineDL ?? 0) + assyLineOfflineDlRaw;
  const cpuAssyDlSumRaw = totalAssyOnlineDlRaw + cpuOfflineDlRaw;

  // Manufacturing Segment Total
  const manufacturingOnlineDlRaw = smtOnlineDlRaw + pcaOnlineDlRaw + totalAssyOnlineDlRaw;
  const manufacturingOfflineDlRaw = smtOfflineDlRaw + pcaOfflineDlRaw + cpuOfflineDlRaw;
  const manufacturingDlSumRaw = smtDlSumRaw + pcaDlSumRaw + cpuAssyDlSumRaw;

  // Quality Control DL & IDL (item.dl stores Total DL directly)
  const qcItems = site.qualityControl?.items;
  const pqcDlRaw = site.qualityControl?.pqcDL || 0;
  const pqcIdlRaw =
    site.qualityControl?.pqcIDL !== undefined
      ? site.qualityControl.pqcIDL
      : (site.qualityControl?.pqcDayShift || 0) + (site.qualityControl?.pqcNightShift || 0);
  const qcDlSumRaw =
    qcItems && qcItems.length > 0
      ? qcItems.reduce((acc, it) => acc + (Number(it.dl) || 0), 0)
      : pqcDlRaw + (site.qualityControl?.oqcStandardDL || 0);
  const qcIdlSum =
    qcItems && qcItems.length > 0
      ? qcItems.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
      : pqcIdlRaw + (site.qualityControl?.oqcIndirectIDL || 0);

  // Trouble Shooting (item.dl stores Total DL directly)
  const tsItems = site.troubleShooting?.items;
  const tsDlRaw =
    tsItems && tsItems.length > 0
      ? tsItems.reduce((acc, it) => acc + (Number(it.dl) || 0), 0)
      : site.troubleShooting?.dlEntry || 0;
  const tsIdl =
    tsItems && tsItems.length > 0
      ? tsItems.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
      : site.troubleShooting?.idlEntry || 0;

  // Warehouse
  const whItems = site.warehouse?.items;
  const whDlRaw =
    whItems && whItems.length > 0
      ? whItems.reduce((acc, it) => acc + (Number(it.dl) || 0), 0)
      : site.warehouse?.logisticsDL || 0;
  const whIdl =
    whItems && whItems.length > 0
      ? whItems.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
      : site.warehouse?.adminIDL || 0;

  // Engineering
  const engDlRaw =
    site.engineering?.items && site.engineering.items.length > 0
      ? site.engineering.items.reduce((acc, it) => acc + (Number(it.dl) || 0), 0)
      : site.engineering?.dlEntry || 0;
  const engIdl =
    site.engineering?.items && site.engineering.items.length > 0
      ? site.engineering.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
      : site.engineering?.idlEntry || 0;

  // Other Support
  const osItems = site.otherSupport?.items;
  const osDlRaw =
    osItems && osItems.length > 0
      ? osItems.reduce((acc, it) => acc + (Number(it.dl) || 0), 0)
      : site.otherSupport?.dl || 0;
  const osIdl =
    osItems && osItems.length > 0
      ? osItems.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
      : site.otherSupport?.generalIDL || 0;

  // Total DL Calculation
  const rawDL = manufacturingDlSumRaw + qcDlSumRaw + tsDlRaw + whDlRaw + engDlRaw + osDlRaw;
  const totalDL = Math.round(rawDL * multiplier);

  // Total IDL Calculation (Common IDL + per-line SMT/PCA IDL)
  const smtLineIdlRaw = (site.smtLines || []).reduce((acc, l) => {
    const lineShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
    const idlShift = typeof l.idlShift === 'number' ? l.idlShift : lineShift;
    return acc + (l.idl || 0) * idlShift;
  }, 0);
  const pcaLineIdlRaw = (site.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : (typeof l.shift === 'number' ? l.shift : 1);
    const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : (typeof l.shift === 'number' ? l.shift : 1);
    const fallbackShift = Math.max(faShifts, testShifts, packShifts);
    const idlShift = typeof l.idlShift === 'number' ? l.idlShift : fallbackShift;
    return acc + (l.idl || 0) * idlShift;
  }, 0);
  const calcAssyLineIdl = (lines?: typeof site.cpuAssemblyLines) =>
    (lines || []).reduce((acc, l) => {
      const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : (typeof l.shift === 'number' ? l.shift : 1);
      const testShifts = typeof l.testShift === 'number' ? l.testShift : (typeof l.shift === 'number' ? l.shift : 1);
      const packShifts = typeof l.packShift === 'number' ? l.packShift : (typeof l.shift === 'number' ? l.shift : 1);
      const fallbackShift = Math.max(assyShifts, testShifts, packShifts);
      const idlShift = typeof l.idlShift === 'number' ? l.idlShift : fallbackShift;
      return acc + (l.idl || 0) * idlShift;
    }, 0);
  const assyLineIdlRaw =
    calcAssyLineIdl(site.cpuAssemblyLines) + calcAssyLineIdl(site.rackAssemblyLines);
  const rawIDL =
    (site.smtIdl || 0) +
    smtLineIdlRaw +
    (site.pcaIdl || 0) +
    pcaLineIdlRaw +
    (site.assemblyIdl || 0) +
    assyLineIdlRaw +
    qcIdlSum +
    tsIdl +
    whIdl +
    engIdl +
    osIdl;
  const totalIDL = Math.round(rawIDL * multiplier);

  // Ratio Calculation (e.g. 1 : 4.1 IDL to DL)
  const ratioVal = totalIDL > 0 ? (totalDL / totalIDL).toFixed(1) : '0.0';
  const idlRatio = `1:${ratioVal}`;

  // Percentage for progress bar
  const ratioPercent = Math.min(100, Math.max(10, Math.round((totalIDL / (totalDL + totalIDL || 1)) * 100)));

  // Net Capacity Gap (Target Capacity from HR or APS)
  const targetCapacity = Math.round((site.actualHrDL || 1228) * multiplier);
  const netGap = targetCapacity - totalDL;
  const hasDeficit = netGap < 0;

  const totalOnlineDL = Math.round(manufacturingOnlineDlRaw * multiplier);
  const totalOfflineDL = Math.round((manufacturingOfflineDlRaw + qcDlSumRaw + tsDlRaw + whDlRaw + engDlRaw + osDlRaw) * multiplier);

  return {
    totalDL,
    totalIDL,
    totalOnlineDL,
    totalOfflineDL,
    idlRatio,
    ratioPercent,
    netGap,
    hasDeficit,
    // Manufacturing
    manufacturingDlSum: manufacturingDlSumRaw * multiplier,
    manufacturingOnlineDlSum: manufacturingOnlineDlRaw * multiplier,
    manufacturingOfflineDlSum: manufacturingOfflineDlRaw * multiplier,
    smtDlSum: smtDlSumRaw * multiplier,
    smtOnlineDlSum: smtOnlineDlRaw * multiplier,
    smtOfflineDlSum: smtOfflineDlRaw * multiplier,
    pcaDlSum: pcaDlSumRaw * multiplier,
    pcaOnlineDlSum: pcaOnlineDlRaw * multiplier,
    pcaOfflineDlSum: pcaOfflineDlRaw * multiplier,
    cpuAssyDlSum: cpuAssyDlSumRaw * multiplier,
    cpuOnlineDlSum: cpuAssyOnlineDlRaw * multiplier,
    cpuOfflineDlSum: cpuOfflineDlRaw * multiplier,
    // Other
    qcDlSum: qcDlSumRaw * multiplier,
    tsDlSum: tsDlRaw * multiplier,
    whDlSum: whDlRaw * multiplier,
    engDlSum: engDlRaw * multiplier,
  };
}

export function calculateOverallSite(sites: Record<string, SiteData>): SiteData {
  const siteList = Object.values(sites).filter((s) => s.id !== 'overall');

  // Sum numeric fields
  const targetDemandDL = siteList.reduce((sum, s) => sum + (s.targetDemandDL || 0), 0);
  const actualHrDL = siteList.reduce((sum, s) => sum + (s.actualHrDL || 0), 0);
  const actualHrIDL = siteList.reduce((sum, s) => sum + (s.actualHrIDL || 0), 0);
  const yearlyBudgetManpower = siteList.reduce((sum, s) => sum + (s.yearlyBudgetManpower || 0), 0);
  const yearlyBudgetDL = siteList.reduce((sum, s) => sum + (s.yearlyBudgetDL || 0), 0);
  const yearlyBudgetIDL = siteList.reduce((sum, s) => sum + (s.yearlyBudgetIDL || 0), 0);

  const smtOfflineDL = siteList.reduce((sum, s) => sum + (s.smtOfflineDL || 0), 0);
  const pcaOfflineDL = siteList.reduce((sum, s) => sum + (s.pcaOfflineDL || 0), 0);
  const assemblyOfflineDL = siteList.reduce((sum, s) => sum + (s.assemblyOfflineDL || 0), 0);

  const smtIdl = siteList.reduce((sum, s) => sum + (s.smtIdl || 0), 0);
  const pcaIdl = siteList.reduce((sum, s) => sum + (s.pcaIdl || 0), 0);
  const assemblyIdl = siteList.reduce((sum, s) => sum + (s.assemblyIdl || 0), 0);

  const avgShiftFor = (getter: (s: SiteData) => number | undefined) => {
    if (siteList.length === 0) return 2 as const;
    const avg = Math.round(siteList.reduce((sum, s) => sum + (typeof getter(s) === 'number' ? (getter(s) as number) : 2), 0) / siteList.length);
    return Math.min(4, Math.max(0, avg)) as 0 | 1 | 2 | 3 | 4;
  };
  const smtOfflineShift = avgShiftFor((s) => s.smtOfflineShift);
  const pcaOfflineShift = avgShiftFor((s) => s.pcaOfflineShift);
  const assemblyOfflineShift = avgShiftFor((s) => s.assemblyOfflineShift);
  const smtIdlShift = avgShiftFor((s) => s.smtIdlShift);
  const pcaIdlShift = avgShiftFor((s) => s.pcaIdlShift);
  const assemblyIdlShift = avgShiftFor((s) => s.assemblyIdlShift);

  // Concat all lines with site identifiers
  const smtLines = siteList.flatMap((s) =>
    (s.smtLines || []).map((line) => ({
      ...line,
      id: `${s.id}-${line.id}`,
      name: `[${s.code}] ${line.name}`,
    }))
  );

  const pcaLines = siteList.flatMap((s) =>
    (s.pcaLines || []).map((line) => ({
      ...line,
      id: `${s.id}-${line.id}`,
      name: `[${s.code}] ${line.name}`,
    }))
  );

  const cpuAssemblyLines = siteList.flatMap((s) =>
    (s.cpuAssemblyLines || []).map((line) => ({
      ...line,
      id: `${s.id}-${line.id}`,
      name: `[${s.code}] ${line.name}`,
    }))
  );

  const rackAssemblyLines = siteList.flatMap((s) =>
    (s.rackAssemblyLines || []).map((line) => ({
      ...line,
      id: `${s.id}-${line.id}`,
      name: `[${s.code}] ${line.name}`,
    }))
  );

  // Quality Control
  const pqcDL = siteList.reduce((sum, s) => {
    const items = s.qualityControl?.items;
    if (items && items.length > 0) {
      return sum + (Number(items[0]?.dl) || 0);
    }
    return sum + (s.qualityControl?.pqcDL || 0);
  }, 0);
  const pqcIDL = siteList.reduce((sum, s) => {
    const items = s.qualityControl?.items;
    if (items && items.length > 0) {
      return sum + (Number(items[0]?.idl) || 0);
    }
    return (
      sum +
      (s.qualityControl?.pqcIDL !== undefined
        ? s.qualityControl.pqcIDL
        : (s.qualityControl?.pqcDayShift || 0) + (s.qualityControl?.pqcNightShift || 0))
    );
  }, 0);
  const pqcDayShift = siteList.reduce((sum, s) => sum + (s.qualityControl?.pqcDayShift || 0), 0);
  const pqcNightShift = siteList.reduce((sum, s) => sum + (s.qualityControl?.pqcNightShift || 0), 0);
  const oqcStandardDL = siteList.reduce((sum, s) => {
    const items = s.qualityControl?.items;
    if (items && items.length > 0) {
      return sum + items.slice(1).reduce((acc, it) => acc + (Number(it.dl) || 0), 0);
    }
    return sum + (s.qualityControl?.oqcStandardDL || 0);
  }, 0);
  const oqcIndirectIDL = siteList.reduce((sum, s) => {
    const items = s.qualityControl?.items;
    if (items && items.length > 0) {
      return sum + items.slice(1).reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
    }
    return sum + (s.qualityControl?.oqcIndirectIDL || 0);
  }, 0);

  // Trouble Shooting
  const tsDl = siteList.reduce((sum, s) => {
    const items = s.troubleShooting?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.dl) || 0), 0);
    }
    return sum + (s.troubleShooting?.dlEntry || 0);
  }, 0);
  const tsIdl = siteList.reduce((sum, s) => {
    const items = s.troubleShooting?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
    }
    return sum + (s.troubleShooting?.idlEntry || 0);
  }, 0);

  // Warehouse
  const whDl = siteList.reduce((sum, s) => {
    const items = s.warehouse?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.dl) || 0), 0);
    }
    return sum + (s.warehouse?.logisticsDL || 0);
  }, 0);
  const whIdl = siteList.reduce((sum, s) => {
    const items = s.warehouse?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
    }
    return sum + (s.warehouse?.adminIDL || 0);
  }, 0);

  // Engineering
  const engDl = siteList.reduce((sum, s) => {
    const items = s.engineering?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.dl) || 0), 0);
    }
    return sum + (s.engineering?.dlEntry || 0);
  }, 0);
  const engIdl = siteList.reduce((sum, s) => {
    const items = s.engineering?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
    }
    return sum + (s.engineering?.idlEntry || 0);
  }, 0);

  // Other Support
  const osDl = siteList.reduce((sum, s) => {
    const items = s.otherSupport?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.dl) || 0), 0);
    }
    return sum + (s.otherSupport?.dl || 0);
  }, 0);
  const osIdl = siteList.reduce((sum, s) => {
    const items = s.otherSupport?.items;
    if (items && items.length > 0) {
      return sum + items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
    }
    return sum + (s.otherSupport?.generalIDL || 0);
  }, 0);

  // Distinct Department Codes
  const parseDeptCodes = (val?: string | string[]): string[] => {
    if (!val) return [];
    const arr = Array.isArray(val) ? val : String(val).split(',');
    return arr
      .map((s) => s.trim().toUpperCase().replace(/^CC-(SMT|PCA|SYS|QC|TS|WH|ENG|OTH)-/, 'DEPT-$1-'))
      .filter(Boolean);
  };

  const smtCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.smtCostCenter))));
  const pcaCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.pcaCostCenter))));
  const assemblyCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.assemblyCostCenter))));
  const qcCostCenter = Array.from(
    new Set(
      siteList.flatMap((s) =>
        parseDeptCodes(
          s.qualityControl?.costCenter ??
            [
              ...parseDeptCodes(s.qualityControl?.pqcCostCenter),
              ...parseDeptCodes(s.qualityControl?.oqcCostCenter),
            ]
        )
      )
    )
  );
  const tsCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.troubleShooting?.costCenter))));
  const whCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.warehouse?.costCenter))));
  const engCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.engineering?.costCenter))));
  const otherCostCenter = Array.from(new Set(siteList.flatMap((s) => parseDeptCodes(s.otherSupport?.costCenter))));

  const monthlyBudgets: Record<number, { total: number; dl: number; idl: number }> = {};
  for (let m = 1; m <= 12; m++) {
    const factor = [0, 0.94, 0.88, 0.96, 0.99, 1.01, 1.04, 1.06, 1.10, 1.07, 1.11, 1.06, 1.01][m] || 1.0;
    const mTotal = Math.round(yearlyBudgetManpower * factor);
    const dlRatio = yearlyBudgetManpower > 0 ? yearlyBudgetDL / yearlyBudgetManpower : 0.953;
    const mDL = Math.round(mTotal * dlRatio);
    monthlyBudgets[m] = {
      total: mTotal,
      dl: mDL,
      idl: mTotal - mDL,
    };
  }

  return {
    id: 'overall',
    name: 'Overall',
    code: 'ALL',
    targetDemandDL,
    actualHrDL,
    actualHrIDL,
    yearlyBudgetManpower,
    yearlyBudgetDL,
    yearlyBudgetIDL,
    monthlyBudgets,
    smtOfflineDL,
    pcaOfflineDL,
    assemblyOfflineDL,
    smtOfflineShift,
    pcaOfflineShift,
    assemblyOfflineShift,
    smtIdl,
    pcaIdl,
    assemblyIdl,
    smtIdlShift,
    pcaIdlShift,
    assemblyIdlShift,
    smtCostCenter: smtCostCenter.length > 0 ? smtCostCenter : ['DEPT-SMT-7102'],
    pcaCostCenter: pcaCostCenter.length > 0 ? pcaCostCenter : ['DEPT-PCA-7105'],
    assemblyCostCenter: assemblyCostCenter.length > 0 ? assemblyCostCenter : ['DEPT-SYS-7110'],
    smtLines,
    pcaLines,
    cpuAssemblyLines,
    rackAssemblyLines,
    qualityControl: {
      costCenter: qcCostCenter.length > 0 ? qcCostCenter : ['DEPT-QC-7201', 'DEPT-QC-7210'],
      pqcCostCenter: 'DEPT-QC-7201',
      oqcCostCenter: 'DEPT-QC-7210',
      pqcDL,
      pqcIDL,
      pqcDayShift,
      pqcNightShift,
      oqcStandardDL,
      oqcIndirectIDL,
    },
    troubleShooting: {
      costCenter: tsCostCenter.length > 0 ? tsCostCenter : ['DEPT-TS-7301'],
      dlEntry: tsDl,
      idlEntry: tsIdl,
    },
    warehouse: {
      costCenter: whCostCenter.length > 0 ? whCostCenter : ['DEPT-WH-7401'],
      logisticsDL: whDl,
      adminIDL: whIdl,
    },
    engineering: {
      costCenter: engCostCenter.length > 0 ? engCostCenter : ['DEPT-ENG-7601'],
      dlEntry: engDl,
      idlEntry: engIdl,
    },
    otherSupport: {
      costCenter: otherCostCenter.length > 0 ? otherCostCenter : ['DEPT-OTH-7501'],
      dl: osDl,
      generalIDL: osIdl,
      dlNA: '-',
    },
  };
}

