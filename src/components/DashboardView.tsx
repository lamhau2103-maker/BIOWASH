import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Copy,
  Database,
  Eye,
  Filter,
  LayoutGrid,
  ListChecks,
  Map as MapIcon,
  MoreHorizontal,
  Phone,
  Pin,
  Play,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  X,
} from 'lucide-react';
import { DeviceType } from '../hooks/useDevice';
import {
  DashboardWidgetConfig,
  UIPreferences,
  WidgetSize,
} from '../hooks/useUIPreferences';
import { repository } from '../lib/repository';
import {
  AppSettings,
  ChecklistItem,
  CorrectiveAction,
  Inspection,
  InspectionResultRow,
  SEVERITY_LABELS,
  Site,
  SiteOverview,
  SiteType,
  SITE_TYPE_LABELS,
  UserRole,
  VehicleWash,
} from '../types/database';
import { AnimatedCounter, CircularGauge } from './CommonUI';
import { LeafletSitesMap, SiteDetailView } from './SiteMapAndDetail';
import {
  Glossy3DBarShape,
  Glossy3DChartDefs,
  Glossy3DHorizontalBarShape,
  Glossy3DPieChart,
} from './Glossy3DCharts';

interface DashboardViewProps {
  deviceType: DeviceType;
  uiPrefs: UIPreferences;
  overview: SiteOverview[];
  sites: Site[];
  checklistItems: ChecklistItem[];
  inspections: Inspection[];
  inspectionResults: InspectionResultRow[];
  correctiveActions: CorrectiveAction[];
  vehicleWashes: VehicleWash[];
  settings: AppSettings;
  userRole: UserRole;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onStartInspection: (siteId: string) => void;
  onNavigateTab: (
    tab: 'overview' | 'inspect' | 'actions' | 'history' | 'settings',
    siteId?: string
  ) => void;
  onOpenManageSites: (editSite?: Site) => void;
  onOpenManageItems: (site: Site) => void;
  onRefresh: () => void;
  onShowToast: (msg: string) => void;
  onSyncLegacyData?: () => void;
  isSyncingLegacy?: boolean;
  onOpenSqlModal?: () => void;
}

type PeriodFilter = 'today' | '7d' | '30d' | 'custom';

function getDesktopColSpan(size: WidgetSize, deviceType: DeviceType): string {
  if (deviceType === 'mobile') return 'col-span-12';
  if (deviceType === 'tablet') {
    return size === 'full' || size === 'large' ? 'col-span-12' : 'col-span-6';
  }
  switch (size) {
    case 'small':
      return 'col-span-12 lg:col-span-4';
    case 'medium':
      return 'col-span-12 lg:col-span-6';
    case 'large':
      return 'col-span-12 lg:col-span-8';
    case 'full':
    default:
      return 'col-span-12';
  }
}

/* -------------------------------------------------------------------------- */
/* MEMOIZED 3D GLOSSY CHARTS (Zero Jitter, Fixed Height h-[260px], min-w-0)   */
/* -------------------------------------------------------------------------- */

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(15, 23, 42, 0.94)',
  backdropFilter: 'blur(10px)',
  borderRadius: '12px',
  border: '1.5px solid rgba(56, 189, 248, 0.45)',
  color: '#f8fafc',
  fontSize: '12px',
  fontWeight: 600,
  padding: '8px 12px',
  boxShadow: '0 14px 30px -6px rgba(15, 23, 42, 0.35)',
};

const ComplianceTrendChart = React.memo<{
  data: Array<{ date: string; fullDate: string; score: number; count: number }>;
  thresholdGood: number;
  thresholdWarning: number;
}>(({ data, thresholdGood, thresholdWarning }) => {
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 14, right: 16, left: -12, bottom: 4 }}>
          <defs>
            <linearGradient id="complianceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.42} />
              <stop offset="55%" stopColor="#0284c7" stopOpacity={0.18} />
              <stop offset="100%" stopColor="#0284c7" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="complianceLine3D" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
            <filter id="complianceGlow" x="-10%" y="-20%" width="120%" height="150%">
              <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#0284c7" floodOpacity="0.32" />
            </filter>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
            axisLine={{ stroke: '#cbd5e1' }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 90, 100]}
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            contentStyle={CHART_TOOLTIP_STYLE}
            labelFormatter={(_label, payload) => {
              const row = payload?.[0]?.payload as
                | { fullDate?: string; count?: number }
                | undefined;
              if (!row) return String(_label);
              return row.count
                ? `Ngày ${row.fullDate} (${row.count} lượt KT)`
                : `Ngày ${row.fullDate}`;
            }}
            formatter={(val) => [`${Number(val ?? 0)}%`, 'Điểm tuân thủ']}
          />
          <ReferenceLine
            y={thresholdGood}
            stroke="#10b981"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            label={{
              value: `Chuẩn ${thresholdGood}%`,
              fill: '#059669',
              fontSize: 10,
              fontWeight: 700,
              position: 'insideTopRight',
            }}
          />
          <ReferenceLine
            y={thresholdWarning}
            stroke="#f59e0b"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            label={{
              value: `Cảnh báo ${thresholdWarning}%`,
              fill: '#d97706',
              fontSize: 10,
              fontWeight: 700,
              position: 'insideBottomRight',
            }}
          />
          <Area
            type="monotone"
            dataKey="score"
            name="Điểm tuân thủ (%)"
            stroke="url(#complianceLine3D)"
            strokeWidth={3.2}
            fill="url(#complianceAreaGrad)"
            filter="url(#complianceGlow)"
            connectNulls
            isAnimationActive={false}
            dot={{ r: 4.5, fill: '#ffffff', stroke: '#0284c7', strokeWidth: 2.5 }}
            activeDot={{ r: 6.5, fill: '#38bdf8', stroke: '#ffffff', strokeWidth: 2.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});
ComplianceTrendChart.displayName = 'ComplianceTrendChart';

const SiteRankingChart = React.memo<{
  data: Array<{ siteId: string; name: string; fullName: string; score: number }>;
  thresholdGood: number;
  thresholdWarning: number;
  highlightedSiteId: string | null;
}>(({ data, thresholdGood, thresholdWarning, highlightedSiteId }) => {
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, left: 6, bottom: 4 }}>
          <Glossy3DChartDefs />
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
            axisLine={{ stroke: '#cbd5e1' }}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={130}
            tick={{ fill: '#0f172a', fontSize: 11, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={CHART_TOOLTIP_STYLE}
            labelFormatter={(_label, payload) =>
              (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName || String(_label)
            }
            formatter={(val) => [`${Number(val ?? 0)}%`, 'Tuân thủ']}
          />
          <ReferenceLine x={thresholdGood} stroke="#10b981" strokeDasharray="4 4" />
          <Bar
            dataKey="score"
            name="Điểm (%)"
            barSize={20}
            shape={<Glossy3DHorizontalBarShape />}
            isAnimationActive={false}
          >
            {data.map((entry) => {
              const color =
                entry.score >= thresholdGood
                  ? '#10b981'
                  : entry.score >= thresholdWarning
                  ? '#f59e0b'
                  : '#f43f5e';
              const dimmed = highlightedSiteId && entry.siteId !== highlightedSiteId;
              return (
                <Cell
                  key={entry.siteId}
                  fill={color}
                  fillOpacity={dimmed ? 0.25 : 1}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});
SiteRankingChart.displayName = 'SiteRankingChart';

const GroupErrorDonutChart = React.memo<{
  data: Array<{ name: string; value: number; pct: number }>;
  totalErrors: number;
}>(({ data, totalErrors }) => {
  return <Glossy3DPieChart data={data} totalErrors={totalErrors} />;
});
GroupErrorDonutChart.displayName = 'GroupErrorDonutChart';

const VehiclesByTypeChart = React.memo<{
  data: Array<{ type: string; dat: number; khongDat: number }>;
}>(({ data }) => {
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 14, right: 16, left: -12, bottom: 4 }}>
          <Glossy3DChartDefs />
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" vertical={false} />
          <XAxis
            dataKey="type"
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
            axisLine={{ stroke: '#cbd5e1' }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: '12px', color: '#0f172a', fontWeight: 600 }} />
          <Bar
            dataKey="dat"
            name="Đạt"
            fill="#10b981"
            barSize={24}
            shape={<Glossy3DBarShape />}
            isAnimationActive={false}
          />
          <Bar
            dataKey="khongDat"
            name="Không đạt"
            fill="#f43f5e"
            barSize={24}
            shape={<Glossy3DBarShape />}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});
VehiclesByTypeChart.displayName = 'VehiclesByTypeChart';

/* -------------------------------------------------------------------------- */
/* MAIN DASHBOARD VIEW                                                        */
/* -------------------------------------------------------------------------- */

export const DashboardView: React.FC<DashboardViewProps> = ({
  deviceType,
  uiPrefs,
  overview,
  sites,
  checklistItems,
  inspections,
  inspectionResults,
  correctiveActions,
  vehicleWashes,
  settings,
  userRole,
  searchInputRef,
  onStartInspection,
  onNavigateTab,
  onOpenManageSites,
  onOpenManageItems,
  onRefresh,
  onShowToast,
  onSyncLegacyData,
  isSyncingLegacy,
  onOpenSqlModal,
}) => {
  const activeSites = useMemo(() => sites.filter((s) => s.is_active), [sites]);

  // Sticky Filters
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | SiteType>('all');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [quickSearch, setQuickSearch] = useState<string>('');

  // Interactive Cross-Filter when clicking a site card
  const [crossFilterSiteId, setCrossFilterSiteId] = useState<string | null>(null);

  // Site Card Quick-Action "..." Menu
  const [openMenuSiteId, setOpenMenuSiteId] = useState<string | null>(null);

  // Slide-over Drawer for Open Errors ("all" or specific siteId)
  const [errorDrawerSiteId, setErrorDrawerSiteId] = useState<string | 'all' | null>(null);
  const [resolvingActionId, setResolvingActionId] = useState<string | null>(null);

  // View Modes & Sorting for Sites
  const [siteViewMode, setSiteViewMode] = useState<'grid' | 'map'>('grid');
  const [siteSort, setSiteSort] = useState<'worst' | 'name' | 'recent'>('worst');
  const [comparisonMode, setComparisonMode] = useState<'compliance' | 'items' | 'activity'>(
    'compliance'
  );

  // Selected site for detail view
  const [detailSite, setDetailSite] = useState<Site | null>(null);

  // Close "..." dropdown on outside click
  useEffect(() => {
    if (!openMenuSiteId) return;
    const handleDocClick = () => setOpenMenuSiteId(null);
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  }, [openMenuSiteId]);

  // Compute time boundaries
  const { startMs, prevStartMs, prevEndMs } = useMemo(() => {
    const now = Date.now();
    const dayMs = 86400000;
    if (period === 'today') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const s = startOfToday.getTime();
      return { startMs: s, prevStartMs: s - dayMs, prevEndMs: s };
    }
    if (period === '7d') {
      return { startMs: now - 7 * dayMs, prevStartMs: now - 14 * dayMs, prevEndMs: now - 7 * dayMs };
    }
    if (period === 'custom' && customFrom) {
      const s = new Date(customFrom).getTime();
      const e = customTo ? new Date(customTo).getTime() + dayMs : now;
      const span = Math.max(dayMs, e - s);
      return { startMs: s, prevStartMs: s - span, prevEndMs: s };
    }
    // '30d' = Tháng này (30 ngày)
    return { startMs: now - 30 * dayMs, prevStartMs: now - 60 * dayMs, prevEndMs: now - 30 * dayMs };
  }, [period, customFrom, customTo]);

  // Filtered Sites (Top toolbar filters)
  const filteredSites = useMemo(() => {
    return activeSites.filter((s) => {
      if (typeFilter !== 'all' && s.site_type !== typeFilter) return false;
      if (siteFilter !== 'all' && s.id !== siteFilter) return false;
      if (quickSearch.trim()) {
        const q = quickSearch.toLowerCase();
        const matchName = s.name.toLowerCase().includes(q);
        const matchAddr = (s.address || '').toLowerCase().includes(q);
        const matchMgr = (s.manager_name || '').toLowerCase().includes(q);
        if (!matchName && !matchAddr && !matchMgr) return false;
      }
      return true;
    });
  }, [activeSites, typeFilter, siteFilter, quickSearch]);

  const filteredSiteIds = useMemo(() => new Set(filteredSites.map((s) => s.id)), [filteredSites]);

  // Clear crossFilter if site is no longer in filteredSites
  useEffect(() => {
    if (crossFilterSiteId && !filteredSiteIds.has(crossFilterSiteId)) {
      setCrossFilterSiteId(null);
    }
  }, [crossFilterSiteId, filteredSiteIds]);

  const crossFilteredSite = useMemo(
    () => (crossFilterSiteId ? activeSites.find((s) => s.id === crossFilterSiteId) || null : null),
    [crossFilterSiteId, activeSites]
  );

  // Analytics Scope: narrows to crossFilterSiteId when a site card is clicked
  const analyticsSites = useMemo(
    () =>
      crossFilterSiteId
        ? filteredSites.filter((s) => s.id === crossFilterSiteId)
        : filteredSites,
    [filteredSites, crossFilterSiteId]
  );
  const analyticsSiteIds = useMemo(
    () => new Set(analyticsSites.map((s) => s.id)),
    [analyticsSites]
  );

  const overviewMap = useMemo(() => {
    const m = new Map<string, SiteOverview>();
    overview.forEach((o) => m.set(o.site_id, o));
    return m;
  }, [overview]);

  // System-wide Filtered Inspections & Washes (for Executive KPIs)
  const currentInspections = useMemo(() => {
    return inspections.filter((ins) => {
      if (!filteredSiteIds.has(ins.site_id)) return false;
      const t = new Date(ins.started_at).getTime();
      return t >= startMs;
    });
  }, [inspections, filteredSiteIds, startMs]);

  const prevInspections = useMemo(() => {
    return inspections.filter((ins) => {
      if (!filteredSiteIds.has(ins.site_id)) return false;
      const t = new Date(ins.started_at).getTime();
      return t >= prevStartMs && t < prevEndMs;
    });
  }, [inspections, filteredSiteIds, prevStartMs, prevEndMs]);

  // Analytics-scoped Inspections & Washes (respects crossFilterSiteId)
  const analyticsInspections = useMemo(() => {
    return currentInspections.filter((ins) => analyticsSiteIds.has(ins.site_id));
  }, [currentInspections, analyticsSiteIds]);

  const analyticsWashes = useMemo(() => {
    return vehicleWashes.filter((w) => {
      if (!analyticsSiteIds.has(w.site_id)) return false;
      const t = new Date(w.started_at).getTime();
      return t >= startMs;
    });
  }, [vehicleWashes, analyticsSiteIds, startMs]);

  // Open Corrective Actions
  const filteredActions = useMemo(() => {
    return correctiveActions.filter((a) => filteredSiteIds.has(a.site_id));
  }, [correctiveActions, filteredSiteIds]);

  const openActions = useMemo(
    () => filteredActions.filter((a) => a.status !== 'closed'),
    [filteredActions]
  );

  const analyticsActions = useMemo(
    () => correctiveActions.filter((a) => analyticsSiteIds.has(a.site_id)),
    [correctiveActions, analyticsSiteIds]
  );

  const analyticsOpenActions = useMemo(
    () => analyticsActions.filter((a) => a.status !== 'closed'),
    [analyticsActions]
  );

  // EXECUTIVE KPI BAR CALCULATIONS (4 Key Metrics)
  const executiveKpis = useMemo(() => {
    // 1. Average system compliance + delta vs previous inspection period
    const scoredInsp = currentInspections.filter((i) => i.score !== null);
    let avgCompliance = 100;
    if (scoredInsp.length > 0) {
      avgCompliance =
        scoredInsp.reduce((acc, i) => acc + (i.score || 0), 0) / scoredInsp.length;
    } else {
      const ovScored = filteredSites
        .map((s) => overviewMap.get(s.id)?.compliance_pct)
        .filter((v): v is number => v !== null && v !== undefined);
      if (ovScored.length > 0) {
        avgCompliance = ovScored.reduce((a, b) => a + b, 0) / ovScored.length;
      }
    }

    const prevScored = prevInspections.filter((i) => i.score !== null);
    let prevAvg = avgCompliance;
    if (prevScored.length > 0) {
      prevAvg = prevScored.reduce((acc, i) => acc + (i.score || 0), 0) / prevScored.length;
    }
    const complianceDelta = Math.round((avgCompliance - prevAvg) * 10) / 10;

    // 2. Total Open Errors
    const now = Date.now();
    const overdueCount = openActions.filter(
      (a) => a.due_date && new Date(a.due_date).getTime() + 86400000 < now
    ).length;
    const highRiskCount = openActions.filter((a) => a.severity === 'nguy_co_cao').length;

    // 3. Vehicles Sanitized Today
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayWashes = vehicleWashes.filter(
      (w) => filteredSiteIds.has(w.site_id) && w.started_at.slice(0, 10) === todayStr
    );
    const todayWashesPass = todayWashes.filter((w) => w.result === 'dat').length;

    // 4. Compliant Sites Ratio (>= thresholdGood & 0 critical_fail)
    const totalSitesCount = filteredSites.length;
    const compliantSitesCount = filteredSites.filter((s) => {
      const ov = overviewMap.get(s.id);
      const pct = ov?.compliance_pct ?? 100;
      const crit = ov?.critical_fail ?? 0;
      return crit === 0 && pct >= settings.thresholdGood;
    }).length;
    const compliantSitesPct =
      totalSitesCount > 0 ? Math.round((compliantSitesCount / totalSitesCount) * 100) : 100;

    const overdueSites = filteredSites.filter((s) => {
      const ov = overviewMap.get(s.id);
      const lastDate = ov?.last_checked_at;
      if (!lastDate) return true;
      const daysSince = (now - new Date(lastDate).getTime()) / 86400000;
      return daysSince > (s.inspect_cycle_days || 7);
    });

    return {
      avgCompliance,
      complianceDelta,
      openErrorsCount: openActions.length,
      overdueCount,
      highRiskCount,
      todayWashesCount: todayWashes.length,
      todayWashesPass,
      compliantSitesCount,
      totalSitesCount,
      compliantSitesPct,
      overdueSites,
    };
  }, [
    currentInspections,
    prevInspections,
    filteredSites,
    overviewMap,
    openActions,
    vehicleWashes,
    filteredSiteIds,
    settings.thresholdGood,
  ]);

  // "CẦN XỬ LÝ NGAY" Priority Queue (respects crossFilterSiteId)
  const urgentItems = useMemo(() => {
    const list: Array<{
      id: string;
      type: 'action' | 'overdue_site';
      site: Site;
      title: string;
      badge: string;
      assignee: string;
      phone: string | null;
      actionObj?: CorrectiveAction;
    }> = [];

    const siteLookup = new Map<string, Site>();
    sites.forEach((s) => siteLookup.set(s.id, s));

    const sortedOpen = [...analyticsOpenActions].sort((a, b) => {
      const rank = (sev: string | null) =>
        sev === 'nguy_co_cao' ? 3 : sev === 'nghiem_trong' ? 2 : 1;
      return rank(b.severity) - rank(a.severity);
    });

    const now = Date.now();
    for (const act of sortedOpen) {
      if (list.length >= 5) break;
      const s = siteLookup.get(act.site_id);
      if (!s) continue;
      const isLate = act.due_date && new Date(act.due_date).getTime() + 86400000 < now;
      const daysLate = isLate
        ? Math.max(1, Math.floor((now - new Date(act.due_date!).getTime()) / 86400000))
        : 0;

      if (isLate || act.severity === 'nguy_co_cao' || act.severity === 'nghiem_trong') {
        list.push({
          id: `act_${act.id}`,
          type: 'action',
          site: s,
          title: act.description,
          badge: isLate
            ? `Quá hạn ${daysLate} ngày`
            : SEVERITY_LABELS[act.severity || 'nghiem_trong'],
          assignee: act.assignee || s.manager_name || 'Chưa phân công',
          phone: s.manager_phone,
          actionObj: act,
        });
      }
    }

    for (const s of executiveKpis.overdueSites) {
      if (list.length >= 5) break;
      if (!analyticsSiteIds.has(s.id)) continue;
      const ov = overviewMap.get(s.id);
      const daysSince = ov?.last_checked_at
        ? Math.floor((now - new Date(ov.last_checked_at).getTime()) / 86400000)
        : null;
      list.push({
        id: `site_${s.id}`,
        type: 'overdue_site',
        site: s,
        title: daysSince
          ? `Quá hạn kiểm tra định kỳ (${daysSince}/${s.inspect_cycle_days} ngày)`
          : `Chưa thực hiện kiểm tra lần đầu (chu kỳ ${s.inspect_cycle_days} ngày)`,
        badge: 'Quá hạn KT',
        assignee: s.manager_name || 'Quản lý trạm',
        phone: s.manager_phone,
      });
    }

    return list.slice(0, 5);
  }, [analyticsOpenActions, executiveKpis.overdueSites, analyticsSiteIds, sites, overviewMap]);

  // Sorted Sites for Grid
  const sortedSites = useMemo(() => {
    const arr = [...filteredSites];
    arr.sort((a, b) => {
      const ovA = overviewMap.get(a.id);
      const ovB = overviewMap.get(b.id);
      if (siteSort === 'name') {
        return a.name.localeCompare(b.name, 'vi');
      }
      if (siteSort === 'recent') {
        const tA = ovA?.last_checked_at ? new Date(ovA.last_checked_at).getTime() : 0;
        const tB = ovB?.last_checked_at ? new Date(ovB.last_checked_at).getTime() : 0;
        return tB - tA;
      }
      const pctA = ovA?.compliance_pct ?? 100;
      const pctB = ovB?.compliance_pct ?? 100;
      return pctA - pctB;
    });
    return arr;
  }, [filteredSites, overviewMap, siteSort]);

  // --- ANALYTICS CHARTS DATA (Responsive to Cross-Filter) ---
  const trendData = useMemo(() => {
    const byDayKey = new Map<
      string,
      { label: string; fullDate: string; total: number; count: number; ts: number }
    >();

    const completed = analyticsInspections
      .filter((i) => i.score !== null)
      .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());

    completed.forEach((i) => {
      const dt = new Date(i.started_at);
      const key = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
      const fullDate = dt.toLocaleDateString('vi-VN');
      const cur = byDayKey.get(key) || {
        label,
        fullDate,
        total: 0,
        count: 0,
        ts: dt.getTime(),
      };
      cur.total += i.score || 0;
      cur.count += 1;
      byDayKey.set(key, cur);
    });

    if (byDayKey.size === 0) {
      const fallbackScore = crossFilteredSite
        ? Math.round(overviewMap.get(crossFilteredSite.id)?.compliance_pct ?? 100)
        : Math.round(executiveKpis.avgCompliance);
      const todayLabel = new Date().toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
      });
      return [
        { date: 'Kỳ trước', fullDate: 'Kỳ trước', score: fallbackScore, count: 0 },
        {
          date: todayLabel,
          fullDate: new Date().toLocaleDateString('vi-VN'),
          score: fallbackScore,
          count: 0,
        },
      ];
    }

    const points = Array.from(byDayKey.values())
      .sort((a, b) => a.ts - b.ts)
      .map((val) => ({
        date: val.label,
        fullDate: val.fullDate,
        score: Math.round(val.total / val.count),
        count: val.count,
      }));

    // If only 1 inspection date exists, prepend baseline point so continuous area renders smoothly
    if (points.length === 1) {
      return [
        {
          date: 'Đầu kỳ',
          fullDate: 'Đầu kỳ',
          score: points[0].score,
          count: 0,
        },
        points[0],
      ];
    }

    return points;
  }, [analyticsInspections, crossFilteredSite, overviewMap, executiveKpis.avgCompliance]);

  const siteRankingData = useMemo(() => {
    return sortedSites.map((s) => ({
      siteId: s.id,
      name: s.name.length > 18 ? s.name.slice(0, 18) + '…' : s.name,
      fullName: s.name,
      score: Math.round(overviewMap.get(s.id)?.compliance_pct ?? 100),
    }));
  }, [sortedSites, overviewMap]);

  const siteComparisonData = useMemo(() => {
    return filteredSites.map((s) => {
      const ov = overviewMap.get(s.id);
      const siteInsps = currentInspections.filter((i) => i.site_id === s.id);
      const siteWashes = vehicleWashes.filter(
        (w) => w.site_id === s.id && new Date(w.started_at).getTime() >= startMs
      );
      const siteItems = checklistItems.filter((it) => it.site_id === s.id && it.is_active);
      const passCount =
        ov?.pass_items ?? siteItems.filter((it) => it.current_status === 'pass').length;
      const failCount =
        ov?.fail_items ?? siteItems.filter((it) => it.current_status === 'fail').length;
      const openActCount =
        ov?.open_actions ??
        openActions.filter((a) => a.site_id === s.id && a.status !== 'closed').length;
      const compliance = Math.round(ov?.compliance_pct ?? 100);

      return {
        siteId: s.id,
        siteObj: s,
        name: s.name.length > 16 ? s.name.slice(0, 16) + '…' : s.name,
        fullName: s.name,
        compliance,
        passItems: passCount,
        failItems: failCount,
        openActions: openActCount,
        inspectionsCount: siteInsps.length,
        washesPass: siteWashes.filter((w) => w.result === 'dat').length,
        washesFail: siteWashes.filter((w) => w.result === 'khong_dat').length,
      };
    });
  }, [
    filteredSites,
    overviewMap,
    currentInspections,
    vehicleWashes,
    startMs,
    checklistItems,
    openActions,
  ]);

  const { topViolatedItems, totalViolationsCount, groupErrorPieData, totalGroupErrors } =
    useMemo(() => {
      const itemFailCounts = new Map<string, number>();
      const groupFailCounts = new Map<string, number>();

      const relevantResults = inspectionResults.filter(
        (r) => analyticsSiteIds.has(r.site_id) && r.status === 'fail'
      );

      relevantResults.forEach((r) => {
        const cleanTitle = r.item_title.trim();
        itemFailCounts.set(cleanTitle, (itemFailCounts.get(cleanTitle) || 0) + 1);
        const shortGrp = r.group_name.replace(/^\d+[\)\.\-\:]\s*/, '').trim() || 'Khác';
        groupFailCounts.set(shortGrp, (groupFailCounts.get(shortGrp) || 0) + 1);
      });

      if (relevantResults.length === 0) {
        checklistItems
          .filter(
            (it) =>
              analyticsSiteIds.has(it.site_id) && it.is_active && it.current_status === 'fail'
          )
          .forEach((it) => {
            const cleanTitle = it.title.trim();
            itemFailCounts.set(cleanTitle, (itemFailCounts.get(cleanTitle) || 0) + 1);
            const shortGrp = it.group_name.replace(/^\d+[\)\.\-\:]\s*/, '').trim() || 'Khác';
            groupFailCounts.set(shortGrp, (groupFailCounts.get(shortGrp) || 0) + 1);
          });
      }

      const totalViolations = Array.from(itemFailCounts.values()).reduce((a, b) => a + b, 0);
      const sortedEntries = Array.from(itemFailCounts.entries()).sort((a, b) => b[1] - a[1]);
      const maxCount = sortedEntries[0]?.[1] || 1;

      const top10 = sortedEntries.slice(0, 10).map(([title, count]) => ({
        title,
        count,
        pct: totalViolations > 0 ? Math.round((count / totalViolations) * 100) : 0,
        barPct: Math.max(8, Math.round((count / maxCount) * 100)),
      }));

      const totalGrpErr = Array.from(groupFailCounts.values()).reduce((a, b) => a + b, 0);
      const pie = Array.from(groupFailCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name, value]) => ({
          name,
          value,
          pct: totalGrpErr > 0 ? Math.round((value / totalGrpErr) * 100) : 0,
        }));

      return {
        topViolatedItems: top10,
        totalViolationsCount: totalViolations,
        groupErrorPieData: pie,
        totalGroupErrors: totalGrpErr,
      };
    }, [inspectionResults, checklistItems, analyticsSiteIds]);

  const vehicleByTypeData = useMemo(() => {
    const types = ['Xe cám', 'Xe gà', 'Xe heo', 'Xe vật tư', 'Xe ngoài'];
    return types.map((t) => {
      const matches = analyticsWashes.filter((w) => w.vehicle_type === t);
      return {
        type: t,
        dat: matches.filter((w) => w.result === 'dat').length,
        khongDat: matches.filter((w) => w.result === 'khong_dat').length,
      };
    });
  }, [analyticsWashes]);

  const heatmapMatrix = useMemo(() => {
    const now = Date.now();
    const weekLabels = ['Tuần -3', 'Tuần -2', 'Tuần -1', 'Tuần này'];
    return analyticsSites.slice(0, 8).map((s) => {
      const siteIns = inspections.filter((i) => i.site_id === s.id && i.score !== null);
      const weeks = [3, 2, 1, 0].map((wOffset) => {
        const wStart = now - (wOffset + 1) * 7 * 86400000;
        const wEnd = now - wOffset * 7 * 86400000;
        const inWeek = siteIns.filter((i) => {
          const t = new Date(i.started_at).getTime();
          return t >= wStart && t <= wEnd;
        });
        if (inWeek.length === 0) {
          return wOffset === 0 ? overviewMap.get(s.id)?.compliance_pct ?? null : null;
        }
        return Math.round(
          inWeek.reduce((acc, x) => acc + (x.score || 0), 0) / inWeek.length
        );
      });
      return { site: s, weeks, weekLabels };
    });
  }, [analyticsSites, inspections, overviewMap]);

  const resolutionMetrics = useMemo(() => {
    const closed = analyticsActions.filter((a) => a.status === 'closed' && a.closed_at);
    if (closed.length === 0) {
      return { avgHours: 18, onTimePct: 100, closedCount: 0 };
    }
    let totalHours = 0;
    let onTimeCount = 0;
    closed.forEach((a) => {
      const created = new Date(a.created_at).getTime();
      const closedAt = new Date(a.closed_at!).getTime();
      totalHours += Math.max(1, (closedAt - created) / 3600000);
      if (!a.due_date || closedAt <= new Date(a.due_date).getTime() + 86400000) {
        onTimeCount++;
      }
    });
    return {
      avgHours: Math.round(totalHours / closed.length),
      onTimePct: Math.round((onTimeCount / closed.length) * 100),
      closedCount: closed.length,
    };
  }, [analyticsActions]);

  // Slide-over Drawer Open Errors List
  const drawerErrors = useMemo(() => {
    if (!errorDrawerSiteId) return [];
    const list =
      errorDrawerSiteId === 'all'
        ? openActions
        : openActions.filter((a) => a.site_id === errorDrawerSiteId);

    const rank = (sev: string | null) =>
      sev === 'nguy_co_cao' ? 3 : sev === 'nghiem_trong' ? 2 : 1;

    return [...list].sort((a, b) => {
      const rDiff = rank(b.severity) - rank(a.severity);
      if (rDiff !== 0) return rDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [errorDrawerSiteId, openActions]);

  const drawerSiteObj = useMemo(
    () =>
      errorDrawerSiteId && errorDrawerSiteId !== 'all'
        ? activeSites.find((s) => s.id === errorDrawerSiteId) || null
        : null,
    [errorDrawerSiteId, activeSites]
  );

  const handleResolveErrorInline = async (act: CorrectiveAction) => {
    if (userRole !== 'admin' && userRole !== 'inspector') {
      onShowToast('Tài khoản chỉ xem không có quyền đóng lỗi.');
      return;
    }
    setResolvingActionId(act.id);
    try {
      await repository.updateCorrectiveAction(act.id, {
        status: 'closed',
        closed_at: new Date().toISOString(),
      });
      onRefresh();
      onShowToast('Đã xác nhận khắc phục xong lỗi!');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Lỗi khi cập nhật trạng thái khắc phục.');
    } finally {
      setResolvingActionId(null);
    }
  };

  const openSiteDetail = (s: Site) => {
    setDetailSite(s);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Focus mode: when viewing a site's details (e.g. clicking "Xem" in Cần xử lý ngay),
  // show only that site's detail tab and hide the rest of Overview until clicking the back arrow.
  if (detailSite) {
    return (
      <SiteDetailView
        site={detailSite}
        overview={overviewMap.get(detailSite.id)}
        checklistItems={checklistItems}
        inspections={inspections}
        inspectionResults={inspectionResults}
        correctiveActions={correctiveActions}
        vehicleWashes={vehicleWashes}
        settings={settings}
        userRole={userRole}
        onBack={() => setDetailSite(null)}
        onStartInspection={(sId) => {
          setDetailSite(null);
          onStartInspection(sId);
        }}
        onViewHistory={(sId) => {
          setDetailSite(null);
          onNavigateTab('history', sId);
        }}
        onManageItems={(s) => onOpenManageItems(s)}
        onShowToast={onShowToast}
      />
    );
  }

  // Empty State when no sites exist
  if (activeSites.length === 0) {
    return (
      <div className="glass-card density-pad text-center space-y-4 py-12">
        <div className="w-20 h-20 rounded-2xl logo-3d-shimmer flex items-center justify-center p-2 mx-auto">
          <img
            src="/assets/aistudio/23-logo-thai-viet-corporation-removebg-preview__1__370dbc13.png"
            alt="THAI VIET CORPORATION Logo"
            className="w-full h-full object-contain"
          />
        </div>
        <h2 className="text-xl font-bold text-slate-900 uppercase">
          THAI VIET CORPORATION · GIÁM SÁT AN TOÀN SINH HỌC
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Hệ thống kết nối trực tiếp cơ sở dữ liệu Supabase. Hãy thêm điểm rửa xe đầu tiên hoặc đồng bộ dữ liệu cũ từ trình duyệt lên Supabase.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenManageSites()}
            className="min-h-[46px] px-5 rounded-xl btn-accent font-bold text-sm inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm điểm rửa xe đầu tiên</span>
          </button>
          {onSyncLegacyData && (
            <button
              type="button"
              onClick={onSyncLegacyData}
              disabled={isSyncingLegacy}
              className="min-h-[46px] px-5 rounded-xl glass-tool font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50"
            >
              <CloudUpload className="w-4 h-4" />
              <span>
                {isSyncingLegacy
                  ? 'Đang đồng bộ lên Supabase...'
                  : 'Đồng bộ dữ liệu cũ lên Supabase'}
              </span>
            </button>
          )}
          {onOpenSqlModal && (
            <button
              type="button"
              onClick={onOpenSqlModal}
              className="min-h-[46px] px-4 rounded-xl glass-tool font-bold text-sm inline-flex items-center gap-2"
            >
              <Database className="w-4 h-4" />
              <span>SQL & Policy RLS Supabase</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Track where analytics section starts so we can render the Cross-Filter Banner neatly
  const analyticsWidgetIds = new Set([
    'chart_trend',
    'chart_ranking',
    'site_comparison',
    'chart_top_violations',
    'chart_group_donut',
    'chart_vehicles',
    'chart_heatmap_sla',
    'urgent_actions',
  ]);
  const firstVisibleAnalyticsId =
    uiPrefs.dashboardWidgets.find((w) => w.visible && analyticsWidgetIds.has(w.id))?.id || null;

  // Render individual Dashboard Widget
  const renderWidget = (wConfig: DashboardWidgetConfig) => {
    if (!wConfig.visible) return null;
    const spanClass = getDesktopColSpan(wConfig.size, deviceType);

    const crossFilterBanner =
      crossFilteredSite && wConfig.id === firstVisibleAnalyticsId ? (
        <div
          key="cross-filter-banner"
          className="col-span-12 rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-sky-900">
            <Filter className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              Đang xem dữ liệu của:{' '}
              <strong className="font-bold text-sky-950">{crossFilteredSite.name}</strong>
            </span>
            <span className="text-xs text-sky-700 hidden sm:inline">
              (Các biểu đồ phân tích bên dưới đang lọc theo điểm này)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openSiteDetail(crossFilteredSite)}
              className="min-h-[34px] px-3 rounded-lg bg-white border border-sky-200 text-sky-700 hover:bg-sky-100/60 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Xem chi tiết điểm</span>
            </button>
            <button
              type="button"
              onClick={() => setCrossFilterSiteId(null)}
              className="min-h-[34px] px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1 transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Xem tất cả</span>
            </button>
          </div>
        </div>
      ) : null;

    let widgetNode: React.ReactNode = null;

    switch (wConfig.id) {
      case 'pinned_shortcuts': {
        const pinnedSites = activeSites.filter((s) =>
          uiPrefs.pinnedSiteIds.includes(s.id)
        );
        if (pinnedSites.length === 0) return null;
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-sky-700 font-bold">
                <span className="flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5" />
                  Lối tắt kiểm tra nhanh điểm đã ghim
                </span>
                <span className="font-mono text-slate-500">{pinnedSites.length}/4 điểm</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {pinnedSites.map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    onClick={() => onStartInspection(ps.id)}
                    className="min-h-[46px] px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-left flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {ps.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {SITE_TYPE_LABELS[ps.site_type]}
                      </div>
                    </div>
                    <ClipboardCheck className="w-4 h-4 text-sky-600 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
        break;
      }

      case 'kpi_strip': {
        // 4 Executive Summary KPI Cards (3D Glossy Glassy with Colored Borders)
        const hasOpenErrors = executiveKpis.openErrorsCount > 0;
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {/* KPI 1: Điểm Tuân Thủ Trung Bình Toàn Hệ Thống (%) */}
              <div className="glass-card glass-3d-sky p-4 flex flex-col justify-between gap-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-900 uppercase tracking-wide">
                    Tuân thủ TB toàn hệ thống
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 bg-white/80 border border-emerald-300/70 px-2 py-0.5 rounded-lg shadow-xs shrink-0">
                    Chuẩn ≥{settings.thresholdGood}%
                  </span>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-slate-900 leading-none">
                      <AnimatedCounter
                        value={executiveKpis.avgCompliance}
                        decimals={1}
                        suffix="%"
                      />
                    </div>
                    <div className="flex items-center gap-1 mt-2 text-xs font-semibold">
                      {executiveKpis.complianceDelta >= 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      )}
                      <span
                        className={
                          executiveKpis.complianceDelta >= 0
                            ? 'text-emerald-700 font-mono'
                            : 'text-rose-700 font-mono'
                        }
                      >
                        {executiveKpis.complianceDelta >= 0
                          ? `+${executiveKpis.complianceDelta}%`
                          : `${executiveKpis.complianceDelta}%`}
                      </span>
                      <span className="text-slate-600">so với kỳ trước</span>
                    </div>
                  </div>
                  <CircularGauge
                    percentage={executiveKpis.avgCompliance}
                    size={52}
                    strokeWidth={5}
                    thresholdGood={settings.thresholdGood}
                    thresholdWarn={settings.thresholdWarning}
                  />
                </div>
              </div>

              {/* KPI 2: Tổng Lỗi Mở Chưa Khắc Phục (Rose 3D Glass if > 0, clickable Drawer) */}
              <button
                type="button"
                onClick={() => setErrorDrawerSiteId('all')}
                className={`glass-card p-4 text-left flex flex-col justify-between gap-3 min-w-0 transition ${
                  hasOpenErrors ? 'glass-3d-rose' : 'glass-3d-emerald'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={`text-xs font-bold uppercase tracking-wide ${
                      hasOpenErrors ? 'text-rose-800' : 'text-emerald-800'
                    }`}
                  >
                    Tổng lỗi mở chưa khắc phục
                  </span>
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                      hasOpenErrors
                        ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border border-rose-300'
                        : 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border border-emerald-300'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2 w-full">
                  <div>
                    <div
                      className={`text-2xl sm:text-[28px] font-bold font-mono tabular-nums leading-none ${
                        hasOpenErrors ? 'text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      <AnimatedCounter value={executiveKpis.openErrorsCount} />
                    </div>
                    <p className="text-xs text-slate-700 mt-2">
                      Nguy cơ cao:{' '}
                      <strong className="font-mono text-rose-700">
                        {executiveKpis.highRiskCount}
                      </strong>{' '}
                      · Quá hạn:{' '}
                      <strong className="font-mono text-amber-700">
                        {executiveKpis.overdueCount}
                      </strong>
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-rose-700 underline shrink-0">
                    Xem & xử lý →
                  </span>
                </div>
              </button>

              {/* KPI 3: Lượt Xe Sát Khuẩn Hôm Nay */}
              <div className="glass-card glass-3d-violet p-4 flex flex-col justify-between gap-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-violet-900 uppercase tracking-wide">
                    Lượt xe sát khuẩn hôm nay
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-violet-400 to-violet-600 text-white border border-violet-300 shadow-sm flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-slate-900 leading-none">
                    <AnimatedCounter value={executiveKpis.todayWashesCount} />
                  </div>
                  <p className="text-xs text-slate-700 mt-2">
                    Đạt chuẩn qua vùng sạch:{' '}
                    <strong className="font-mono text-emerald-700">
                      {executiveKpis.todayWashesPass}
                    </strong>{' '}
                    lượt
                  </p>
                </div>
              </div>

              {/* KPI 4: Tỷ Lệ Điểm Đạt Chuẩn (>= 90%) */}
              <div className="glass-card glass-3d-emerald p-4 flex flex-col justify-between gap-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-900 uppercase tracking-wide">
                    Điểm đạt chuẩn (≥ {settings.thresholdGood}%)
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border border-emerald-300 shadow-sm flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-slate-900 leading-none">
                      {executiveKpis.compliantSitesCount}/{executiveKpis.totalSitesCount}{' '}
                      <span className="text-sm font-semibold text-slate-600">điểm</span>
                    </div>
                    <span className="text-xs font-mono font-bold text-emerald-700">
                      {executiveKpis.compliantSitesPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full glossy-progress-track overflow-hidden">
                    <div
                      className="h-full glossy-progress-fill-emerald rounded-full transition-all duration-300"
                      style={{ width: `${executiveKpis.compliantSitesPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
        break;
      }

      case 'sites_status': {
        const todayStr = new Date().toISOString().slice(0, 10);
        widgetNode = (
          <div key={wConfig.id} className={`${spanClass} space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Trạng Thái Các Điểm Rửa Xe Sát Khuẩn ({sortedSites.length})
                </h3>
                <span className="text-xs text-slate-500 hidden md:inline">
                  · Nhấp vào thẻ điểm để lọc chéo biểu đồ bên dưới
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={siteSort}
                  onChange={(e) => setSiteSort(e.target.value as typeof siteSort)}
                  className="min-h-[38px] px-3 rounded-lg glass-tool text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="worst">Sắp xếp: Ưu tiên cảnh báo</option>
                  <option value="name">Sắp xếp: Tên A–Z</option>
                  <option value="recent">Sắp xếp: Kiểm tra gần nhất</option>
                </select>

                <div className="flex items-center gap-1 p-1 rounded-xl glass-tab-tray">
                  <button
                    type="button"
                    onClick={() => setSiteViewMode('grid')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                      siteViewMode === 'grid'
                        ? 'glass-tab-active'
                        : 'glass-tab-idle'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Lưới thẻ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSiteViewMode('map')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                      siteViewMode === 'map'
                        ? 'glass-tab-active'
                        : 'glass-tab-idle'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    <span>Bản đồ</span>
                  </button>
                </div>
              </div>
            </div>

            {siteViewMode === 'map' ? (
              <LeafletSitesMap
                sites={sortedSites}
                overviewMap={overviewMap}
                settings={settings}
                onSelectSite={(s) => openSiteDetail(s)}
              />
            ) : (
              <div
                className={`grid gap-3.5 ${
                  deviceType === 'mobile'
                    ? 'grid-cols-1'
                    : deviceType === 'tablet'
                    ? 'grid-cols-2'
                    : detailSite
                    ? 'grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {sortedSites.map((s) => {
                  const ov = overviewMap.get(s.id);
                  const pct = ov?.compliance_pct ?? 100;
                  const critFail = ov?.critical_fail ?? 0;
                  const isHighRisk = critFail > 0 || pct < settings.thresholdWarning;
                  const isWatch = !isHighRisk && pct < settings.thresholdGood;

                  const card3DClass = isHighRisk
                    ? 'glass-3d-rose'
                    : isWatch
                    ? 'glass-3d-amber'
                    : 'glass-3d-emerald';

                  const statusBadge = isHighRisk
                    ? {
                        label: 'Cần khắc phục ngay',
                        cls: 'bg-gradient-to-b from-rose-500 to-rose-600 text-white border-rose-300 shadow-xs',
                      }
                    : isWatch
                    ? {
                        label: 'Cảnh báo nhẹ',
                        cls: 'bg-gradient-to-b from-amber-400 to-amber-500 text-white border-amber-300 shadow-xs',
                      }
                    : {
                        label: 'An toàn',
                        cls: 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border-emerald-300 shadow-xs',
                      };

                  const washesToday = vehicleWashes.filter(
                    (w) => w.site_id === s.id && w.started_at.slice(0, 10) === todayStr
                  ).length;

                  const openCount = ov?.open_actions ?? 0;
                  const isCrossFiltered = crossFilterSiteId === s.id;
                  const isMenuOpen = openMenuSiteId === s.id;

                  return (
                    <div
                      key={s.id}
                      onClick={() =>
                        setCrossFilterSiteId((prev) => (prev === s.id ? null : s.id))
                      }
                      className={`glass-card p-4 cursor-pointer relative transition ${card3DClass} ${
                        isCrossFiltered ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-sky-50' : ''
                      }`}
                    >
                      {/* Top Row: Status Badge + Site Name + Gauge + "..." Quick Action Menu */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600">
                              · {SITE_TYPE_LABELS[s.site_type]}
                            </span>
                          </div>
                          <h4 className="text-[15px] font-bold text-slate-900 leading-snug truncate">
                            {s.name}
                          </h4>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <CircularGauge
                            percentage={pct}
                            size={50}
                            strokeWidth={5}
                            thresholdGood={settings.thresholdGood}
                            thresholdWarn={settings.thresholdWarning}
                          />

                          {/* "..." Quick-Action Menu Button */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuSiteId((prev) => (prev === s.id ? null : s.id));
                              }}
                              className="w-8 h-8 rounded-lg hover:bg-slate-100 border border-transparent hover:border-slate-200 flex items-center justify-center text-slate-600 transition"
                              title="Thao tác nhanh"
                              aria-label="Menu thao tác nhanh"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-9 z-40 w-52 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs font-semibold text-slate-700"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuSiteId(null);
                                    onStartInspection(s.id);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-sky-50 hover:text-sky-700 flex items-center gap-2"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5 text-sky-600" />
                                  <span>Kiểm tra ngay</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuSiteId(null);
                                    openSiteDetail(s);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Xem chi tiết điểm</span>
                                </button>
                                {userRole === 'admin' && (
                                  <>
                                    <div className="my-1 border-t border-slate-100" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuSiteId(null);
                                        onOpenManageItems(s);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2"
                                    >
                                      <ListChecks className="w-3.5 h-3.5 text-slate-500" />
                                      <span>Sửa hạng mục</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuSiteId(null);
                                        onOpenManageSites(s);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                                      <span>Sửa / Nhân bản / Xóa điểm</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Compact Bottom Metrics Strip */}
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <span>
                            KT:{' '}
                            <strong className="font-mono text-slate-800">
                              {ov?.last_checked_at
                                ? new Date(ov.last_checked_at).toLocaleDateString('vi-VN', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  })
                                : 'Chưa KT'}
                            </strong>
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>
                            Xe hôm nay:{' '}
                            <strong className="font-mono text-slate-800">{washesToday}</strong>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setErrorDrawerSiteId(s.id);
                          }}
                          className={`px-2 py-0.5 rounded-md font-bold font-mono transition ${
                            openCount > 0
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                          title="Mở danh sách lỗi đang tồn đọng tại điểm này"
                        >
                          Lỗi mở: {openCount}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
        break;
      }

      case 'chart_trend':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 h-full flex flex-col justify-between min-w-0">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  1. Xu Hướng Điểm Tuân Thủ (%)
                </h4>
                <p className="text-xs text-slate-500">
                  Đường chuẩn xanh ({settings.thresholdGood}%) và ngưỡng cảnh báo (
                  {settings.thresholdWarning}%)
                </p>
              </div>
              <ComplianceTrendChart
                data={trendData}
                thresholdGood={settings.thresholdGood}
                thresholdWarning={settings.thresholdWarning}
              />
            </div>
          </div>
        );
        break;

      case 'chart_ranking':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 h-full flex flex-col justify-between min-w-0">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  2. Xếp Hạng Các Điểm Rửa Xe
                </h4>
                <p className="text-xs text-slate-500">
                  So sánh tỷ lệ tuân thủ hiện tại giữa các điểm
                </p>
              </div>
              <SiteRankingChart
                data={siteRankingData}
                thresholdGood={settings.thresholdGood}
                thresholdWarning={settings.thresholdWarning}
                highlightedSiteId={crossFilterSiteId}
              />
            </div>
          </div>
        );
        break;

      case 'site_comparison': {
        const bestSite =
          siteComparisonData.length > 0
            ? [...siteComparisonData].sort((a, b) => b.compliance - a.compliance)[0]
            : null;
        const worstSite =
          siteComparisonData.length > 0
            ? [...siteComparisonData].sort((a, b) => a.compliance - b.compliance)[0]
            : null;
        const totalPassAll = siteComparisonData.reduce((acc, s) => acc + s.passItems, 0);
        const totalFailAll = siteComparisonData.reduce((acc, s) => acc + s.failItems, 0);

        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Tổng Quan & Biểu Đồ So Sánh Giữa Các Điểm Rửa Xe
                  </h3>
                  <p className="text-xs text-slate-500">
                    Đối chiếu trực tiếp tỷ lệ tuân thủ, hạng mục Đạt / Lỗi và hoạt động kiểm tra của{' '}
                    {siteComparisonData.length} điểm
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl glass-tab-tray self-start">
                  <button
                    type="button"
                    onClick={() => setComparisonMode('compliance')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      comparisonMode === 'compliance'
                        ? 'glass-tab-active'
                        : 'glass-tab-idle'
                    }`}
                  >
                    Điểm tuân thủ (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setComparisonMode('items')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      comparisonMode === 'items'
                        ? 'glass-tab-active'
                        : 'glass-tab-idle'
                    }`}
                  >
                    Hạng mục Đạt / Lỗi
                  </button>
                  <button
                    type="button"
                    onClick={() => setComparisonMode('activity')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      comparisonMode === 'activity'
                        ? 'glass-tab-active'
                        : 'glass-tab-idle'
                    }`}
                  >
                    Lượt Kiểm tra & Rửa xe
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Điểm dẫn đầu tuân thủ
                    </span>
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {bestSite ? bestSite.fullName : '—'}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shrink-0">
                    {bestSite ? `${bestSite.compliance}%` : '—'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Điểm cần chú ý nhất
                    </span>
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {worstSite ? worstSite.fullName : '—'}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg shrink-0">
                    {worstSite ? `${worstSite.compliance}%` : '—'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Tổng hạng mục Đạt / Lỗi
                    </span>
                    <p className="text-sm font-bold text-slate-900">
                      Đạt {totalPassAll} · Lỗi {totalFailAll}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-lg shrink-0">
                    {siteComparisonData.length} điểm
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Chênh lệch giữa các điểm
                    </span>
                    <p className="text-sm font-bold text-slate-900 font-mono">
                      {bestSite && worstSite
                        ? `${Math.max(0, bestSite.compliance - worstSite.compliance)}%`
                        : '0%'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg shrink-0">
                    Chuẩn ≥{settings.thresholdGood}%
                  </span>
                </div>
              </div>

              <div className="h-[260px] w-full min-w-0 pt-1">
                <ResponsiveContainer width="100%" height="100%">
                  {comparisonMode === 'compliance' ? (
                    <BarChart
                      data={siteComparisonData}
                      margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
                    >
                      <Glossy3DChartDefs />
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#0f172a', fontWeight: 600 }} />
                      <ReferenceLine
                        y={settings.thresholdGood}
                        stroke="#10b981"
                        strokeDasharray="4 4"
                      />
                      <Bar
                        dataKey="compliance"
                        name="Điểm tuân thủ (%)"
                        barSize={30}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      >
                        {siteComparisonData.map((entry) => {
                          const baseColor =
                            entry.compliance >= settings.thresholdGood
                              ? '#10b981'
                              : entry.compliance >= settings.thresholdWarning
                              ? '#f59e0b'
                              : '#f43f5e';
                          const dimmed =
                            crossFilterSiteId && entry.siteId !== crossFilterSiteId;
                          return (
                            <Cell
                              key={entry.siteId}
                              fill={baseColor}
                              fillOpacity={dimmed ? 0.25 : 1}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  ) : comparisonMode === 'items' ? (
                    <BarChart
                      data={siteComparisonData}
                      margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
                    >
                      <Glossy3DChartDefs />
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#0f172a', fontWeight: 600 }} />
                      <Bar
                        dataKey="passItems"
                        name="Hạng mục Đạt"
                        fill="#10b981"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="failItems"
                        name="Hạng mục Không đạt"
                        fill="#f43f5e"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="openActions"
                        name="Việc khắc phục mở"
                        fill="#f59e0b"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  ) : (
                    <BarChart
                      data={siteComparisonData}
                      margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
                    >
                      <Glossy3DChartDefs />
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.32)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#0f172a', fontWeight: 600 }} />
                      <Bar
                        dataKey="inspectionsCount"
                        name="Lượt kiểm tra"
                        fill="#0284c7"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="washesPass"
                        name="Xe rửa Đạt"
                        fill="#10b981"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="washesFail"
                        name="Xe rửa Không đạt"
                        fill="#f43f5e"
                        barSize={20}
                        shape={<Glossy3DBarShape />}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        );
        break;
      }

      case 'chart_top_violations':
        // Full item name (zero truncation) + horizontal bar + count & percentage at the end of every bar
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 h-full min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-900">
                    3. Top 10 Hạng Mục Hay Vi Phạm
                  </h4>
                  <p className="text-xs text-slate-500">
                    Hiển thị đầy đủ tên hạng mục, số lần vi phạm và tỷ trọng (%)
                  </p>
                </div>
                {totalViolationsCount > 0 && (
                  <span className="text-xs font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md shrink-0">
                    {totalViolationsCount} lượt lỗi
                  </span>
                )}
              </div>

              {topViolatedItems.length === 0 ? (
                <div className="h-[260px] flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  <span>Chưa ghi nhận hạng mục vi phạm nào trong kỳ.</span>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                  {topViolatedItems.map((item, idx) => (
                    <div key={item.title} className="space-y-1">
                      <div className="flex items-start justify-between gap-3 text-xs">
                        <span className="font-semibold text-slate-800 leading-snug">
                          <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                          {item.title}
                        </span>
                        <span className="font-mono font-bold text-rose-700 whitespace-nowrap shrink-0">
                          {item.count} lần ({item.pct}%)
                        </span>
                      </div>
                      <div className="w-full h-3 rounded-full glossy-progress-track overflow-hidden">
                        <div
                          className="h-full rounded-full glossy-progress-fill-rose"
                          style={{ width: `${item.barPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
        break;

      case 'chart_group_donut':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 h-full min-w-0">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  4. Tỷ Trọng Lỗi Theo Nhóm Tiêu Chuẩn
                </h4>
                <p className="text-xs text-slate-500">
                  Phân bổ vi phạm theo từng nhóm An Toàn Sinh Học
                </p>
              </div>
              {groupErrorPieData.length === 0 ? (
                <div className="h-[260px] flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  <span>Không có lỗi phát sinh theo nhóm.</span>
                </div>
              ) : (
                <GroupErrorDonutChart
                  data={groupErrorPieData}
                  totalErrors={totalGroupErrors}
                />
              )}
            </div>
          </div>
        );
        break;

      case 'chart_vehicles':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 h-full flex flex-col justify-between min-w-0">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  5. Lượt Xe Theo Loại & Tỷ Lệ Đạt / Không Đạt
                </h4>
                <p className="text-xs text-slate-500">
                  Thống kê phương tiện qua trạm rửa sát khuẩn
                </p>
              </div>
              <VehiclesByTypeChart data={vehicleByTypeData} />
            </div>
          </div>
        );
        break;

      case 'chart_heatmap_sla':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-4 h-full min-w-0">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  6. Heatmap Điểm × Tuần & Hiệu Suất Đóng Lỗi
                </h4>
                <p className="text-xs text-slate-500">
                  Ma trận tuân thủ 4 tuần gần nhất và tốc độ khắc phục sự cố
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-xs text-slate-500">Thời gian xử lý lỗi TB</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-sky-700 mt-0.5">
                    {resolutionMetrics.avgHours} giờ
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-xs text-slate-500">Tỷ lệ đóng đúng hạn</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {resolutionMetrics.onTimePct}%
                  </div>
                </div>
              </div>

              {deviceType === 'mobile' ? (
                <div className="space-y-2">
                  {heatmapMatrix.map((row) => (
                    <div
                      key={row.site.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {row.site.name}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-mono">
                        {row.weeks.map((val, wIdx) => (
                          <div
                            key={wIdx}
                            className={`py-1 rounded-lg ${
                              val === null
                                ? 'bg-slate-100 text-slate-400'
                                : val >= settings.thresholdGood
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold'
                                : val >= settings.thresholdWarning
                                ? 'bg-amber-50 text-amber-700 border border-amber-200 font-bold'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 font-bold'
                            }`}
                          >
                            <div className="text-[9px] opacity-75">T-{3 - wIdx}</div>
                            <div>{val !== null ? `${Math.round(val)}%` : '—'}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse text-slate-800">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="py-1.5 text-left font-semibold">Điểm rửa xe</th>
                        <th className="py-1.5 text-center font-semibold">Tuần -3</th>
                        <th className="py-1.5 text-center font-semibold">Tuần -2</th>
                        <th className="py-1.5 text-center font-semibold">Tuần -1</th>
                        <th className="py-1.5 text-center font-semibold">Tuần này</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {heatmapMatrix.map((row) => (
                        <tr key={row.site.id}>
                          <td className="py-2 pr-2 font-semibold text-slate-900 truncate max-w-[150px]">
                            {row.site.name}
                          </td>
                          {row.weeks.map((val, wIdx) => {
                            const bg =
                              val === null
                                ? 'bg-slate-50 text-slate-400'
                                : val >= settings.thresholdGood
                                ? 'bg-emerald-50 text-emerald-700 font-bold'
                                : val >= settings.thresholdWarning
                                ? 'bg-amber-50 text-amber-700 font-bold'
                                : 'bg-rose-50 text-rose-700 font-bold';
                            return (
                              <td key={wIdx} className="p-1 text-center">
                                <div className={`py-1.5 rounded-lg font-mono tabular-nums ${bg}`}>
                                  {val !== null ? `${Math.round(val)}%` : '—'}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
        break;

      case 'urgent_actions':
        widgetNode = (
          <div key={wConfig.id} className={spanClass}>
            <div className="glass-card p-4 sm:p-5 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold flex items-center gap-2 text-slate-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>CẦN XỬ LÝ NGAY</span>
                </h3>
                <span className="text-xs text-slate-500">
                  Ưu tiên tối đa 5 mục: Lỗi nghiêm trọng · Quá hạn khắc phục · Điểm quá hạn KT
                </span>
              </div>

              {urgentItems.length === 0 ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-center gap-2 text-emerald-700 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mọi điểm đang đạt trạng thái an toàn</span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {urgentItems.map((u) => (
                    <div
                      key={u.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-sky-700">{u.site.name}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            {u.badge}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">Phụ trách: {u.assignee}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{u.title}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openSiteDetail(u.site)}
                          className="min-h-[38px] px-3 rounded-lg glass-tool text-xs font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem</span>
                        </button>
                        {u.phone && (
                          <a
                            href={`tel:${u.phone}`}
                            className="min-h-[38px] px-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Gọi</span>
                          </a>
                        )}
                        {u.type === 'action' &&
                        u.actionObj &&
                        (userRole === 'admin' || userRole === 'inspector') ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await repository.updateCorrectiveAction(u.actionObj!.id, {
                                status: 'in_progress',
                              });
                              onRefresh();
                              onShowToast('Đã chuyển lỗi sang trạng thái Đang xử lý');
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Xử lý</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStartInspection(u.site.id)}
                            className="min-h-[38px] px-3 rounded-lg btn-accent text-xs font-bold"
                          >
                            Kiểm tra
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
        break;

      default:
        return null;
    }

    return (
      <React.Fragment key={wConfig.id}>
        {crossFilterBanner}
        {widgetNode}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. BRAND-ALIGNED ENTERPRISE DASHBOARD HEADER & FILTER BAR */}
      <div className="glass-card p-3.5 sm:p-4 space-y-3">
        {/* Top Row: Left Brand Lockup, Right Time Filters + Manage Sites */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/23-logo-thai-viet-corporation-removebg-preview__1__370dbc13.png"
                alt="THAI VIET CORPORATION"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-tight">
                  THAI VIET CORPORATION
                </h1>
                <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                  {activeSites.length} điểm hoạt động
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Giám Sát An Toàn Sinh Học & Sát Khuẩn
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Period Segmented Selector */}
            <div className="flex items-center gap-1 p-1 rounded-xl glass-tab-tray">
              {[
                { id: 'today', label: 'Hôm nay' },
                { id: '7d', label: '7 ngày qua' },
                { id: '30d', label: 'Tháng này' },
                { id: 'custom', label: 'Tùy chọn' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id as PeriodFilter)}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                    period === p.id
                      ? 'glass-tab-active'
                      : 'glass-tab-idle'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {userRole === 'admin' && (
              <button
                type="button"
                onClick={() => onOpenManageSites()}
                className="min-h-[40px] px-3.5 rounded-xl btn-accent text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Quản lý điểm & Hạng mục</span>
              </button>
            )}
          </div>
        </div>

        {/* Optional Custom Date Range + Search & Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg glass-tool text-xs font-mono"
              />
              <span className="text-xs text-slate-400 font-bold">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg glass-tool text-xs font-mono"
              />
            </div>
          )}

          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Tìm điểm rửa xe (Phím /)..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-lg glass-tool text-xs font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="min-h-[38px] px-3 rounded-lg glass-tool text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">Tất cả loại điểm</option>
            {(Object.keys(SITE_TYPE_LABELS) as SiteType[]).map((k) => (
              <option key={k} value={k}>
                {SITE_TYPE_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="min-h-[38px] px-3 rounded-lg glass-tool text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">Tất cả điểm ({activeSites.length})</option>
            {activeSites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. MAIN DASHBOARD 12-COLUMN ADAPTIVE GRID */}
      <div className="w-full grid grid-cols-12 density-gap min-w-0">
        {uiPrefs.dashboardWidgets.map((wConfig) => renderWidget(wConfig))}
      </div>

      {/* 3. SLIDE-OVER DRAWER: CHI TIẾT LỖI MỞ & ĐÓNG NHANH TẠI CHỖ */}
      {errorDrawerSiteId && (
        <div
          onClick={() => setErrorDrawerSiteId(null)}
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg glass-panel rounded-l-3xl rounded-r-none h-full shadow-2xl flex flex-col text-slate-900"
          >
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {drawerSiteObj
                      ? `Lỗi mở tại: ${drawerSiteObj.name}`
                      : 'Tất cả lỗi mở chưa khắc phục'}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Hiện có <strong className="text-rose-700 font-mono">{drawerErrors.length}</strong>{' '}
                  lỗi đang chờ xử lý. Nhấn <strong>Đã khắc phục</strong> để đóng lỗi trực tiếp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setErrorDrawerSiteId(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl glass-tool flex items-center justify-center shrink-0"
                aria-label="Đóng danh sách lỗi"
              >
                <X className="w-4 h-4 text-slate-700" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/70">
              {drawerErrors.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-900">
                    Không còn lỗi tồn đọng!
                  </p>
                  <p className="text-xs text-slate-500">
                    Tất cả hạng mục kiểm tra đã đạt chuẩn hoặc đã được khắc phục hoàn toàn.
                  </p>
                </div>
              ) : (
                drawerErrors.map((act) => {
                  const s = activeSites.find((x) => x.id === act.site_id);
                  const isLate =
                    act.due_date && new Date(act.due_date).getTime() + 86400000 < Date.now();
                  const sevBadge =
                    act.severity === 'nguy_co_cao'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : act.severity === 'nghiem_trong'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200';

                  return (
                    <div
                      key={act.id}
                      className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {!drawerSiteObj && s && (
                            <span className="font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                              {s.name}
                            </span>
                          )}
                          <span className={`font-bold px-2 py-0.5 rounded border ${sevBadge}`}>
                            {act.severity ? SEVERITY_LABELS[act.severity] : 'Nghiêm trọng'}
                          </span>
                          {isLate && (
                            <span className="font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                              Quá hạn
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 shrink-0">
                          {new Date(act.created_at).toLocaleDateString('vi-VN')}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-slate-900 leading-snug">
                        {act.description}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                        <div className="space-y-0.5">
                          <div>
                            Phụ trách:{' '}
                            <strong className="text-slate-800">
                              {act.assignee || s?.manager_name || 'Chưa phân công'}
                            </strong>
                          </div>
                          {act.due_date && (
                            <div>
                              Hạn xử lý:{' '}
                              <span className="font-mono">
                                {new Date(act.due_date).toLocaleDateString('vi-VN')}
                              </span>
                            </div>
                          )}
                        </div>

                        {(userRole === 'admin' || userRole === 'inspector') && (
                          <button
                            type="button"
                            disabled={resolvingActionId === act.id}
                            onClick={() => handleResolveErrorInline(act)}
                            className="min-h-[36px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {resolvingActionId === act.id ? 'Đang đóng...' : 'Đã khắc phục'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const target = drawerSiteObj?.id;
                  setErrorDrawerSiteId(null);
                  onNavigateTab('actions', target);
                }}
                className="text-xs font-bold text-sky-700 hover:underline"
              >
                Mở trang Quản lý khắc phục đầy đủ →
              </button>
              <button
                type="button"
                onClick={() => setErrorDrawerSiteId(null)}
                className="min-h-[38px] px-4 rounded-lg glass-tool text-xs font-bold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
