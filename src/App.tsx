/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ViewTab, TimePeriod, SiteData, NotificationItem, FeedbackItem, IeStandardSubTab, AnnualManpowerTab } from './types';
import { INITIAL_SITES, INITIAL_NOTIFICATIONS, INITIAL_FEEDBACKS } from './data/mockData';
import { calculateSiteMetrics, calculateOverallSite } from './utils/calculations';
import { generateMonthlyApsPlan, generateOverallApsPlan } from './utils/apsSchedule';

import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { SummaryCards } from './components/SummaryCards';
import { IEForecastView } from './components/IEForecastView';
import { ExecutiveOverviewView } from './components/ExecutiveOverviewView';
import { ApsDemandView } from './components/ApsDemandView';
import { HrActualView } from './components/HrActualView';
import { GlobalFeedbackView } from './components/GlobalFeedbackView';
import { Footer } from './components/Footer';
import { NotificationsModal } from './components/NotificationsModal';
import { SettingsModal } from './components/SettingsModal';
import { HtmlReportDownloadModal } from './components/HtmlReportDownloadModal';

const LOCAL_STORAGE_KEY = 'iec_manpower_sites_v5';

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('overview');
  const [ieSubTab, setIeSubTab] = useState<IeStandardSubTab>(() => {
    try {
      const saved = localStorage.getItem('ie_standard_view_mode');
      if (saved === 'historical_trend' || saved === 'five_functions') {
        return saved as IeStandardSubTab;
      }
    } catch {
      // ignore
    }
    return 'historical_trend';
  });

  const handleIeSubTabChange = (sub: IeStandardSubTab) => {
    setIeSubTab(sub);
    try {
      localStorage.setItem('ie_standard_view_mode', sub);
    } catch {
      // ignore
    }
  };

  const [overviewSubTab, setOverviewSubTab] = useState<AnnualManpowerTab>(() => {
    try {
      const saved = localStorage.getItem('executive_annual_manpower_tab');
      if (saved === 'trend' || saved === 'matrix' || saved === 'both') {
        return saved as AnnualManpowerTab;
      }
    } catch {
      // ignore
    }
    return 'trend';
  });

  const handleOverviewSubTabChange = (tab: AnnualManpowerTab) => {
    setOverviewSubTab(tab);
    try {
      localStorage.setItem('executive_annual_manpower_tab', tab);
    } catch {
      // ignore
    }
  };

  const [currentSiteId, setCurrentSiteId] = useState<string>('overall');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('MONTHLY');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(9);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>('14:32 Today');

  // Load sites from Embedded state (if in exported standalone HTML) or LocalStorage
  const [sites, setSites] = useState<Record<string, SiteData>>(() => {
    try {
      let parsed: any = null;

      // 1. Check embedded data from exported standalone HTML
      if (typeof window !== 'undefined' && (window as any).__IEC_EMBEDDED_SITES__) {
        const embedded = (window as any).__IEC_EMBEDDED_SITES__;
        if (embedded && typeof embedded === 'object' && Object.keys(embedded).length > 0) {
          parsed = embedded;
        }
      }

      // 2. Otherwise load from localStorage
      if (!parsed) {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
          parsed = JSON.parse(saved);
        }
      }

      if (parsed) {
        // Normalize loaded sites with fallback for new fields
        const normalized: Record<string, SiteData> = {};
        for (const [key, site] of Object.entries(parsed as Record<string, any>)) {
          // Exclude internal sub-plants that belong inside TAO
          if (key === 'tp08' || key === 'tp15' || key === 'tp16' || !INITIAL_SITES[key]) {
            continue;
          }
          const initSite = INITIAL_SITES[key] || INITIAL_SITES.tao;
          const migrateCodeField = (val: string | string[] | undefined): string | string[] | undefined => {
            if (!val) return val;
            if (Array.isArray(val)) {
              return val.map((s) => String(s).trim().replace(/^CC-(SMT|PCA|SYS|QC|TS|WH|OTH)-/i, 'DEPT-$1-'));
            }
            return String(val).replace(/CC-(SMT|PCA|SYS|QC|TS|WH|OTH)-/gi, 'DEPT-$1-');
          };
          const migrateLineName = (lineName: string | undefined): string | undefined => {
            if (!lineName) return lineName;
            if (key === 'ime2_bu2') {
              return lineName.replace(/^BU2-/i, 'IMX2-');
            }
            if (key === 'ime2_bu5_bu6') {
              return lineName.replace(/^BU56-/i, 'IMX5-');
            }
            return lineName;
          };
          const migratedName =
            key === 'ime2_bu2' && (!site.name || /^IM[EX]2\s*BU2$/i.test(site.name))
              ? 'IMX2'
              : key === 'ime2_bu5_bu6' && (!site.name || /^IM[EX]2\s*BU5\s*&?\s*BU6$/i.test(site.name))
              ? 'IMX5'
              : site.name ?? initSite.name;
          const migratedCode =
            key === 'ime2_bu2' && (!site.code || /^IM[EX]2-?BU2$/i.test(site.code))
              ? 'IMX2'
              : key === 'ime2_bu5_bu6' && (!site.code || /^IM[EX]2-?BU5\/6$/i.test(site.code))
              ? 'IMX5'
              : site.code ?? initSite.code;
          normalized[key] = {
            ...initSite,
            ...site,
            name: migratedName,
            code: migratedCode,
            smtCostCenter: migrateCodeField(site.smtCostCenter) ?? initSite.smtCostCenter,
            pcaCostCenter: migrateCodeField(site.pcaCostCenter) ?? initSite.pcaCostCenter,
            assemblyCostCenter: migrateCodeField(site.assemblyCostCenter) ?? initSite.assemblyCostCenter,
            plants: site.plants ?? initSite.plants,
            plantNote: site.plantNote ?? initSite.plantNote,
            yearlyBudgetManpower: site.yearlyBudgetManpower ?? initSite.yearlyBudgetManpower ?? 1290,
            yearlyBudgetDL: site.yearlyBudgetDL ?? initSite.yearlyBudgetDL ?? 1230,
            yearlyBudgetIDL: site.yearlyBudgetIDL ?? initSite.yearlyBudgetIDL ?? 60,
            actualHrIDL: site.actualHrIDL ?? initSite.actualHrIDL ?? 60,
            smtOfflineDL: site.smtOfflineDL ?? initSite.smtOfflineDL ?? 8,
            pcaOfflineDL: site.pcaOfflineDL ?? initSite.pcaOfflineDL ?? 6,
            assemblyOfflineDL: site.assemblyOfflineDL ?? initSite.assemblyOfflineDL ?? 12,
            smtOfflineShift: typeof site.smtOfflineShift === 'number' ? site.smtOfflineShift : (initSite.smtOfflineShift ?? 2),
            pcaOfflineShift: typeof site.pcaOfflineShift === 'number' ? site.pcaOfflineShift : (initSite.pcaOfflineShift ?? 2),
            assemblyOfflineShift: typeof site.assemblyOfflineShift === 'number' ? site.assemblyOfflineShift : (initSite.assemblyOfflineShift ?? 2),
            smtIdlShift: typeof site.smtIdlShift === 'number' ? site.smtIdlShift : (initSite.smtIdlShift ?? 2),
            pcaIdlShift: typeof site.pcaIdlShift === 'number' ? site.pcaIdlShift : (initSite.pcaIdlShift ?? 2),
            assemblyIdlShift: typeof site.assemblyIdlShift === 'number' ? site.assemblyIdlShift : (initSite.assemblyIdlShift ?? 2),
            smtLines: (site.smtLines || initSite.smtLines).map((l: any) => {
              const lineShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
              return {
                ...l,
                name: migrateLineName(l.name) ?? l.name,
                shift: lineShift,
                offlineDL: l.offlineDL ?? 0,
                offlineShift: typeof l.offlineShift === 'number' ? l.offlineShift : lineShift,
                idl: l.idl ?? 0,
                idlShift: typeof l.idlShift === 'number' ? l.idlShift : lineShift,
              };
            }),
            pcaLines: (site.pcaLines || initSite.pcaLines).map((l: any) => {
              const baseShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
              const faShift = l.faShift ?? baseShift ?? 1;
              const testShift = l.testShift ?? baseShift ?? 1;
              const packingShift = l.packingShift ?? baseShift ?? 1;
              const fallbackOfflineShift = Math.max(faShift, testShift, packingShift);
              return {
                ...l,
                name: migrateLineName(l.name) ?? l.name,
                faShift,
                testShift,
                packingShift,
                offlineDL: l.offlineDL ?? 0,
                offlineShift: typeof l.offlineShift === 'number' ? l.offlineShift : fallbackOfflineShift,
                idl: l.idl ?? 0,
                idlShift: typeof l.idlShift === 'number' ? l.idlShift : fallbackOfflineShift,
              };
            }),
            cpuAssemblyLines: (site.cpuAssemblyLines || initSite.cpuAssemblyLines).map((l: any) => {
              const baseShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
              const assyShift = l.assyShift ?? baseShift ?? 1;
              const testShift = l.testShift ?? baseShift ?? 1;
              const packShift = l.packShift ?? baseShift ?? 1;
              const fallbackOfflineShift = Math.max(assyShift, testShift, packShift);
              return {
                ...l,
                name: migrateLineName(l.name) ?? l.name,
                assyShift,
                testShift,
                packShift,
                offlineDL: l.offlineDL ?? 0,
                offlineShift: typeof l.offlineShift === 'number' ? l.offlineShift : fallbackOfflineShift,
                idl: l.idl ?? 0,
                idlShift: typeof l.idlShift === 'number' ? l.idlShift : fallbackOfflineShift,
              };
            }),
            rackAssemblyLines: (site.rackAssemblyLines || initSite.rackAssemblyLines || []).map((l: any) => {
              const baseShift = typeof l.shift === 'number' ? l.shift : (l.shift === 'Night' ? 2 : 1);
              const assyShift = l.assyShift ?? baseShift ?? 1;
              const testShift = l.testShift ?? baseShift ?? 1;
              const packShift = l.packShift ?? baseShift ?? 1;
              const fallbackOfflineShift = Math.max(assyShift, testShift, packShift);
              return {
                ...l,
                name: migrateLineName(l.name) ?? l.name,
                assyShift,
                testShift,
                packShift,
                offlineDL: l.offlineDL ?? 0,
                offlineShift: typeof l.offlineShift === 'number' ? l.offlineShift : fallbackOfflineShift,
                idl: l.idl ?? 0,
                idlShift: typeof l.idlShift === 'number' ? l.idlShift : fallbackOfflineShift,
              };
            }),
            qualityControl: {
              ...initSite.qualityControl,
              ...(site.qualityControl || {}),
              dlMode: 'total' as const,
              costCenter:
                migrateCodeField(site.qualityControl?.costCenter) ??
                initSite.qualityControl?.costCenter,
              pqcCostCenter: migrateCodeField(site.qualityControl?.pqcCostCenter) ?? initSite.qualityControl?.pqcCostCenter,
              oqcCostCenter: migrateCodeField(site.qualityControl?.oqcCostCenter) ?? initSite.qualityControl?.oqcCostCenter,
              pqcDL: site.qualityControl?.pqcDL ?? 0,
              pqcIDL:
                site.qualityControl?.pqcIDL ??
                ((site.qualityControl?.pqcDayShift || 0) + (site.qualityControl?.pqcNightShift || 0)),
              items: site.qualityControl?.items
                ? site.qualityControl.items.map((it: any) => {
                    const shift = typeof it.shift === 'number' ? it.shift : 1;
                    const idlShift = typeof it.idlShift === 'number' ? it.idlShift : 1;
                    const dl =
                      site.qualityControl?.dlMode === 'total'
                        ? Number(it.dl) || 0
                        : (Number(it.dl) || 0) * shift;
                    return {
                      ...it,
                      shift,
                      idlShift,
                      dl,
                    };
                  })
                : undefined,
            },
            troubleShooting: {
              ...initSite.troubleShooting,
              ...(site.troubleShooting || {}),
              dlMode: 'total' as const,
              costCenter: migrateCodeField(site.troubleShooting?.costCenter) ?? initSite.troubleShooting?.costCenter,
              items: site.troubleShooting?.items
                ? site.troubleShooting.items.map((it: any) => {
                    const shift = typeof it.shift === 'number' ? it.shift : 1;
                    const idlShift = typeof it.idlShift === 'number' ? it.idlShift : 1;
                    const dl =
                      site.troubleShooting?.dlMode === 'total'
                        ? Number(it.dl) || 0
                        : (Number(it.dl) || 0) * shift;
                    return {
                      ...it,
                      shift,
                      idlShift,
                      dl,
                    };
                  })
                : undefined,
            },
            warehouse: {
              ...initSite.warehouse,
              ...(site.warehouse || {}),
              dlMode: 'total' as const,
              costCenter: migrateCodeField(site.warehouse?.costCenter) ?? initSite.warehouse?.costCenter,
              items: site.warehouse?.items
                ? site.warehouse.items.map((it: any) => {
                    const shift = typeof it.shift === 'number' ? it.shift : 1;
                    const idlShift = typeof it.idlShift === 'number' ? it.idlShift : 1;
                    const dl =
                      site.warehouse?.dlMode === 'total'
                        ? Number(it.dl) || 0
                        : (Number(it.dl) || 0) * shift;
                    return {
                      ...it,
                      shift,
                      idlShift,
                      dl,
                    };
                  })
                : undefined,
            },
            engineering: {
              ...initSite.engineering,
              ...(site.engineering || {}),
              dlMode: 'total' as const,
              costCenter: migrateCodeField(site.engineering?.costCenter) ?? initSite.engineering?.costCenter,
              dlEntry: site.engineering?.dlEntry ?? initSite.engineering?.dlEntry ?? 0,
              idlEntry: site.engineering?.idlEntry ?? initSite.engineering?.idlEntry ?? 0,
              items: site.engineering?.items
                ? site.engineering.items.map((it: any) => {
                    const shift = typeof it.shift === 'number' ? it.shift : 1;
                    const idlShift = typeof it.idlShift === 'number' ? it.idlShift : 1;
                    const dl =
                      site.engineering?.dlMode === 'total'
                        ? Number(it.dl) || 0
                        : (Number(it.dl) || 0) * shift;
                    return {
                      ...it,
                      shift,
                      idlShift,
                      dl,
                    };
                  })
                : undefined,
            },
            otherSupport: {
              ...initSite.otherSupport,
              ...(site.otherSupport || {}),
              dlMode: 'total' as const,
              costCenter: migrateCodeField(site.otherSupport?.costCenter) ?? initSite.otherSupport?.costCenter,
              items: site.otherSupport?.items
                ? site.otherSupport.items.map((it: any) => {
                    const shift = typeof it.shift === 'number' ? it.shift : 1;
                    const idlShift = typeof it.idlShift === 'number' ? it.idlShift : 1;
                    const dl =
                      site.otherSupport?.dlMode === 'total'
                        ? Number(it.dl) || 0
                        : (Number(it.dl) || 0) * shift;
                    return {
                      ...it,
                      shift,
                      idlShift,
                      dl,
                    };
                  })
                : undefined,
            },
          };
        }
        // Ensure all initial sites exist in normalized
        for (const [k, initVal] of Object.entries(INITIAL_SITES)) {
          if (!normalized[k]) {
            normalized[k] = initVal;
          }
        }
        return normalized;
      }
    } catch (e) {
      console.error('Error loading state from localStorage:', e);
    }
    return INITIAL_SITES;
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>(INITIAL_FEEDBACKS);

  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showDownloadReport, setShowDownloadReport] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // Save sites to LocalStorage when changed
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sites));
    } catch (e) {
      console.error('Error saving state to localStorage:', e);
    }
  }, [sites]);

  const overallSite = React.useMemo(() => calculateOverallSite(sites), [sites]);
  const currentSite =
    currentSiteId === 'overall'
      ? overallSite
      : sites[currentSiteId] || sites['tao'] || Object.values(sites)[0];
  const metrics = calculateSiteMetrics(currentSite, timePeriod);

  const currentApsPlan = React.useMemo(
    () =>
      currentSiteId === 'overall'
        ? generateOverallApsPlan(sites, selectedYear, selectedMonth)
        : generateMonthlyApsPlan(currentSite, selectedYear, selectedMonth),
    [currentSiteId, sites, currentSite, selectedYear, selectedMonth]
  );

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  const handleUpdateSite = (updatedSite: SiteData) => {
    if (updatedSite.id === 'overall') {
      showToast('Consolidated overall view is automatically calculated from all plant baselines.');
      return;
    }
    setSites((prev) => ({
      ...prev,
      [updatedSite.id]: updatedSite,
    }));
  };

  const handleRecalculate = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' Today';
    setLastUpdatedTime(timeStr);
    showToast(`Recalculated Net Capacity Gap for ${currentSite.name}: ${metrics.netGap} DL`);
  };

  const handleSave = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' Today';
    setLastUpdatedTime(timeStr);
    showToast(`Saved IE Forecast Standards for ${currentSite.name} successfully.`);
  };

  const handleResetDefaults = () => {
    setSites(INITIAL_SITES);
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch (e) {}
    showToast('Factory standards reset to default baseline.');
  };

  const handleMarkAllNotifsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleAddFeedback = (newItem: FeedbackItem) => {
    setFeedbacks((prev) => [newItem, ...prev]);
    showToast('Revision request submitted for review.');
  };

  const handleUpdateFeedbackStatus = (
    id: string,
    newStatus: 'Approved' | 'Pending Review' | 'In Discussion'
  ) => {
    setFeedbacks((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: newStatus } : f))
    );
    showToast(`Revision request marked as ${newStatus}.`);
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#040406] text-[#e5e1e6] font-['Inter',sans-serif]">
      {/* Toast Banner */}
      {toast && (
        <div className="fixed top-4 right-10 z-50 bg-[#ffb86b] text-[#492900] px-4 py-2.5 rounded-lg shadow-2xl font-['JetBrains_Mono'] text-xs font-bold flex items-center gap-2 border border-[#cd8939] animate-in fade-in slide-in-from-top-4 duration-200">
          <span className="material-symbols-outlined text-base">info</span>
          <span>{toast}</span>
        </div>
      )}

      {/* Side Navigation Shell */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        ieSubTab={ieSubTab}
        onIeSubTabChange={handleIeSubTabChange}
        overviewSubTab={overviewSubTab}
        onOverviewSubTabChange={handleOverviewSubTabChange}
        onOpenSettings={() => setShowSettings(true)}
        onOpenSupport={() =>
          showToast('Support Center: Contact IE Operations Desk at ext. #8812')
        }
      />

      {/* Main Content Canvas */}
      <main className="ml-[280px] w-[calc(100%-280px)] h-screen flex flex-col relative overflow-hidden bg-[#131316]">
        {/* Top Navigation Header */}
        <Header
          activeTab={activeTab}
          currentSite={currentSite}
          sites={sites}
          onSelectSite={(id) => setCurrentSiteId(id)}
          timePeriod={timePeriod}
          onToggleTimePeriod={setTimePeriod}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          onChangeYear={setSelectedYear}
          onChangeMonth={setSelectedMonth}
          unreadNotifCount={unreadNotifCount}
          onOpenNotifications={() => setShowNotifications(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenDownloadReport={() => setShowDownloadReport(true)}
          onTabChange={setActiveTab}
        />

        {/* Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 lg:p-8 xl:p-10 max-w-[1920px] w-full mx-auto custom-scrollbar">
          {/* Summary KPIs bar (shown on non-overview tabs; on overview tab, it is embedded below Annual Manpower Trend) */}
          {activeTab !== 'overview' && activeTab !== 'ie_forecast' && (
            <SummaryCards
              metrics={metrics}
              apsDemandDL={currentApsPlan.totalApsDemandDL}
              apsDemandIDL={currentApsPlan.fixedIDL}
              apsPlan={currentApsPlan}
              hrActualDL={currentSite.actualHrDL}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              currentSite={currentSite}
              sites={sites}
              activeTab={activeTab}
            />
          )}

          {/* Dynamic Tab Views */}
          {activeTab === 'ie_forecast' && (
            <IEForecastView
              site={currentSite}
              onUpdateSite={handleUpdateSite}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onChangeMonth={setSelectedMonth}
              onChangeYear={setSelectedYear}
              subTab={ieSubTab}
              onSubTabChange={handleIeSubTabChange}
            />
          )}

          {activeTab === 'overview' && (
            <ExecutiveOverviewView
              sites={sites}
              currentSite={currentSite}
              timePeriod={timePeriod}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onSelectSite={(id) => setCurrentSiteId(id)}
              onNavigateToForecast={() => setActiveTab('ie_forecast')}
              annualManpowerTab={overviewSubTab}
              onAnnualManpowerTabChange={handleOverviewSubTabChange}
              summaryCards={
                <SummaryCards
                  metrics={metrics}
                  apsDemandDL={currentApsPlan.totalApsDemandDL}
                  apsDemandIDL={currentApsPlan.fixedIDL}
                  apsPlan={currentApsPlan}
                  hrActualDL={currentSite.actualHrDL}
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  currentSite={currentSite}
                  sites={sites}
                  activeTab={activeTab}
                />
              }
            />
          )}

          {activeTab === 'aps_demand' && (
            <ApsDemandView
              site={currentSite}
              sites={sites}
              timePeriod={timePeriod}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onNavigateToForecast={() => setActiveTab('ie_forecast')}
              onSelectSite={(id) => setCurrentSiteId(id)}
            />
          )}

          {activeTab === 'hr_actual' && (
            <HrActualView
              site={currentSite}
              sites={sites}
              timePeriod={timePeriod}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onNavigateToForecast={() => setActiveTab('ie_forecast')}
            />
          )}

          {activeTab === 'global_feedback' && (
            <GlobalFeedbackView
              feedbacks={feedbacks}
              onAddFeedback={handleAddFeedback}
              onUpdateStatus={handleUpdateFeedbackStatus}
            />
          )}
        </div>

        {/* Action Footer */}
        <Footer
          onRecalculate={handleRecalculate}
          onSave={handleSave}
          lastUpdatedTime={lastUpdatedTime}
        />
      </main>

      {/* Slide-over Notifications Drawer */}
      {showNotifications && (
        <NotificationsModal
          notifications={notifications}
          onClose={() => setShowNotifications(false)}
          onMarkAllRead={handleMarkAllNotifsRead}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onResetDefaults={handleResetDefaults}
        />
      )}

      {/* HTML Report Download Modal */}
      <HtmlReportDownloadModal
        isOpen={showDownloadReport}
        onClose={() => setShowDownloadReport(false)}
        currentSite={currentSite}
        sites={sites}
        timePeriod={timePeriod}
        onToast={showToast}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
      />
    </div>
  );
}
