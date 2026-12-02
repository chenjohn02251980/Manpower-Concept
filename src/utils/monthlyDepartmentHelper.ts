import {
  SiteData,
  MonthDepartmentSnapshot,
  MonthDepartmentManpower,
  SmtLine,
  PcaLine,
  CpuAssemblyLine,
} from '../types';

export const MONTH_SEASONAL_FACTORS: Record<
  number,
  { name: string; dlFactor: number; idlFactor: number; note: string }
> = {
  1: { name: 'Jan', dlFactor: 0.95, idlFactor: 0.98, note: 'Pre-CNY inventory build' },
  2: { name: 'Feb', dlFactor: 0.88, idlFactor: 0.96, note: 'Lunar New Year fewer workdays' },
  3: { name: 'Mar', dlFactor: 0.98, idlFactor: 0.99, note: 'Post-holiday ramp-up' },
  4: { name: 'Apr', dlFactor: 1.0, idlFactor: 1.0, note: 'Q2 steady mass production' },
  5: { name: 'May', dlFactor: 1.02, idlFactor: 1.0, note: 'NPI new model introduction' },
  6: { name: 'Jun', dlFactor: 1.04, idlFactor: 1.01, note: 'Mid-year shipment push' },
  7: { name: 'Jul', dlFactor: 1.06, idlFactor: 1.02, note: 'Q3 peak season capacity release' },
  8: { name: 'Aug', dlFactor: 1.08, idlFactor: 1.03, note: 'Annual peak production' },
  9: { name: 'Sep', dlFactor: 1.0, idlFactor: 1.0, note: 'Baseline reference month' },
  10: { name: 'Oct', dlFactor: 1.03, idlFactor: 1.01, note: 'Q4 stable run rate' },
  11: { name: 'Nov', dlFactor: 1.01, idlFactor: 1.0, note: 'Year-end backlog preparation' },
  12: { name: 'Dec', dlFactor: 0.97, idlFactor: 0.99, note: 'Year-end inventory audit & balance' },
};

/**
 * Calculates DL & IDL for the 5 departments based on a detailed snapshot
 */
export function computeDepartmentTotalsFromSnapshot(snapshot: MonthDepartmentSnapshot): {
  mfgDL: number;
  mfgIDL: number;
  qcDL: number;
  qcIDL: number;
  tsDL: number;
  tsIDL: number;
  whDL: number;
  whIDL: number;
  engDL: number;
  engIDL: number;
  otherDL: number;
  otherIDL: number;
  totalDL: number;
  totalIDL: number;
  totalHeadcount: number;
  dlRatio: string;
} {
  // 1. MANUFACTURING DL & IDL
  // SMT Online + Line Offline + Common DL
  const smtOnlineDL = (snapshot.smtLines || []).reduce((acc, l) => {
    const shiftCount = typeof l.shift === 'number' ? l.shift : 1;
    return acc + (l.onlineStdDL || 0) * shiftCount;
  }, 0);
  const smtLineOfflineDL = (snapshot.smtLines || []).reduce((acc, l) => {
    const lineShift = typeof l.shift === 'number' ? l.shift : 1;
    const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : lineShift;
    return acc + (l.offlineDL || 0) * offShift;
  }, 0);
  const smtOfflineDL = (snapshot.smtOfflineDL || 0) + smtLineOfflineDL;
  const smtTotalDL = smtOnlineDL + smtOfflineDL;

  // PCA Online + Line Offline + Common DL
  const pcaOnlineDL = (snapshot.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : 1;
    const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : 1;
    return (
      acc +
      (l.faStdDL || 0) * faShifts +
      (l.testStdDL || 0) * testShifts +
      (l.packingStdDL || 0) * packShifts
    );
  }, 0);
  const pcaLineOfflineDL = (snapshot.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : 1;
    const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : 1;
    const fallbackShift = Math.max(faShifts, testShifts, packShifts);
    const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : fallbackShift;
    return acc + (l.offlineDL || 0) * offShift;
  }, 0);
  const pcaOfflineDL = (snapshot.pcaOfflineDL || 0) + pcaLineOfflineDL;
  const pcaTotalDL = pcaOnlineDL + pcaOfflineDL;

  // Assembly Online (CPU組裝 + Rack組裝) + Offline
  const cpuAssyOnlineDL = (snapshot.cpuAssemblyLines || []).reduce((acc, l) => {
    const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : 1;
    const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
    const packShifts = typeof l.packShift === 'number' ? l.packShift : 1;
    return (
      acc +
      (l.assyDL || 0) * assyShifts +
      (l.testDL || 0) * testShifts +
      (l.packDL || 0) * packShifts
    );
  }, 0);
  const rackAssyOnlineDL = (snapshot.rackAssemblyLines || []).reduce((acc, l) => {
    const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : 1;
    const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
    const packShifts = typeof l.packShift === 'number' ? l.packShift : 1;
    return (
      acc +
      (l.assyDL || 0) * assyShifts +
      (l.testDL || 0) * testShifts +
      (l.packDL || 0) * packShifts
    );
  }, 0);
  const assyOnlineDL = cpuAssyOnlineDL + rackAssyOnlineDL;
  const calcAssyLineOffline = (lines?: CpuAssemblyLine[]) =>
    (lines || []).reduce((acc, l) => {
      const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : 1;
      const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
      const packShifts = typeof l.packShift === 'number' ? l.packShift : 1;
      const fallbackShift = Math.max(assyShifts, testShifts, packShifts);
      const offShift = typeof l.offlineShift === 'number' ? l.offlineShift : fallbackShift;
      return acc + (l.offlineDL || 0) * offShift;
    }, 0);
  const assyLineOfflineDL =
    calcAssyLineOffline(snapshot.cpuAssemblyLines) + calcAssyLineOffline(snapshot.rackAssemblyLines);
  const assyOfflineDL = (snapshot.assemblyOfflineDL || 0) + assyLineOfflineDL;
  const assyTotalDL = assyOnlineDL + assyOfflineDL;

  const smtLineIdl = (snapshot.smtLines || []).reduce((acc, l) => {
    const lineShift = typeof l.shift === 'number' ? l.shift : 1;
    const idlShift = typeof l.idlShift === 'number' ? l.idlShift : lineShift;
    return acc + (l.idl || 0) * idlShift;
  }, 0);
  const pcaLineIdl = (snapshot.pcaLines || []).reduce((acc, l) => {
    const faShifts = typeof l.faShift === 'number' ? l.faShift : 1;
    const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
    const packShifts = typeof l.packingShift === 'number' ? l.packingShift : 1;
    const fallbackShift = Math.max(faShifts, testShifts, packShifts);
    const idlShift = typeof l.idlShift === 'number' ? l.idlShift : fallbackShift;
    return acc + (l.idl || 0) * idlShift;
  }, 0);
  const calcAssyLineIdl = (lines?: CpuAssemblyLine[]) =>
    (lines || []).reduce((acc, l) => {
      const assyShifts = typeof l.assyShift === 'number' ? l.assyShift : 1;
      const testShifts = typeof l.testShift === 'number' ? l.testShift : 1;
      const packShifts = typeof l.packShift === 'number' ? l.packShift : 1;
      const fallbackShift = Math.max(assyShifts, testShifts, packShifts);
      const idlShift = typeof l.idlShift === 'number' ? l.idlShift : fallbackShift;
      return acc + (l.idl || 0) * idlShift;
    }, 0);
  const assyLineIdl =
    calcAssyLineIdl(snapshot.cpuAssemblyLines) + calcAssyLineIdl(snapshot.rackAssemblyLines);

  const mfgDL = smtTotalDL + pcaTotalDL + assyTotalDL;
  const mfgIDL =
    (snapshot.smtIdl || 0) +
    smtLineIdl +
    (snapshot.pcaIdl || 0) +
    pcaLineIdl +
    (snapshot.assemblyIdl || 0) +
    assyLineIdl;

  // 2. QUALITY CONTROL DL & IDL
  let qcDL: number;
  let qcIDL: number;
  if (snapshot.qualityControl?.items && snapshot.qualityControl.items.length > 0) {
    qcDL = snapshot.qualityControl.items.reduce(
      (acc, it) => acc + (Number(it.dl) || 0),
      0
    );
    qcIDL = snapshot.qualityControl.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0);
  } else {
    const pqcDL = snapshot.qualityControl?.pqcDL || 0;
    const pqcIDL =
      snapshot.qualityControl?.pqcIDL !== undefined
        ? snapshot.qualityControl.pqcIDL
        : (snapshot.qualityControl?.pqcDayShift || 0) + (snapshot.qualityControl?.pqcNightShift || 0);
    qcDL = pqcDL + (snapshot.qualityControl?.oqcStandardDL || 0);
    qcIDL = pqcIDL + (snapshot.qualityControl?.oqcIndirectIDL || 0);
  }

  // 3. TROUBLE SHOOTING DL & IDL (item.dl stores Total DL directly)
  const tsDL = (snapshot.troubleShooting?.items && snapshot.troubleShooting.items.length > 0)
    ? snapshot.troubleShooting.items.reduce(
        (acc, it) => acc + (Number(it.dl) || 0),
        0
      )
    : (snapshot.troubleShooting?.dlEntry || 0);
  const tsIDL = (snapshot.troubleShooting?.items && snapshot.troubleShooting.items.length > 0)
    ? snapshot.troubleShooting.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
    : (snapshot.troubleShooting?.idlEntry || 0);

  // 4. WAREHOUSE DL & IDL
  const whDL = (snapshot.warehouse?.items && snapshot.warehouse.items.length > 0)
    ? snapshot.warehouse.items.reduce(
        (acc, it) => acc + (Number(it.dl) || 0),
        0
      )
    : (snapshot.warehouse?.logisticsDL || 0);
  const whIDL = (snapshot.warehouse?.items && snapshot.warehouse.items.length > 0)
    ? snapshot.warehouse.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
    : (snapshot.warehouse?.adminIDL || 0);

  // 5. ENGINEERING DL & IDL
  const engDL = (snapshot.engineering?.items && snapshot.engineering.items.length > 0)
    ? snapshot.engineering.items.reduce(
        (acc, it) => acc + (Number(it.dl) || 0),
        0
      )
    : (snapshot.engineering?.dlEntry || 0);
  const engIDL = (snapshot.engineering?.items && snapshot.engineering.items.length > 0)
    ? snapshot.engineering.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
    : (snapshot.engineering?.idlEntry || 0);

  // 6. OTHER SUPPORT DL & IDL
  const otherDL = (snapshot.otherSupport?.items && snapshot.otherSupport.items.length > 0)
    ? snapshot.otherSupport.items.reduce(
        (acc, it) => acc + (Number(it.dl) || 0),
        0
      )
    : (snapshot.otherSupport?.dl || 0);
  const otherIDL = (snapshot.otherSupport?.items && snapshot.otherSupport.items.length > 0)
    ? snapshot.otherSupport.items.reduce((acc, it) => acc + (Number(it.idl) || 0), 0)
    : (snapshot.otherSupport?.generalIDL || 0);

  // Grand Totals
  const totalDL = mfgDL + qcDL + tsDL + whDL + engDL + otherDL;
  const totalIDL = mfgIDL + qcIDL + tsIDL + whIDL + engIDL + otherIDL;
  const totalHeadcount = totalDL + totalIDL;
  const ratioVal = totalIDL > 0 ? (totalDL / totalIDL).toFixed(1) : '0.0';
  const dlRatio = `${ratioVal} : 1`;

  return {
    mfgDL,
    mfgIDL,
    qcDL,
    qcIDL,
    tsDL,
    tsIDL,
    whDL,
    whIDL,
    engDL,
    engIDL,
    otherDL,
    otherIDL,
    totalDL,
    totalIDL,
    totalHeadcount,
    dlRatio,
  };
}

/**
 * Creates a base snapshot clone from a site object
 */
export function extractSiteSnapshot(site: SiteData): MonthDepartmentSnapshot {
  return {
    smtOfflineDL: site.smtOfflineDL ?? 0,
    pcaOfflineDL: site.pcaOfflineDL ?? 0,
    assemblyOfflineDL: site.assemblyOfflineDL ?? 0,
    smtOfflineShift: site.smtOfflineShift ?? 2,
    pcaOfflineShift: site.pcaOfflineShift ?? 2,
    assemblyOfflineShift: site.assemblyOfflineShift ?? 2,
    smtIdl: site.smtIdl ?? 0,
    pcaIdl: site.pcaIdl ?? 0,
    assemblyIdl: site.assemblyIdl ?? 0,
    smtIdlShift: site.smtIdlShift ?? 2,
    pcaIdlShift: site.pcaIdlShift ?? 2,
    assemblyIdlShift: site.assemblyIdlShift ?? 2,
    smtLines: JSON.parse(JSON.stringify(site.smtLines || [])),
    pcaLines: JSON.parse(JSON.stringify(site.pcaLines || [])),
    cpuAssemblyLines: JSON.parse(JSON.stringify(site.cpuAssemblyLines || [])),
    rackAssemblyLines: JSON.parse(JSON.stringify(site.rackAssemblyLines || [])),
    qualityControl: {
      ...site.qualityControl,
      items: site.qualityControl?.items ? JSON.parse(JSON.stringify(site.qualityControl.items)) : undefined,
    },
    troubleShooting: {
      ...site.troubleShooting,
      items: site.troubleShooting?.items ? JSON.parse(JSON.stringify(site.troubleShooting.items)) : undefined,
    },
    warehouse: {
      ...site.warehouse,
      items: site.warehouse?.items ? JSON.parse(JSON.stringify(site.warehouse.items)) : undefined,
    },
    engineering: {
      costCenter: site.engineering?.costCenter ?? 'DEPT-ENG-7601',
      dlEntry: site.engineering?.dlEntry ?? 0,
      idlEntry: site.engineering?.idlEntry ?? 0,
      ...(site.engineering || {}),
      items: site.engineering?.items ? JSON.parse(JSON.stringify(site.engineering.items)) : undefined,
    },
    otherSupport: {
      ...site.otherSupport,
      items: site.otherSupport?.items ? JSON.parse(JSON.stringify(site.otherSupport.items)) : undefined,
    },
  };
}

/**
 * Scale a snapshot by seasonal factors
 */
function scaleSnapshot(base: MonthDepartmentSnapshot, factorDL: number, factorIDL: number): MonthDepartmentSnapshot {
  const scaledSmtLines: SmtLine[] = (base.smtLines || []).map((l) => ({
    ...l,
    onlineStdDL: Math.max(1, Math.round((l.onlineStdDL || 1) * factorDL)),
    offlineDL: l.offlineDL !== undefined ? Math.round((l.offlineDL || 0) * factorDL) : undefined,
    idl: l.idl !== undefined ? Math.round((l.idl || 0) * factorIDL) : undefined,
  }));

  const scaledPcaLines: PcaLine[] = (base.pcaLines || []).map((l) => ({
    ...l,
    faStdDL: Math.max(1, Math.round((l.faStdDL || 1) * factorDL)),
    testStdDL: Math.max(1, Math.round((l.testStdDL || 1) * factorDL)),
    packingStdDL: Math.max(1, Math.round((l.packingStdDL || 1) * factorDL)),
    offlineDL: l.offlineDL !== undefined ? Math.round((l.offlineDL || 0) * factorDL) : undefined,
    idl: l.idl !== undefined ? Math.round((l.idl || 0) * factorIDL) : undefined,
  }));

  const scaledCpuLines: CpuAssemblyLine[] = (base.cpuAssemblyLines || []).map((l) => ({
    ...l,
    assyDL: Math.max(1, Math.round((l.assyDL || 1) * factorDL)),
    testDL: Math.max(1, Math.round((l.testDL || 1) * factorDL)),
    packDL: Math.max(1, Math.round((l.packDL || 1) * factorDL)),
    offlineDL: l.offlineDL !== undefined ? Math.round((l.offlineDL || 0) * factorDL) : undefined,
    idl: l.idl !== undefined ? Math.round((l.idl || 0) * factorIDL) : undefined,
  }));

  const scaledRackLines: CpuAssemblyLine[] = (base.rackAssemblyLines || []).map((l) => ({
    ...l,
    assyDL: Math.max(1, Math.round((l.assyDL || 1) * factorDL)),
    testDL: Math.max(1, Math.round((l.testDL || 1) * factorDL)),
    packDL: Math.max(1, Math.round((l.packDL || 1) * factorDL)),
    offlineDL: l.offlineDL !== undefined ? Math.round((l.offlineDL || 0) * factorDL) : undefined,
    idl: l.idl !== undefined ? Math.round((l.idl || 0) * factorIDL) : undefined,
  }));

  return {
    smtOfflineDL: Math.round((base.smtOfflineDL || 0) * factorDL),
    pcaOfflineDL: Math.round((base.pcaOfflineDL || 0) * factorDL),
    assemblyOfflineDL: Math.round((base.assemblyOfflineDL || 0) * factorDL),
    smtOfflineShift: base.smtOfflineShift ?? 2,
    pcaOfflineShift: base.pcaOfflineShift ?? 2,
    assemblyOfflineShift: base.assemblyOfflineShift ?? 2,
    smtIdl: Math.round((base.smtIdl || 0) * factorIDL),
    pcaIdl: Math.round((base.pcaIdl || 0) * factorIDL),
    assemblyIdl: Math.round((base.assemblyIdl || 0) * factorIDL),
    smtIdlShift: base.smtIdlShift ?? 2,
    pcaIdlShift: base.pcaIdlShift ?? 2,
    assemblyIdlShift: base.assemblyIdlShift ?? 2,
    smtLines: scaledSmtLines,
    pcaLines: scaledPcaLines,
    cpuAssemblyLines: scaledCpuLines,
    rackAssemblyLines: scaledRackLines,
    qualityControl: {
      ...base.qualityControl,
      pqcDL: Math.round((base.qualityControl?.pqcDL || 0) * factorDL),
      pqcIDL: Math.round(
        (base.qualityControl?.pqcIDL !== undefined
          ? base.qualityControl.pqcIDL
          : (base.qualityControl?.pqcDayShift || 0) + (base.qualityControl?.pqcNightShift || 0)) * factorIDL
      ),
      oqcStandardDL: Math.round((base.qualityControl?.oqcStandardDL || 0) * factorDL),
      oqcIndirectIDL: Math.round((base.qualityControl?.oqcIndirectIDL || 0) * factorIDL),
      pqcDayShift: Math.round((base.qualityControl?.pqcDayShift || 0) * factorIDL),
      pqcNightShift: Math.round((base.qualityControl?.pqcNightShift || 0) * factorIDL),
      items: base.qualityControl?.items
        ? base.qualityControl.items.map((it) => ({
            ...it,
            dl: Math.max(0, Math.round((it.dl || 0) * factorDL)),
            idl: Math.max(0, Math.round((it.idl || 0) * factorIDL)),
          }))
        : undefined,
    },
    troubleShooting: {
      ...base.troubleShooting,
      dlEntry: Math.round((base.troubleShooting?.dlEntry || 0) * factorDL),
      idlEntry: Math.round((base.troubleShooting?.idlEntry || 0) * factorIDL),
      items: base.troubleShooting?.items
        ? base.troubleShooting.items.map((it) => ({
            ...it,
            dl: Math.max(0, Math.round((it.dl || 0) * factorDL)),
            idl: Math.max(0, Math.round((it.idl || 0) * factorIDL)),
          }))
        : undefined,
    },
    warehouse: {
      ...base.warehouse,
      logisticsDL: Math.round((base.warehouse?.logisticsDL || 0) * factorDL),
      adminIDL: Math.round((base.warehouse?.adminIDL || 0) * factorIDL),
      items: base.warehouse?.items
        ? base.warehouse.items.map((it) => ({
            ...it,
            dl: Math.max(0, Math.round((it.dl || 0) * factorDL)),
            idl: Math.max(0, Math.round((it.idl || 0) * factorIDL)),
          }))
        : undefined,
    },
    engineering: {
      costCenter: base.engineering?.costCenter ?? 'DEPT-ENG-7601',
      ...base.engineering,
      dlEntry: Math.round((base.engineering?.dlEntry || 0) * factorDL),
      idlEntry: Math.round((base.engineering?.idlEntry || 0) * factorIDL),
      items: base.engineering?.items
        ? base.engineering.items.map((it) => ({
            ...it,
            dl: Math.max(0, Math.round((it.dl || 0) * factorDL)),
            idl: Math.max(0, Math.round((it.idl || 0) * factorIDL)),
          }))
        : undefined,
    },
    otherSupport: {
      ...base.otherSupport,
      dl: Math.round((base.otherSupport?.dl || 0) * factorDL),
      generalIDL: Math.round((base.otherSupport?.generalIDL || 0) * factorIDL),
      items: base.otherSupport?.items
        ? base.otherSupport.items.map((it) => ({
            ...it,
            dl: Math.max(0, Math.round((it.dl || 0) * factorDL)),
            idl: Math.max(0, Math.round((it.idl || 0) * factorIDL)),
          }))
        : undefined,
    },
  };
}

/**
 * Initializes or retrieves the complete 12 months department data dictionary for a site
 */
export function getOrInitSiteMonthlyData(site: SiteData): Record<number, MonthDepartmentManpower> {
  if (site.monthlyDepartmentData && Object.keys(site.monthlyDepartmentData).length >= 12) {
    return site.monthlyDepartmentData;
  }

  const baseSnapshot = extractSiteSnapshot(site);
  const result: Record<number, MonthDepartmentManpower> = {};

  for (let m = 1; m <= 12; m++) {
    if (site.monthlyDepartmentData && site.monthlyDepartmentData[m]) {
      result[m] = site.monthlyDepartmentData[m];
      continue;
    }

    const cfg = MONTH_SEASONAL_FACTORS[m] || {
      name: `M${m}`,
      dlFactor: 1.0,
      idlFactor: 1.0,
      note: 'Regular Monthly Plan',
    };

    const monthSnapshot =
      m === 9 ? JSON.parse(JSON.stringify(baseSnapshot)) : scaleSnapshot(baseSnapshot, cfg.dlFactor, cfg.idlFactor);

    const totals = computeDepartmentTotalsFromSnapshot(monthSnapshot);

    result[m] = {
      month: m,
      monthName: cfg.name,
      ...totals,
      snapshot: monthSnapshot,
      note: cfg.note,
      isModified: false,
    };
  }

  return result;
}

/**
 * Returns a new site object with the selected month's snapshot applied to top-level fields
 */
export function applyMonthSnapshotToSite(site: SiteData, month: number): SiteData {
  const monthlyData = getOrInitSiteMonthlyData(site);
  const monthEntry = monthlyData[month];
  if (!monthEntry || !monthEntry.snapshot) {
    return site;
  }

  const s = monthEntry.snapshot;
  return {
    ...site,
    monthlyDepartmentData: monthlyData,
    smtOfflineDL: s.smtOfflineDL,
    pcaOfflineDL: s.pcaOfflineDL,
    assemblyOfflineDL: s.assemblyOfflineDL,
    smtOfflineShift: s.smtOfflineShift ?? 2,
    pcaOfflineShift: s.pcaOfflineShift ?? 2,
    assemblyOfflineShift: s.assemblyOfflineShift ?? 2,
    smtIdl: s.smtIdl,
    pcaIdl: s.pcaIdl,
    assemblyIdl: s.assemblyIdl,
    smtIdlShift: s.smtIdlShift ?? 2,
    pcaIdlShift: s.pcaIdlShift ?? 2,
    assemblyIdlShift: s.assemblyIdlShift ?? 2,
    smtLines: JSON.parse(JSON.stringify(s.smtLines || [])),
    pcaLines: JSON.parse(JSON.stringify(s.pcaLines || [])),
    cpuAssemblyLines: JSON.parse(JSON.stringify(s.cpuAssemblyLines || [])),
    rackAssemblyLines: JSON.parse(JSON.stringify(s.rackAssemblyLines || [])),
    qualityControl: {
      ...s.qualityControl,
      items: s.qualityControl?.items ? JSON.parse(JSON.stringify(s.qualityControl.items)) : undefined,
    },
    troubleShooting: {
      ...s.troubleShooting,
      items: s.troubleShooting?.items ? JSON.parse(JSON.stringify(s.troubleShooting.items)) : undefined,
    },
    warehouse: {
      ...s.warehouse,
      items: s.warehouse?.items ? JSON.parse(JSON.stringify(s.warehouse.items)) : undefined,
    },
    engineering: s.engineering
      ? {
          ...s.engineering,
          items: s.engineering.items ? JSON.parse(JSON.stringify(s.engineering.items)) : undefined,
        }
      : site.engineering,
    otherSupport: {
      ...s.otherSupport,
      items: s.otherSupport?.items ? JSON.parse(JSON.stringify(s.otherSupport.items)) : undefined,
    },
  };
}

/**
 * Updates a specific month's data in the site, recalculating totals and synchronizing top-level fields if it is the current month
 */
export function updateSiteMonthData(
  site: SiteData,
  month: number,
  updatedSnapshot: MonthDepartmentSnapshot,
  currentSelectedMonth: number,
  note?: string
): SiteData {
  const monthlyData = { ...getOrInitSiteMonthlyData(site) };
  const totals = computeDepartmentTotalsFromSnapshot(updatedSnapshot);

  monthlyData[month] = {
    month,
    monthName: MONTH_SEASONAL_FACTORS[month]?.name || `M${month}`,
    ...totals,
    snapshot: updatedSnapshot,
    note: note ?? monthlyData[month]?.note ?? 'IE Monthly Maintenance Adjust',
    isModified: true,
  };

  let updatedSite: SiteData = {
    ...site,
    monthlyDepartmentData: monthlyData,
  };

  // If the edited month is the currently viewed month, also update top-level site fields
  if (month === currentSelectedMonth) {
    updatedSite = {
      ...updatedSite,
      smtOfflineDL: updatedSnapshot.smtOfflineDL,
      pcaOfflineDL: updatedSnapshot.pcaOfflineDL,
      assemblyOfflineDL: updatedSnapshot.assemblyOfflineDL,
      smtOfflineShift: updatedSnapshot.smtOfflineShift ?? 2,
      pcaOfflineShift: updatedSnapshot.pcaOfflineShift ?? 2,
      assemblyOfflineShift: updatedSnapshot.assemblyOfflineShift ?? 2,
      smtIdl: updatedSnapshot.smtIdl,
      pcaIdl: updatedSnapshot.pcaIdl,
      assemblyIdl: updatedSnapshot.assemblyIdl,
      smtIdlShift: updatedSnapshot.smtIdlShift ?? 2,
      pcaIdlShift: updatedSnapshot.pcaIdlShift ?? 2,
      assemblyIdlShift: updatedSnapshot.assemblyIdlShift ?? 2,
      smtLines: JSON.parse(JSON.stringify(updatedSnapshot.smtLines || [])),
      pcaLines: JSON.parse(JSON.stringify(updatedSnapshot.pcaLines || [])),
      cpuAssemblyLines: JSON.parse(JSON.stringify(updatedSnapshot.cpuAssemblyLines || [])),
      rackAssemblyLines: JSON.parse(JSON.stringify(updatedSnapshot.rackAssemblyLines || [])),
      qualityControl: {
        ...updatedSnapshot.qualityControl,
        items: updatedSnapshot.qualityControl?.items ? JSON.parse(JSON.stringify(updatedSnapshot.qualityControl.items)) : undefined,
      },
      troubleShooting: {
        ...updatedSnapshot.troubleShooting,
        items: updatedSnapshot.troubleShooting?.items ? JSON.parse(JSON.stringify(updatedSnapshot.troubleShooting.items)) : undefined,
      },
      warehouse: {
        ...updatedSnapshot.warehouse,
        items: updatedSnapshot.warehouse?.items ? JSON.parse(JSON.stringify(updatedSnapshot.warehouse.items)) : undefined,
      },
      engineering: updatedSnapshot.engineering
        ? {
            ...updatedSnapshot.engineering,
            items: updatedSnapshot.engineering.items ? JSON.parse(JSON.stringify(updatedSnapshot.engineering.items)) : undefined,
          }
        : updatedSite.engineering,
      otherSupport: {
        ...updatedSnapshot.otherSupport,
        items: updatedSnapshot.otherSupport?.items ? JSON.parse(JSON.stringify(updatedSnapshot.otherSupport.items)) : undefined,
      },
    };
  }

  return updatedSite;
}

/**
 * Fast direct adjustment of the 5 departments' DL and IDL numbers for a specific month
 */
export function directUpdateDepartmentManpower(
  site: SiteData,
  month: number,
  dept: 'mfg' | 'qc' | 'ts' | 'wh' | 'eng' | 'other',
  field: 'dl' | 'idl',
  value: number,
  currentSelectedMonth: number
): SiteData {
  const monthlyData = getOrInitSiteMonthlyData(site);
  const currentMonthData = monthlyData[month];
  if (!currentMonthData) return site;

  const snapshot = JSON.parse(JSON.stringify(currentMonthData.snapshot)) as MonthDepartmentSnapshot;
  const num = Math.max(0, Math.round(value));

  switch (dept) {
    case 'mfg':
      if (field === 'dl') {
        // Adjust offline DL to match difference
        const currentTotals = computeDepartmentTotalsFromSnapshot(snapshot);
        const diff = num - currentTotals.mfgDL;
        snapshot.assemblyOfflineDL = Math.max(0, (snapshot.assemblyOfflineDL || 0) + diff);
      } else {
        snapshot.assemblyIdl = num;
      }
      break;
    case 'qc':
      snapshot.qualityControl.dlMode = 'total';
      if (field === 'dl') {
        snapshot.qualityControl.oqcStandardDL = num;
        if (snapshot.qualityControl.items && snapshot.qualityControl.items.length > 0) {
          const currentTotal = snapshot.qualityControl.items.reduce(
            (s, it) => s + (Number(it.dl) || 0),
            0
          );
          const diff = num - currentTotal;
          if (diff >= 0) {
            snapshot.qualityControl.items[0].dl = (Number(snapshot.qualityControl.items[0].dl) || 0) + diff;
          } else {
            let remainingToDeduct = -diff;
            for (const it of snapshot.qualityControl.items) {
              if (remainingToDeduct <= 0) break;
              const cur = Number(it.dl) || 0;
              const deduct = Math.min(cur, remainingToDeduct);
              it.dl = cur - deduct;
              remainingToDeduct -= deduct;
            }
          }
        }
      } else {
        snapshot.qualityControl.oqcIndirectIDL = num;
        if (snapshot.qualityControl.items && snapshot.qualityControl.items.length > 0) {
          const currentTotal = snapshot.qualityControl.items.reduce((s, it) => s + (Number(it.idl) || 0), 0);
          const diff = num - currentTotal;
          snapshot.qualityControl.items[0].idl = Math.max(0, (Number(snapshot.qualityControl.items[0].idl) || 0) + diff);
        }
      }
      break;
    case 'ts':
      snapshot.troubleShooting.dlMode = 'total';
      if (field === 'dl') {
        snapshot.troubleShooting.dlEntry = num;
        if (snapshot.troubleShooting.items && snapshot.troubleShooting.items.length > 0) {
          const currentTotal = snapshot.troubleShooting.items.reduce(
            (s, it) => s + (Number(it.dl) || 0),
            0
          );
          const diff = num - currentTotal;
          if (diff >= 0) {
            snapshot.troubleShooting.items[0].dl = (Number(snapshot.troubleShooting.items[0].dl) || 0) + diff;
          } else {
            let remainingToDeduct = -diff;
            for (const it of snapshot.troubleShooting.items) {
              if (remainingToDeduct <= 0) break;
              const cur = Number(it.dl) || 0;
              const deduct = Math.min(cur, remainingToDeduct);
              it.dl = cur - deduct;
              remainingToDeduct -= deduct;
            }
          }
        }
      } else {
        snapshot.troubleShooting.idlEntry = num;
        if (snapshot.troubleShooting.items && snapshot.troubleShooting.items.length > 0) {
          const currentTotal = snapshot.troubleShooting.items.reduce((s, it) => s + (Number(it.idl) || 0), 0);
          const diff = num - currentTotal;
          snapshot.troubleShooting.items[0].idl = Math.max(0, (Number(snapshot.troubleShooting.items[0].idl) || 0) + diff);
        }
      }
      break;
    case 'wh':
      snapshot.warehouse.dlMode = 'total';
      if (field === 'dl') {
        snapshot.warehouse.logisticsDL = num;
        if (snapshot.warehouse.items && snapshot.warehouse.items.length > 0) {
          const currentTotal = snapshot.warehouse.items.reduce(
            (s, it) => s + (Number(it.dl) || 0),
            0
          );
          const diff = num - currentTotal;
          if (diff >= 0) {
            snapshot.warehouse.items[0].dl = (Number(snapshot.warehouse.items[0].dl) || 0) + diff;
          } else {
            let remainingToDeduct = -diff;
            for (const it of snapshot.warehouse.items) {
              if (remainingToDeduct <= 0) break;
              const cur = Number(it.dl) || 0;
              const deduct = Math.min(cur, remainingToDeduct);
              it.dl = cur - deduct;
              remainingToDeduct -= deduct;
            }
          }
        }
      } else {
        snapshot.warehouse.adminIDL = num;
        if (snapshot.warehouse.items && snapshot.warehouse.items.length > 0) {
          const currentTotal = snapshot.warehouse.items.reduce((s, it) => s + (Number(it.idl) || 0), 0);
          const diff = num - currentTotal;
          snapshot.warehouse.items[0].idl = Math.max(0, (Number(snapshot.warehouse.items[0].idl) || 0) + diff);
        }
      }
      break;
    case 'eng':
      if (!snapshot.engineering) {
        snapshot.engineering = { costCenter: 'DEPT-ENG-7601', dlEntry: 0, idlEntry: 0 };
      }
      snapshot.engineering.dlMode = 'total';
      if (field === 'dl') {
        snapshot.engineering.dlEntry = num;
        if (snapshot.engineering.items && snapshot.engineering.items.length > 0) {
          const currentTotal = snapshot.engineering.items.reduce(
            (s, it) => s + (Number(it.dl) || 0),
            0
          );
          const diff = num - currentTotal;
          if (diff >= 0) {
            snapshot.engineering.items[0].dl = (Number(snapshot.engineering.items[0].dl) || 0) + diff;
          } else {
            let remainingToDeduct = -diff;
            for (const it of snapshot.engineering.items) {
              if (remainingToDeduct <= 0) break;
              const cur = Number(it.dl) || 0;
              const deduct = Math.min(cur, remainingToDeduct);
              it.dl = cur - deduct;
              remainingToDeduct -= deduct;
            }
          }
        }
      } else {
        snapshot.engineering.idlEntry = num;
        if (snapshot.engineering.items && snapshot.engineering.items.length > 0) {
          const currentTotal = snapshot.engineering.items.reduce((s, it) => s + (Number(it.idl) || 0), 0);
          const diff = num - currentTotal;
          snapshot.engineering.items[0].idl = Math.max(0, (Number(snapshot.engineering.items[0].idl) || 0) + diff);
        }
      }
      break;
    case 'other':
      snapshot.otherSupport.dlMode = 'total';
      if (field === 'dl') {
        snapshot.otherSupport.dl = num;
        if (snapshot.otherSupport.items && snapshot.otherSupport.items.length > 0) {
          const currentTotal = snapshot.otherSupport.items.reduce(
            (s, it) => s + (Number(it.dl) || 0),
            0
          );
          const diff = num - currentTotal;
          if (diff >= 0) {
            snapshot.otherSupport.items[0].dl = (Number(snapshot.otherSupport.items[0].dl) || 0) + diff;
          } else {
            let remainingToDeduct = -diff;
            for (const it of snapshot.otherSupport.items) {
              if (remainingToDeduct <= 0) break;
              const cur = Number(it.dl) || 0;
              const deduct = Math.min(cur, remainingToDeduct);
              it.dl = cur - deduct;
              remainingToDeduct -= deduct;
            }
          }
        }
      } else if (field === 'idl') {
        snapshot.otherSupport.generalIDL = num;
        if (snapshot.otherSupport.items && snapshot.otherSupport.items.length > 0) {
          const currentTotal = snapshot.otherSupport.items.reduce((s, it) => s + (Number(it.idl) || 0), 0);
          const diff = num - currentTotal;
          snapshot.otherSupport.items[0].idl = Math.max(0, (Number(snapshot.otherSupport.items[0].idl) || 0) + diff);
        }
      }
      break;
  }

  return updateSiteMonthData(site, month, snapshot, currentSelectedMonth);
}

/**
 * Copies configuration from sourceMonth to targetMonth
 */
export function copyMonthData(
  site: SiteData,
  sourceMonth: number,
  targetMonth: number,
  currentSelectedMonth: number
): SiteData {
  const monthlyData = getOrInitSiteMonthlyData(site);
  const src = monthlyData[sourceMonth];
  if (!src) return site;

  const copiedSnapshot = JSON.parse(JSON.stringify(src.snapshot));
  return updateSiteMonthData(
    site,
    targetMonth,
    copiedSnapshot,
    currentSelectedMonth,
    `Copied and overwritten from Month ${sourceMonth}`
  );
}

/**
 * Synchronizes current month data across all 12 months
 */
export function syncCurrentMonthToAll(
  site: SiteData,
  sourceMonth: number,
  currentSelectedMonth: number
): SiteData {
  let updatedSite = site;
  const monthlyData = getOrInitSiteMonthlyData(site);
  const src = monthlyData[sourceMonth];
  if (!src) return site;

  for (let m = 1; m <= 12; m++) {
    if (m === sourceMonth) continue;
    const copiedSnapshot = JSON.parse(JSON.stringify(src.snapshot));
    updatedSite = updateSiteMonthData(
      updatedSite,
      m,
      copiedSnapshot,
      currentSelectedMonth,
      `Synchronized from Month ${sourceMonth} baseline across all months`
    );
  }

  return updatedSite;
}
