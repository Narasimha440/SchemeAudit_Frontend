import React, { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Chart, CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import { Activity, ArrowDownRight, ArrowUpRight, Bell, ChevronDown, CircleHelp, Download, LayoutDashboard, LogOut, Map as MapIcon, Menu, Moon, Plus, Search, Settings2, ShieldAlert, SlidersHorizontal, Sun, Upload, Wallet, X } from 'lucide-react';
import { api } from './api';

Chart.register(LineController, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

const initialRows = [];
const navItems = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Projects', icon: MapIcon }, { label: 'Anomaly review', icon: ShieldAlert, badge: '12' }, { label: 'Fund releases', icon: Wallet },
];
const money = (n) => `₹${(n / 10000000).toFixed(2)} Cr`;
function loadManualFunds() {
  try {
    const saved = JSON.parse(localStorage.getItem('schemeaudit-manual-funds') || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

function EmptyIllustration({ kind }) {
  return <div className={`empty-illustration empty-illustration-${kind}`} aria-hidden="true"><svg viewBox="0 0 220 118" fill="none">
    <rect x="9" y="8" width="202" height="102" rx="16" fill="var(--peach-soft)"/>
    {kind === 'chart' ? <>
      <path d="M48 83V45M77 83V58M106 83V34M135 83V49M164 83V26" stroke="var(--peach)" strokeWidth="10" strokeLinecap="round" opacity=".45"/>
      <path d="m43 67 31-14 30 8 31-25 31-12" stroke="var(--peach-deep)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="43" cy="67" r="4" fill="var(--peach-deep)"/><circle cx="74" cy="53" r="4" fill="var(--peach-deep)"/><circle cx="104" cy="61" r="4" fill="var(--peach-deep)"/><circle cx="135" cy="36" r="4" fill="var(--peach-deep)"/><circle cx="166" cy="24" r="4" fill="var(--peach-deep)"/>
    </> : kind === 'models' ? <>
      <rect x="42" y="28" width="136" height="62" rx="8" fill="var(--surface)" stroke="var(--border)"/>
      <path d="M58 45h46M58 59h72M58 73h57" stroke="var(--peach)" strokeWidth="5" strokeLinecap="round" opacity=".7"/>
      <circle cx="157" cy="45" r="7" fill="var(--peach-soft)" stroke="var(--peach-deep)" strokeWidth="2"/><circle cx="157" cy="68" r="7" fill="var(--peach-soft)" stroke="var(--peach-deep)" strokeWidth="2"/>
    </> : <>
      <rect x="58" y="21" width="104" height="76" rx="8" fill="var(--surface)" stroke="var(--border)"/>
      <path d="M75 43h70M75 57h48M75 71h58" stroke="var(--peach)" strokeWidth="5" strokeLinecap="round" opacity=".7"/>
      <circle cx="151" cy="81" r="13" fill="var(--peach)"/><path d="M151 74v14m-7-7h14" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    </>}
  </svg></div>;
}

function TrendChart({ data, loading, error }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (loading || error || !data.length || !canvasRef.current) return undefined;
    const styles = getComputedStyle(document.documentElement);
    const muted = styles.getPropertyValue('--body-muted').trim() || '#91877e';
    const grid = styles.getPropertyValue('--border').trim() || '#e9e1d9';
    const peach = styles.getPropertyValue('--peach').trim() || '#d89975';
    const chart = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels: data.map(point => point.label),
        datasets: [{
          label: 'Released funds',
          data: data.map(point => point.value),
          borderColor: peach,
          backgroundColor: `${peach}26`,
          pointBackgroundColor: peach,
          pointBorderColor: styles.getPropertyValue('--surface').trim() || '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 5,
          borderWidth: 2.5,
          tension: 0.3,
          fill: true,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: context => ` Released: ${money(context.parsed.y * 10000000)}` } },
        },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: muted, maxRotation: 0, autoSkip: true, maxTicksLimit: 7 } },
          y: { beginAtZero: true, border: { display: false, dash: [3, 4] }, grid: { color: grid }, ticks: { color: muted, maxTicksLimit: 5, callback: value => money(Number(value) * 10000000) } },
        },
      },
    });
    return () => chart.destroy();
  }, [data, error, loading]);
  if (loading) return <div className="chart-state">Loading fund release data…</div>;
  if (error || !data.length) return <div className="chart-state"><div><img src="/business-analytics.png" alt="Business analytics illustration"/><span>{error || 'Add fund records or upload a CSV to see the trend.'}</span></div></div>;
  return <div className="chart-wrap"><canvas ref={canvasRef} role="img" aria-label="Fund release trend chart"/></div>;
}

function normalizeTrend(payload) {
  const entries = Array.isArray(payload) ? payload : payload?.data || payload?.trend || payload?.series || [];
  return entries.map(item => ({ label: String(item.month ?? item.label ?? item.period ?? ''), value: Number(item.amountCr ?? item.amount_cr ?? item.value ?? item.amount) / (item.amountCr != null || item.amount_cr != null || item.value != null ? 1 : 10000000) })).filter(item => item.label && Number.isFinite(item.value));
}

function parseCsvRows(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  const headers = (rows.shift() || []).map((value, index) => index === 0 ? value.replace(/^\uFEFF/, '').trim() : value.trim());
  return rows.filter(values => values.some(value => value.trim())).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
}

function aggregateReleasedBySanctionMonth(rows) {
  const totals = new Map();
  for (const row of rows) {
    const date = String(row.trendDate || '').trim();
    let monthKey = '';
    const yearFirst = date.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
    const dayFirst = date.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (yearFirst && Number(yearFirst[2]) >= 1 && Number(yearFirst[2]) <= 12) monthKey = `${yearFirst[1]}-${String(yearFirst[2]).padStart(2, '0')}`;
    else if (dayFirst && Number(dayFirst[2]) >= 1 && Number(dayFirst[2]) <= 12) monthKey = `${dayFirst[3]}-${String(dayFirst[2]).padStart(2, '0')}`;
    const rawAmount = String(row.releasedAmount ?? '').replace(/[₹,\s]/g, '').trim();
    const amount = rawAmount ? Number(rawAmount) : NaN;
    if (!monthKey || !Number.isFinite(amount)) continue;
    totals.set(monthKey, (totals.get(monthKey) || 0) + amount);
  }
  return [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({
    label: new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
    value: amount / 10000000,
  }));
}

const modelLabels = { isolation_forest: 'Isolation Forest', 'isolation-forest': 'Isolation Forest', lof: 'LOF', one_class_svm: 'One-Class SVM', 'one-class-svm': 'One-Class SVM', autoencoder: 'Autoencoder' };

function ModelFlags({ summary }) {
  if (!summary) return <div className="model-empty"><div><img className="model-empty-image" src="/notebook-model-flags.png" alt="Notebook illustration"/><span>Model flags will appear after you analyze a CSV.</span></div></div>;
  const items = Object.entries(summary.perModel || {});
  if (!items.length) return <div className="model-empty">The analysis response did not include per-model flag counts.</div>;
  const max = Math.max(...items.map(([, count]) => count), 1);
  return <div className="model-flags-list">{items.map(([name, count]) => <div className="model-flag-row" key={name}><span>{modelLabels[name] || name}</span><div className="model-flag-track"><i style={{ width: `${Math.max(2, (count / max) * 100)}%` }}/></div><b>{count}</b></div>)}</div>;
}

function ProjectTable({ rows, onOpen, emptyTitle = 'No project records yet', emptyDescription = 'Upload a CSV or add a fund entry to populate this page.', footerLeft, footerRight }) {
  return <>
    <div className="table-scroll"><table><thead><tr><th>PROJECT / CATEGORY</th><th>LOCATION / STATE</th><th>AMOUNT</th><th>RELEASED</th><th>RESULT</th><th>MODEL FLAGS</th><th></th></tr></thead><tbody>
      {rows.map(row => <tr key={row.id}>
        <td><div className="project-name">{row.project}</div><div className="project-id">{row.id} <span>·</span> {row.mp}</div><div className="row-reason">{row.reason}</div></td>
        <td><div>{row.district}</div><div className="muted">{row.state}</div></td>
        <td className="amount">{row.amount == null ? '—' : money(row.amount)}</td>
        <td>{row.releasedAmount != null ? <div className="release-cell"><span>{money(row.releasedAmount)}</span>{row.released != null && <><small>{row.released.toFixed(1)}% of sanctioned</small><div className="release-track"><i style={{width:`${row.released}%`}}/></div></>}</div> : row.released == null ? '—' : <div className="release-cell"><span>{row.released.toFixed(1)}%</span><div className="release-track"><i style={{width:`${row.released}%`}}/></div></div>}</td>
        <td><span className={`risk ${row.manual ? 'risk-manual' : (row.isAnomaly ?? ['High', 'Review'].includes(row.risk)) ? `risk-${row.risk.toLowerCase()}` : 'risk-low'}`}><i/>{row.manual ? 'Manual' : (row.isAnomaly ?? ['High', 'Review'].includes(row.risk)) ? 'Anomaly' : 'Non-anomaly'}</span></td>
        <td><div className="flag-chips">{row.manual ? <span className="flag-chip">Not scored</span> : Object.entries(row.votes || {}).map(([name, flagged])=><span className={`flag-chip ${flagged ? 'flagged' : ''}`} key={name} title={`${modelLabels[name] || name}: ${flagged ? 'Anomaly' : 'Non-anomaly'}`}>{modelLabels[name] || name}: {flagged ? 'Flag' : 'Clear'}</span>)}</div></td>
        <td><button className="row-action" aria-label={`Open ${row.id}`} onClick={() => onOpen(row)}><ArrowUpRight size={16}/></button></td>
      </tr>)}
      {rows.length === 0 && <tr><td colSpan="7" className="empty-state"><div className="empty-table-state"><img src="/no-data-projects.png" alt="Illustration of a person looking at an empty project screen"/><strong>{emptyTitle}</strong><span>{emptyDescription}</span></div></td></tr>}
    </tbody></table></div>
    <div className="table-footer"><span>{footerLeft || `Showing ${rows.length.toLocaleString()} records`}</span><span>{footerRight || 'Use filters to narrow the project list'}</span></div>
  </>;
}

function getFeature(row, ...keys) {
  const features = row.features || {};
  const key = Object.keys(features).find(name => keys.some(candidate => name.toLowerCase() === candidate.toLowerCase()));
  if (!key || String(features[key] ?? '').trim() === '') return null;
  const value = Number(String(features[key]).replace(/[₹,%\s,]/g, ''));
  return Number.isFinite(value) ? value : null;
}

function ReviewDetail({ row, onClose, defaultMode = 'plain' }) {
  const [explanationMode, setExplanationMode] = useState(defaultMode);
  useEffect(() => setExplanationMode(defaultMode), [defaultMode, row?.id]);
  if (!row) return null;
  const ruleSignals = [];
  const flagged = Object.entries(row.votes || {}).filter(([, value]) => value);
  if (flagged.length) ruleSignals.push({ plain: `${flagged.length} of ${Object.keys(row.votes).length} computer checks marked this project for a closer look. This does not mean funds were misused.`, technical: `${flagged.length} of ${Object.keys(row.votes).length} anomaly-detection models flagged this record.` });
  const costMultiple = getFeature(row, 'project_cost_vs_category_median_multiple');
  if (costMultiple != null && costMultiple >= 2) ruleSignals.push({ plain: `This project costs ${costMultiple.toFixed(1)} times as much as a typical project in this category. Check the project size, work completed, and local rates.`, technical: `Project cost is ${costMultiple.toFixed(1)}× the category median.` });
  const vendorConcentration = getFeature(row, 'vendor_concentration_pct');
  if (vendorConcentration != null && vendorConcentration >= 70) ruleSignals.push({ plain: `One vendor has a large share (${vendorConcentration.toFixed(1)}%) of the vendor activity measured here. Check the contract and competition records.`, technical: `Vendor concentration is high at ${vendorConcentration.toFixed(1)}%.` });
  const sameVendorShare = getFeature(row, 'same_vendor_project_share_12m_pct');
  if (sameVendorShare != null && sameVendorShare >= 70) ruleSignals.push({ plain: `The same vendor appears in ${sameVendorShare.toFixed(1)}% of this constituency’s projects over the past year. Check whether the awards followed the required process.`, technical: `The same vendor accounts for ${sameVendorShare.toFixed(1)}% of the constituency’s projects over 12 months.` });
  const releaseUtilization = getFeature(row, 'utilization_pct_of_release');
  const completion = getFeature(row, 'completion_pct');
  if (releaseUtilization != null && completion != null && releaseUtilization < 30 && completion >= 70) ruleSignals.push({ plain: `The project is reported as ${completion.toFixed(1)}% complete, but only ${releaseUtilization.toFixed(1)}% of released funds are reported as used. Check the latest progress and spending reports.`, technical: `Reported completion (${completion.toFixed(1)}%) is much higher than utilization of released funds (${releaseUtilization.toFixed(1)}%).` });
  const procurement = String(row.features?.procurement_method || '').toLowerCase().replaceAll('_', ' ');
  if (procurement.includes('single bid')) ruleSignals.push({ plain: 'Only one bid is recorded. Check the tender notice, bids received, and approval for the award.', technical: 'Procurement is recorded as single bid; verify the tender and award documents.' });
  if (!ruleSignals.length) ruleSignals.push(row.isAnomaly ? { plain: 'The computer checks marked this project for a closer look, but the available details do not show a specific reason. Compare the original records and supporting documents.', technical: 'The model ensemble flagged this record. Check the source fields and supporting documents to identify the cause.' } : { plain: 'No review concern was identified from the details available for this project.', technical: 'No review signal was generated from the available fields.' });
  const featureLabels = { project_cost_vs_category_median_multiple: 'project cost compared with similar projects', vendor_concentration_pct: 'vendor concentration', same_vendor_project_share_12m_pct: 'the same vendor’s 12-month project share', utilization_pct_of_release: 'use of released funds', completion_pct: 'project completion', funds_released_inr: 'funds released', funds_utilized_inr: 'funds utilized', unspent_balance_inr: 'unspent balance', sanction_to_release_days: 'days from sanction to release', days_since_last_release: 'days since the last release', procurement_method: 'procurement method', quarter_end_release_flag: 'quarter-end release indicator', project_age_days: 'project age', sanctioned_amount_inr: 'sanctioned amount', mp_allocated_limit_inr: 'MP allocated limit', contractor_projects_in_constituency_12m: 'contractor projects in the constituency', utilization_pct_of_sanction: 'use of sanctioned funds' };
  const modelExplanations = (row.explanations || []).map(item => {
    const label = featureLabels[item.feature] || String(item.feature || 'feature').replaceAll('_', ' ');
    const rawValue = item.value == null ? 'not available' : typeof item.value === 'number' ? (item.feature.endsWith('_pct') ? `${item.value.toFixed(1)}%` : item.value.toLocaleString()) : String(item.value);
    const modelName = modelLabels[item.model] || item.model || 'Anomaly model';
    const delta = Number(item.score_delta);
    const movement = Number.isFinite(delta) ? (delta >= 0 ? `lowered its anomaly score by ${delta.toPrecision(3)}` : `raised its anomaly score by ${Math.abs(delta).toPrecision(3)}`) : 'changed its anomaly score';
    return { plain: `The ${label} value (${rawValue}) influenced the ${modelName} check. It ${delta >= 0 ? 'made the score more unusual' : 'made the score less unusual'} compared with the model’s training reference.`, technical: `Counterfactual field impact for ${modelName}: replacing ${item.feature} (${rawValue}) with the training reference ${movement}.`, model: modelName, feature: label };
  });
  const hasModelExplanations = modelExplanations.length > 0;
  const signals = hasModelExplanations ? modelExplanations : ruleSignals;
  const facts = [
    ['Sanction date', row.trendDate || '—'], ['Sanctioned amount', row.amount == null ? '—' : money(row.amount)], ['Funds released', row.releasedAmount == null ? '—' : money(row.releasedAmount)],
    ['Funds utilized', getFeature(row, 'funds_utilized_inr') == null ? '—' : money(getFeature(row, 'funds_utilized_inr'))], ['Unspent balance', getFeature(row, 'unspent_balance_inr') == null ? '—' : money(getFeature(row, 'unspent_balance_inr'))],
    ['Utilization of sanction', getFeature(row, 'utilization_pct_of_sanction') == null ? '—' : `${getFeature(row, 'utilization_pct_of_sanction').toFixed(1)}%`], ['Completion', completion == null ? '—' : `${completion.toFixed(1)}%`],
    ['Procurement method', row.features?.procurement_method || '—'], ['Vendor concentration', vendorConcentration == null ? '—' : `${vendorConcentration.toFixed(1)}%`], ['Cost vs category median', costMultiple == null ? '—' : `${costMultiple.toFixed(2)}×`],
  ];
  return <div className="modal-backdrop detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className="settings-modal detail-modal" role="dialog" aria-modal="true" aria-labelledby="project-detail-title"><div className="modal-head"><div><div className="eyebrow">PROJECT REVIEW · {row.id}</div><h2 id="project-detail-title">{row.project}</h2><p className="detail-subtitle">{row.category} · {row.district}, {row.state}</p></div><button className="icon-button" onClick={onClose} aria-label="Close project details"><X size={18}/></button></div><section className="detail-signals"><div className="detail-signals-heading"><h3>Why this project needs a closer look</h3><div className="explanation-toggle" role="group" aria-label="Explanation language"><button type="button" className={explanationMode === 'plain' ? 'active' : ''} aria-pressed={explanationMode === 'plain'} onClick={() => setExplanationMode('plain')}>Plain language</button><button type="button" className={explanationMode === 'technical' ? 'active' : ''} aria-pressed={explanationMode === 'technical'} onClick={() => setExplanationMode('technical')}>Engineer English</button></div></div><div className="explanation-source">{explanationMode === 'plain' ? 'Checks based on the available project information' : hasModelExplanations ? 'Model-based feature impact' : 'Data-pattern checks · model impacts require the updated backend'}</div><ul>{signals.map((signal, index) => <li key={index}>{signal[explanationMode]}{hasModelExplanations && <small className="explanation-meta">{signal.model} · {signal.feature}</small>}</li>)}</ul><p>{explanationMode === 'plain' ? 'These are computer-generated prompts to help decide what to check. A prompt does not prove that money was spent incorrectly.' : 'Model signals are screening indicators only. They are not findings of misuse and require verification against source records.'}</p></section><div className="detail-facts">{facts.map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div><section className="detail-models"><h3>{explanationMode === 'plain' ? 'Computer checks' : 'Model flags'}</h3><div className="flag-chips">{row.manual ? <span className="flag-chip">Manual entry · not checked by models</span> : Object.entries(row.votes || {}).map(([name, value]) => <span className={`flag-chip ${value ? 'flagged' : ''}`} key={name}>{modelLabels[name] || name}: {value ? (explanationMode === 'plain' ? 'Needs a look' : 'Flag') : (explanationMode === 'plain' ? 'Not flagged' : 'Clear')}</span>)}</div></section></section></div>;
}

function FundReleaseTable({ rows }) {
  return <div className="table-scroll release-table-scroll"><table><thead><tr><th>PROJECT</th><th>LOCATION</th><th>SANCTIONED</th><th>RELEASED</th><th>RELEASE SHARE</th><th>SANCTION DATE</th></tr></thead><tbody>
    {rows.map(row => <tr key={row.id}><td><div className="project-name">{row.project}</div><div className="project-id">{row.id} · {row.category}</div></td><td><div>{row.district}</div><div className="muted">{row.state}</div></td><td className="amount">{row.amount == null ? '—' : money(row.amount)}</td><td className="amount">{row.releasedAmount == null ? '—' : money(row.releasedAmount)}</td><td><div className="release-cell"><span>{row.released == null ? '—' : `${row.released.toFixed(1)}%`}</span>{row.released != null && <div className="release-track"><i style={{width:`${Math.max(0,Math.min(100,row.released))}%`}}/></div>}</div></td><td>{row.trendDate || '—'}</td></tr>)}
    {rows.length === 0 && <tr><td colSpan="6" className="empty-state"><div className="empty-table-state"><img src="/no-data-projects.png" alt="Illustration of an empty project register"/><strong>No release records yet</strong><span>Upload a CSV with sanctioned amounts, released amounts, and dates to view releases.</span></div></td></tr>}
  </tbody></table></div>;
}

function SummaryCard({ label, value, foot, icon: Icon, tone = 'peach' }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17}/></span></div><strong>{value}</strong><div className="metric-foot"><span>{foot}</span></div></article>;
}

function App() {
  const root = useRef(null);
  const [activePage, setActivePage] = useState(() => {
    const saved = localStorage.getItem('schemeaudit-home-page');
    return ['Overview', 'Projects', 'Anomaly review', 'Fund releases'].includes(saved) ? saved : 'Overview';
  });
  const [rows, setRows] = useState(initialRows);
  const [manualRows, setManualRows] = useState(loadManualFunds);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All projects');
  const [categoryFilter, setCategoryFilter] = useState('All categories');
  const [stateFilter, setStateFilter] = useState('All states');
  const [modelFilter, setModelFilter] = useState('Any model flag');
  const [chartProjectFilter, setChartProjectFilter] = useState('All projects');
  const [health, setHealth] = useState('Demo data');
  const [models, setModels] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [manualFormOpen, setManualFormOpen] = useState(false);
  const [manualError, setManualError] = useState('');
  const [notice, setNotice] = useState('');
  const [trend, setTrend] = useState([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const [trendError, setTrendError] = useState('');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('schemeaudit-theme') === 'dark');
  const [defaultExplanationMode, setDefaultExplanationMode] = useState(() => localStorage.getItem('schemeaudit-explanation-mode') === 'technical' ? 'technical' : 'plain');
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [homePage, setHomePage] = useState(() => {
    const saved = localStorage.getItem('schemeaudit-home-page');
    return ['Overview', 'Projects', 'Anomaly review', 'Fund releases'].includes(saved) ? saved : 'Overview';
  });
  const [authenticated, setAuthenticated] = useState(() => sessionStorage.getItem('schemeaudit-authenticated') === 'true');
  const [userEmail, setUserEmail] = useState(() => sessionStorage.getItem('schemeaudit-user-email') || '');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [csvFile, setCsvFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisTotal, setAnalysisTotal] = useState(null);
  const [analysisSummary, setAnalysisSummary] = useState(null);

  useEffect(() => { document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'; localStorage.setItem('schemeaudit-theme', darkMode ? 'dark' : 'light'); }, [darkMode]);
  useEffect(() => { localStorage.setItem('schemeaudit-explanation-mode', defaultExplanationMode); }, [defaultExplanationMode]);
  useEffect(() => { localStorage.setItem('schemeaudit-home-page', homePage); }, [homePage]);

  useEffect(() => {
    if (!authenticated || !root.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.sidebar', { x: -18, opacity: 0, duration: .55, ease: 'power2.out' });
      gsap.from('.topbar, .page-heading', { y: 12, opacity: 0, duration: .5, stagger: .08, ease: 'power2.out' });
      gsap.from('.metric-card, .panel', { y: 16, opacity: 0, duration: .55, stagger: .08, delay: .12, ease: 'power2.out' });
    }, root.current);
    api.health().then((data) => setHealth(data.status === 'ok' ? 'Connected' : 'Degraded')).catch(() => setHealth('Demo data'));
    api.models().then((data) => setModels(Array.isArray(data.models) ? data.models : Object.entries(data.models || {}).map(([name, info]) => ({ name, ...info })))).catch(() => {});
    if (api.fundTrend) api.fundTrend().then(payload => { const points = normalizeTrend(payload); setTrend(points); setTrendError(points.length ? '' : 'The trend endpoint returned no chart points.'); }).catch(() => setTrendError('Configured fund trend endpoint could not be reached.')).finally(() => setTrendLoading(false));
    return () => ctx.revert();
  }, [authenticated]);

  const dashboardRows = [...rows, ...manualRows];
  const fundRecordCount = dashboardRows.length;
  const allocatedTotal = dashboardRows.reduce((total, row) => total + (Number.isFinite(Number(row.amount)) ? Number(row.amount) : 0), 0);
  const releasedTotal = dashboardRows.reduce((total, row) => total + (Number.isFinite(Number(row.releasedAmount)) ? Number(row.releasedAmount) : 0), 0);
  const categories = [...new Set(dashboardRows.map(row => row.category).filter(Boolean))].sort();
  const states = [...new Set(dashboardRows.map(row => row.state).filter(state => state && state !== '—'))].sort();
  const flaggedModels = [...new Set(dashboardRows.flatMap(row => Object.keys(row.votes || {})))].sort();
  const selectedRows = dashboardRows.filter((row) => {
    const isAnomaly = row.isAnomaly === true || (!row.manual && row.isAnomaly == null && ['High', 'Review'].includes(row.risk));
    const matchesFilter = filter === 'All projects' || (filter === 'Anomaly' && isAnomaly) || (filter === 'Non-anomaly' && !row.manual && !isAnomaly) || row.risk === filter;
    const matchesCategory = categoryFilter === 'All categories' || row.category === categoryFilter;
    const matchesState = stateFilter === 'All states' || row.state === stateFilter;
    const matchesModel = modelFilter === 'Any model flag' || (modelFilter === 'No model flags' ? Object.keys(row.votes || {}).length > 0 && !Object.values(row.votes || {}).some(Boolean) : Boolean(row.votes?.[modelFilter]));
    return matchesFilter && matchesCategory && matchesState && matchesModel;
  });
  const visibleRows = selectedRows.filter(row => `${row.id} ${row.project} ${row.category} ${row.district} ${row.state} ${row.mp}`.toLowerCase().includes(query.toLowerCase()));
  const isFlaggedRow = row => row.isAnomaly === true || (!row.manual && row.isAnomaly == null && ['High', 'Review'].includes(row.risk));
  const anomalyRows = visibleRows.filter(isFlaggedRow);
  const allAnomalyRows = dashboardRows.filter(isFlaggedRow);
  const highRiskRows = allAnomalyRows.filter(row => row.risk === 'High');
  const consensusRows = allAnomalyRows.filter(row => Object.values(row.votes || {}).filter(Boolean).length >= 2);
  const releaseRows = visibleRows.filter(row => row.releasedAmount != null && Number.isFinite(Number(row.releasedAmount))).sort((a, b) => Number(b.releasedAmount) - Number(a.releasedAmount));
  const releaseShare = allocatedTotal > 0 ? releasedTotal / allocatedTotal * 100 : null;
  const chartProjects = selectedRows.filter(row => row.trendDate && Number.isFinite(row.releasedAmount)).sort((a, b) => a.project.localeCompare(b.project) || a.id.localeCompare(b.id));
  const trendRows = chartProjectFilter === 'All projects' ? selectedRows : selectedRows.filter(row => row.id === chartProjectFilter);
  const selectedChartProject = chartProjects.find(row => row.id === chartProjectFilter);
  const hasLocalTrendData = analysisTotal !== null || manualRows.length > 0;
  const uploadTrend = hasLocalTrendData ? aggregateReleasedBySanctionMonth(trendRows) : null;
  const renderTrendFilters = () => <div className="filter-group trend-filter-group">
    <label className="filter-box"><SlidersHorizontal size={15}/><select aria-label="Filter trend by result" value={filter} onChange={e => setFilter(e.target.value)}><option>All projects</option><option>Anomaly</option><option>Non-anomaly</option><option>High</option><option>Review</option><option value="Manual">Manual entries</option></select><ChevronDown size={14}/></label>
    <label className="filter-box"><select aria-label="Filter trend by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option>All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</select><ChevronDown size={14}/></label>
    <label className="filter-box"><select aria-label="Filter trend by state" value={stateFilter} onChange={e => setStateFilter(e.target.value)}><option>All states</option>{states.map(state => <option key={state} value={state}>{state}</option>)}</select><ChevronDown size={14}/></label>
    <label className="filter-box"><select aria-label="Filter trend by model flag" value={modelFilter} onChange={e => setModelFilter(e.target.value)}><option>Any model flag</option>{flaggedModels.map(model => <option key={model} value={model}>Flagged by {modelLabels[model] || model}</option>)}{flaggedModels.length > 0 && <option value="No model flags">No model flags</option>}</select><ChevronDown size={14}/></label>
  </div>;
  useEffect(() => {
    if (chartProjectFilter !== 'All projects' && !selectedRows.some(row => row.id === chartProjectFilter)) setChartProjectFilter('All projects');
  }, [chartProjectFilter, selectedRows]);
  const addManualFund = (event) => {
    event.preventDefault(); setManualError('');
    const form = event.currentTarget;
    const sanctioned = Number(form.sanctioned.value);
    const released = Number(form.released.value);
    if (!Number.isFinite(sanctioned) || sanctioned < 0 || !Number.isFinite(released) || released < 0) {
      setManualError('Enter valid, non-negative sanctioned and released amounts.');
      return;
    }
    const project = form.project.value.trim();
    const category = form.category.value.trim();
    const location = form.location.value.trim();
    const state = form.state.value.trim();
    const trendDate = form.sanctionDate.value;
    const entry = {
      id: `MAN-${Date.now()}`, project, category, district: location, state, mp: 'Manual entry',
      amount: sanctioned, releasedAmount: released, released: sanctioned > 0 ? Math.max(0, Math.min(100, released / sanctioned * 100)) : null,
      trendDate, risk: 'Manual', isAnomaly: null, manual: true, votes: {},
      reason: 'Manually entered · not analyzed by anomaly models.',
    };
    const updated = [...manualRows, entry];
    setManualRows(updated);
    localStorage.setItem('schemeaudit-manual-funds', JSON.stringify(updated));
    setManualFormOpen(false); form.reset();
    setNotice('Manual fund entry added to the dashboard.');
  };
  const runComparison = async () => {
    if (!csvFile) return;
    setAnalyzing(true); setNotice('');
    try {
      const sourceRows = parseCsvRows(await csvFile.text());
      const result = await api.analyze(csvFile);
      setAnalysisTotal(result.total);
      setAnalysisSummary({ anomalyCount: result.anomaly_count, nonAnomalyCount: result.non_anomaly_count, perModel: result.per_model || {} });
      setRows((result.records || []).map((record, recordIndex) => {
        const voters = Object.entries(record.votes || {}).filter(([, flagged]) => flagged).map(([name]) => name);
        const metadata = record.metadata || {};
        const rowNumber = Number(record.row);
        const source = sourceRows[(Number.isInteger(rowNumber) ? rowNumber : -1)] || sourceRows[(Number.isInteger(rowNumber) && rowNumber > 0 ? rowNumber - 1 : -1)] || sourceRows[recordIndex] || {};
        const sourceValue = (...keys) => { for (const key of keys) { const found = Object.entries(source).find(([name]) => name.trim().toLowerCase() === key.toLowerCase()); if (found && String(found[1]).trim() !== '') return found[1]; } return undefined; };
        const isAnomaly = Boolean(record.is_anomaly);
        const risk = isAnomaly ? (record.flag_count >= 3 ? 'High' : 'Review') : 'Low';
        const numeric = value => { const cleaned = String(value ?? '').replace(/[₹,\s]/g, '').trim(); return cleaned ? Number(cleaned) : NaN; };
        const sanctioned = numeric(metadata.sanctioned_amount_inr ?? metadata.amount ?? sourceValue('sanctioned_amount_inr', 'sanctioned_amount', 'sanctioned amount', 'amount'));
        const released = numeric(metadata.funds_released_inr ?? metadata.released_amount_inr ?? metadata.funds_released ?? sourceValue('funds_released_inr', 'funds_released', 'released_amount_inr', 'released_amount', 'funds released'));
        const releasePct = Number(metadata.release_pct ?? (Number.isFinite(sanctioned) && sanctioned > 0 && Number.isFinite(released) ? released / sanctioned * 100 : NaN));
        const date = metadata.sanction_date ?? metadata.sanction_month ?? sourceValue('sanction_date', 'sanction_month', 'sanctioned_date', 'approval_date');
        const rowLabel = Number.isInteger(rowNumber) ? rowNumber + 1 : recordIndex + 1;
        return { id: String(metadata.project_id ?? metadata.id ?? `CSV-${rowLabel}`), project: metadata.project_title ?? metadata.project ?? metadata.project_category ?? sourceValue('project_title', 'project_name', 'project', 'name') ?? `Uploaded data row ${rowLabel}`, category: metadata.project_category ?? metadata.project_title ?? metadata.project ?? sourceValue('project_category', 'category') ?? '', district: metadata.district ?? metadata.constituency ?? sourceValue('district', 'constituency') ?? '—', state: metadata.state ?? sourceValue('state') ?? '—', mp: metadata.mp_name ?? metadata.mp ?? sourceValue('mp_name', 'mp') ?? '—', amount: Number.isFinite(sanctioned) ? sanctioned : null, releasedAmount: Number.isFinite(released) ? released : null, trendDate: date ?? '', released: Number.isFinite(releasePct) ? Math.max(0, Math.min(100, releasePct)) : null, risk, isAnomaly, votes: record.votes || {}, explanations: Array.isArray(record.explanations) ? record.explanations : [], flagCount: record.flag_count || 0, features: { ...source, ...metadata }, reason: isAnomaly ? `Flagged by ${record.flag_count} model${record.flag_count === 1 ? '' : 's'}${voters.length ? `: ${voters.map(name => modelLabels[name] || name).join(', ')}` : ''}` : 'No model flagged this row.' };
      }));
      setFilter('All projects'); setCategoryFilter('All categories'); setStateFilter('All states'); setModelFilter('Any model flag'); setChartProjectFilter('All projects'); setQuery('');
      setNotice(`Analyzed ${result.total} rows: ${result.anomaly_count} anomalous and ${result.non_anomaly_count} non-anomalous.`);
    } catch (error) { setNotice(`Analysis failed: ${error.message}. Check the API key, preprocessing pipeline, model availability, and raw CSV columns.`); }
    finally { setAnalyzing(false); }
  };
  const exportRows = (records = visibleRows) => {
    const content = ['Project ID,Project,District,State,Amount,Released %,Risk,Reason', ...records.map(r => [r.id,r.project,r.district,r.state,r.amount,r.released,r.risk,r.reason].map(v => `"${String(v).replaceAll('"','""')}"`).join(','))].join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv' })); link.download = 'mplads-projects.csv'; link.click(); URL.revokeObjectURL(link.href);
  };

  const signIn = async (event) => {
    event.preventDefault(); setAuthBusy(true); setAuthError('');
    const email = event.currentTarget.email.value.trim();
    const password = event.currentTarget.password.value;
    if (!email || !password) { setAuthError('Enter your email and password.'); setAuthBusy(false); return; }
    sessionStorage.setItem('schemeaudit-authenticated', 'true');
    sessionStorage.setItem('schemeaudit-user-email', email);
    setUserEmail(email); setAuthenticated(true); setAuthBusy(false);
  };

  const signOut = () => {
    sessionStorage.removeItem('schemeaudit-authenticated');
    sessionStorage.removeItem('schemeaudit-user-email');
    setUserEmail(''); setAuthenticated(false); setCsvFile(null); setRows(initialRows);
    setAnalysisTotal(null); setAnalysisSummary(null); setFilter('All projects');
    setCategoryFilter('All categories'); setStateFilter('All states'); setModelFilter('Any model flag'); setChartProjectFilter('All projects'); setQuery('');
  };
  const userInitials = userEmail ? userEmail.split('@')[0].split(/[._-]/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') : 'AD';
  const pageInfo = {
    Overview: { title: 'Fund overview', eyebrow: 'PUBLIC FUNDS · LIVE MONITOR', description: 'Track allocations, releases, and projects that need attention.' },
    Projects: { title: 'Projects', eyebrow: 'PROJECT REGISTER', description: 'Browse project records, locations, sanctioned amounts, and releases.' },
    'Anomaly review': { title: 'Anomaly review', eyebrow: 'MODEL REVIEW', description: 'Inspect records flagged by the anomaly models and compare their signals.' },
    'Fund releases': { title: 'Fund releases', eyebrow: 'FUND MOVEMENT', description: 'Review released amounts and release patterns across the available records.' },
    Settings: { title: 'Settings', eyebrow: 'YOUR WORKSPACE', description: 'Choose how SchemeAudit looks and which page opens when you return.' },
  }[activePage];
  const renderProjectsPanel = ({ title, rows, description, emptyTitle, emptyDescription }) => <section className="panel projects-panel">
    <div className="projects-heading"><div><div className="title-line"><h2>{title}</h2><span className="count-pill">{rows.length.toLocaleString()} shown</span></div><p>{description}</p></div>
      <div className="project-actions"><button className="button button-outline" onClick={() => { setManualError(''); setManualFormOpen(true); }}><Plus size={15}/>Add fund</button><label className="button button-outline upload-button"><Upload size={15}/>{csvFile ? 'Change CSV' : 'Choose raw CSV'}<input type="file" accept=".csv,text/csv" onChange={e => setCsvFile(e.target.files?.[0] || null)}/></label><button className="button button-primary" disabled={!csvFile || analyzing} onClick={runComparison}>{analyzing ? 'Analyzing…' : 'Analyze with models'}</button></div>
    </div>
    <div className="table-tools"><label className="search-box"><Search size={16}/><input aria-label="Search projects" placeholder="Search projects, locations..." value={query} onChange={e => setQuery(e.target.value)}/></label><div className="filter-group"><label className="filter-box"><SlidersHorizontal size={15}/><select aria-label="Filter by result" value={filter} onChange={e => setFilter(e.target.value)}><option>All projects</option><option>Anomaly</option><option>Non-anomaly</option><option>High</option><option>Review</option><option value="Manual">Manual entries</option></select><ChevronDown size={14}/></label><label className="filter-box"><select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option>All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</select><ChevronDown size={14}/></label><label className="filter-box"><select aria-label="Filter by state" value={stateFilter} onChange={e => setStateFilter(e.target.value)}><option>All states</option>{states.map(state => <option key={state} value={state}>{state}</option>)}</select><ChevronDown size={14}/></label><label className="filter-box"><select aria-label="Filter by model flag" value={modelFilter} onChange={e => setModelFilter(e.target.value)}><option>Any model flag</option>{flaggedModels.map(model => <option key={model} value={model}>Flagged by {modelLabels[model] || model}</option>)}{flaggedModels.length > 0 && <option value="No model flags">No model flags</option>}</select><ChevronDown size={14}/></label></div></div>
    <ProjectTable rows={rows} onOpen={setSelectedProject} emptyTitle={emptyTitle} emptyDescription={emptyDescription} footerLeft={`Showing ${rows.length.toLocaleString()} of ${analysisTotal === null ? dashboardRows.length.toLocaleString() : (analysisTotal + manualRows.length).toLocaleString()} records`} footerRight={manualRows.length ? 'Manual entries are not scored by models' : 'Upload a CSV to run anomaly checks'}/>
  </section>;

  if (!authenticated) return <div className="auth-page"><section className="auth-layout"><aside className="auth-visual"><div className="visual-top"><div className="wordmark"><span>Scheme</span><span>Audit</span></div><span className="visual-kicker">MPLADS FUND MONITOR</span></div><img className="image-placeholder" src="/schemeaudit-funds.png" alt="Hands counting paper currency"/><div className="visual-copy"><span>PUBLIC FUNDS · CLEAR OVERSIGHT</span><h2>Track every<br/>project with<br/>confidence.</h2></div></aside><section className="auth-panel"><button className="theme-toggle auth-theme" onClick={() => setDarkMode(v => !v)} aria-label="Toggle dark mode">{darkMode ? <Sun size={17}/> : <Moon size={17}/>}</button><div className="auth-card"><div className="auth-copy"><h1>Welcome back</h1></div><form className="auth-form" onSubmit={signIn}><label>Email<input name="email" type="email" autoComplete="username" placeholder="Enter your email" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required/></label><button className="button button-primary auth-submit" disabled={authBusy}>{authBusy ? 'Signing in…' : 'Sign in'}</button>{authError && <div role="alert" className="auth-error">{authError}</div>}</form></div></section></section></div>;

  return <div className="app-shell" ref={root}>
    {mobileOpen && <button className="scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="wordmark"><span>Scheme</span><span>Audit</span></div><button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="workspace-label">MONITORING</div>
      <nav className="nav-list">{navItems.map(({label, icon: Icon, badge}) => <button key={label} className={`nav-item ${label === activePage ? 'active' : ''}`} aria-current={label === activePage ? 'page' : undefined} onClick={() => { setActivePage(label); setSelectedProject(null); setMobileOpen(false); setNotice(''); }}><Icon size={18}/><span>{label}</span>{badge && <small>{badge}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><CircleHelp size={17}/><div><b>Need a hand?</b><span>View data guidance</span></div></div><button className={`nav-item settings-link ${activePage === 'Settings' ? 'active' : ''}`} aria-current={activePage === 'Settings' ? 'page' : undefined} onClick={() => { setActivePage('Settings'); setSelectedProject(null); setMobileOpen(false); setNotice(''); }}><Settings2 size={18}/><span>Settings</span></button><div className="profile"><div className="avatar">AD</div><div className="profile-copy"><b>Analyst desk</b><span>Administrator</span></div><ChevronDown size={16}/></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20}/></button><div className="top-actions"><button className="icon-button theme-toggle" onClick={() => setDarkMode(v => !v)} aria-label="Toggle dark mode">{darkMode ? <Sun size={17}/> : <Moon size={17}/>}</button><button className="icon-button notification" aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar">{userInitials}</div><button className="logout-button" onClick={() => setLogoutConfirmOpen(true)}><LogOut size={15}/><span>Log out</span></button></div></header>
      <div className="content">
        <section className="page-heading"><div><div className="eyebrow">{pageInfo.eyebrow}</div><h1>{pageInfo.title}</h1><p>{pageInfo.description}</p></div>{activePage !== 'Settings' && <div className="heading-actions"><button className="button button-outline" onClick={() => exportRows(activePage === 'Anomaly review' ? anomalyRows : activePage === 'Fund releases' ? releaseRows : visibleRows)}><Download size={16}/> Export</button></div>}</section>
        {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}

        {activePage === 'Overview' && <>
          <section className="metrics-grid" aria-label="Fund summary">
            <article className="metric-card"><div className="metric-top"><span>Total sanctioned</span><span className="metric-icon peach"><Wallet size={17}/></span></div><strong>{fundRecordCount ? money(allocatedTotal) : '—'}</strong><div className="metric-foot"><span>{fundRecordCount ? `${fundRecordCount.toLocaleString()} fund records` : 'Upload CSV or add a fund entry'}</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Funds released</span><span className="metric-icon sage"><ArrowUpRight size={17}/></span></div><strong>{fundRecordCount ? money(releasedTotal) : '—'}</strong><div className="metric-foot"><span>{fundRecordCount ? 'From available fund records' : 'Waiting for fund data'}</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Projects</span><span className="metric-icon sand"><MapIcon size={17}/></span></div><strong>{fundRecordCount ? fundRecordCount.toLocaleString() : '—'}</strong><div className="metric-foot"><span>{manualRows.length ? `${manualRows.length} manually entered` : 'No project records yet'}</span></div></article>
            <article className="metric-card metric-alert"><div className="metric-top"><span>Anomalies detected</span><span className="metric-icon rose"><ShieldAlert size={17}/></span></div><strong>{analysisSummary ? analysisSummary.anomalyCount.toLocaleString() : '—'}</strong><div className="metric-foot"><span>{analysisSummary ? `${analysisSummary.nonAnomalyCount.toLocaleString()} non-anomalous` : 'Analyze a CSV to see model results'}</span></div></article>
          </section>
          <section className="insights-grid">
            <article className="panel trend-panel"><div className="panel-heading trend-panel-heading"><div><h2>Fund release trend</h2><p>{!hasLocalTrendData ? 'Monthly release totals returned by your backend' : selectedChartProject ? `${selectedChartProject.project} · released amounts by sanction month` : 'Released amounts by sanction month · current filters applied'}</p></div><span className="live-tag"><i/>{analysisTotal !== null ? 'Filtered CSV' : manualRows.length ? 'Manual entries' : trend.length ? 'API data' : 'Awaiting API'}</span></div>{renderTrendFilters()}<div className="trend-header-controls">{hasLocalTrendData && chartProjects.length > 0 && <label className="trend-project-filter"><select aria-label="Select project for trend" value={chartProjectFilter} onChange={event => setChartProjectFilter(event.target.value)}><option value="All projects">All matching projects</option>{chartProjects.map(row => <option key={row.id} value={row.id}>{row.project} · {row.id}</option>)}</select><ChevronDown size={13}/></label>}</div><TrendChart data={uploadTrend ?? trend} loading={!hasLocalTrendData && trendLoading} error={hasLocalTrendData ? (uploadTrend.length ? '' : 'No rows with a valid sanction month and released amount match these filters.') : trendError}/></article>
            <article className="panel status-panel"><div className="panel-heading"><div><h2>Model flags</h2><p>Rows each model classified as anomalous</p></div><span className="live-tag"><i/>{analysisSummary ? 'Analysis results' : 'Awaiting upload'}</span></div><ModelFlags summary={analysisSummary}/></article>
          </section>
          {renderProjectsPanel({ title: analysisTotal === null ? 'Projects to review' : 'Anomaly results', rows: visibleRows, description: analysisTotal === null ? (manualRows.length ? 'Manual records are shown; upload a CSV to run anomaly checks.' : 'Upload a CSV or add a fund entry to populate the dashboard.') : `${analysisTotal} rows analyzed · showing the anomaly label and each model’s flag` })}
        </>}

        {activePage === 'Projects' && <>
          <section className="metrics-grid section-metrics-grid" aria-label="Project summary">
            <SummaryCard label="Project records" value={fundRecordCount ? fundRecordCount.toLocaleString() : '—'} foot={manualRows.length ? `${manualRows.length} manual entries` : 'Records in the current workspace'} icon={MapIcon} tone="sand"/>
            <SummaryCard label="Sanctioned amount" value={fundRecordCount ? money(allocatedTotal) : '—'} foot="Sum of amounts in loaded records" icon={Wallet} tone="peach"/>
            <SummaryCard label="Funds released" value={fundRecordCount ? money(releasedTotal) : '—'} foot="Released amount in loaded records" icon={ArrowUpRight} tone="sage"/>
            <SummaryCard label="Release share" value={releaseShare == null ? '—' : `${releaseShare.toFixed(1)}%`} foot="Released as a share of sanctioned" icon={Activity} tone="rose"/>
          </section>
          {renderProjectsPanel({ title: 'Project register', rows: visibleRows, description: 'Search and filter loaded projects by result, category, state, or model flag.', emptyTitle: 'No projects to show', emptyDescription: 'Add a fund record or upload a CSV to populate the project register.' })}
        </>}

        {activePage === 'Anomaly review' && <>
          <section className="metrics-grid section-metrics-grid" aria-label="Anomaly review summary">
            <SummaryCard label="Flagged records" value={analysisTotal === null ? '—' : analysisSummary.anomalyCount.toLocaleString()} foot={analysisTotal === null ? 'Analyze a CSV to populate review' : `Out of ${analysisTotal.toLocaleString()} analyzed rows`} icon={ShieldAlert} tone="rose"/>
            <SummaryCard label="High consensus" value={analysisTotal === null ? '—' : highRiskRows.length.toLocaleString()} foot="Flagged by three or more models" icon={Activity} tone="peach"/>
            <SummaryCard label="Multi-model flags" value={analysisTotal === null ? '—' : consensusRows.length.toLocaleString()} foot="Flagged by at least two models" icon={ShieldAlert} tone="sand"/>
            <SummaryCard label="Available models" value={models.length ? models.length.toLocaleString() : analysisSummary ? Object.keys(analysisSummary.perModel || {}).length.toLocaleString() : '—'} foot={models.length ? 'Reported by the backend' : 'Model list unavailable'} icon={Settings2} tone="sage"/>
          </section>
          <section className="review-workspace">
            <article className="panel review-model-panel"><div className="panel-heading"><div><h2>Model flags</h2><p>Number of rows each model classified as anomalous</p></div><span className="live-tag"><i/>{analysisSummary ? 'Analysis results' : 'Awaiting upload'}</span></div><ModelFlags summary={analysisSummary}/></article>
            <article className="panel review-guide"><div className="eyebrow">REVIEW WORKFLOW</div><h2>From model flag to review</h2><p>Use flags to prioritize records for checking. A flag is a review signal, not a finding of misuse.</p><ol><li><b>Run analysis</b><span>Upload the raw project CSV and compare model outputs.</span></li><li><b>Compare signals</b><span>Look at consensus and the reason each record was flagged.</span></li><li><b>Verify evidence</b><span>Check sanction, release, utilization, procurement, and completion records.</span></li></ol></article>
          </section>
          {renderProjectsPanel({ title: 'Flagged projects', rows: anomalyRows, description: 'Records classified as anomalous. Compare model flags and verify supporting documents.', emptyTitle: analysisTotal === null ? 'No analysis results yet' : 'No flagged records match these filters', emptyDescription: analysisTotal === null ? 'Choose a raw CSV and run analysis to populate the review queue.' : 'Change the filters or query to view other flagged records.' })}
        </>}

        {activePage === 'Fund releases' && <>
          <section className="metrics-grid section-metrics-grid" aria-label="Fund release summary">
            <SummaryCard label="Funds released" value={releaseRows.length ? money(releaseRows.reduce((sum, row) => sum + Number(row.releasedAmount), 0)) : '—'} foot={`${releaseRows.length.toLocaleString()} records with release amounts`} icon={ArrowUpRight} tone="sage"/>
            <SummaryCard label="Sanctioned amount" value={releaseRows.length ? money(releaseRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)) : '—'} foot="For records with release data" icon={Wallet} tone="peach"/>
            <SummaryCard label="Release share" value={releaseShare == null ? '—' : `${releaseShare.toFixed(1)}%`} foot="Released as a share of sanctioned" icon={Activity} tone="sand"/>
            <SummaryCard label="Project records" value={releaseRows.length ? releaseRows.length.toLocaleString() : '—'} foot="With a reported released amount" icon={MapIcon} tone="rose"/>
          </section>
          <article className="panel release-trend-panel"><div className="panel-heading trend-panel-heading"><div><h2>Release trend</h2><p>Released amounts grouped by sanction month</p></div><span className="live-tag"><i/>{analysisTotal !== null ? 'Uploaded CSV' : trend.length ? 'API data' : 'Awaiting release data'}</span></div>{renderTrendFilters()}<div className="trend-header-controls">{hasLocalTrendData && chartProjects.length > 0 && <label className="trend-project-filter"><select aria-label="Select project for trend" value={chartProjectFilter} onChange={event => setChartProjectFilter(event.target.value)}><option value="All projects">All matching projects</option>{chartProjects.map(row => <option key={row.id} value={row.id}>{row.project} · {row.id}</option>)}</select><ChevronDown size={13}/></label>}</div><TrendChart data={uploadTrend ?? trend} loading={!hasLocalTrendData && trendLoading} error={hasLocalTrendData ? (uploadTrend.length ? '' : 'No rows with a valid sanction month and released amount match these filters.') : trendError}/></article>
          <section className="panel release-register-panel"><div className="projects-heading"><div><h2>Release register</h2><p>Records with available released amounts, ordered from largest to smallest.</p></div><span className="count-pill">{releaseRows.length.toLocaleString()} records</span></div><FundReleaseTable rows={releaseRows}/><div className="table-footer"><span>Showing {releaseRows.length.toLocaleString()} release records</span><span>Amounts are taken from the loaded project records</span></div></section>
        </>}

        {activePage === 'Settings' && <section className="settings-page">
          <article className="panel settings-card"><div className="settings-card-head"><span className="settings-card-icon"><Sun size={17}/></span><div><h2>Appearance</h2><p>Choose the color theme for this browser.</p></div></div><label className="settings-field"><span>Theme</span><select value={darkMode ? 'dark' : 'light'} onChange={event => setDarkMode(event.target.value === 'dark')}><option value="light">Light</option><option value="dark">Dark</option></select><ChevronDown size={14}/></label></article>
          <article className="panel settings-card"><div className="settings-card-head"><span className="settings-card-icon"><CircleHelp size={17}/></span><div><h2>Explanation language</h2><p>Choose the default wording when opening a project review.</p></div></div><label className="settings-field"><span>Default explanation</span><select value={defaultExplanationMode} onChange={event => setDefaultExplanationMode(event.target.value)}><option value="plain">Plain language</option><option value="technical">Engineer English</option></select><ChevronDown size={14}/></label></article>
          <article className="panel settings-card"><div className="settings-card-head"><span className="settings-card-icon"><LayoutDashboard size={17}/></span><div><h2>Starting page</h2><p>Choose which dashboard page opens when you return.</p></div></div><label className="settings-field"><span>Open at startup</span><select value={homePage} onChange={event => setHomePage(event.target.value)}><option>Overview</option><option>Projects</option><option>Anomaly review</option><option>Fund releases</option></select><ChevronDown size={14}/></label></article>
          <p className="settings-saved">Your preferences save automatically on this device.</p>
        </section>}
        <footer className="page-footer"><span>MPLADS Fund Monitor <span>·</span> Fund records dashboard</span><button onClick={() => { setActivePage('Settings'); setSelectedProject(null); }}>Settings <Settings2 size={13}/></button></footer>
      </div>
    </main>
    {manualFormOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) { setManualFormOpen(false); setManualError(''); } }}><section className="settings-modal manual-modal" role="dialog" aria-modal="true" aria-labelledby="manual-fund-title"><div className="modal-head"><div><div className="eyebrow">FUND RECORD</div><h2 id="manual-fund-title">Add fund manually</h2></div><button className="icon-button" type="button" onClick={() => { setManualFormOpen(false); setManualError(''); }} aria-label="Close"><X size={18}/></button></div><p className="modal-copy">Add a project and its current fund amounts. This entry is saved in this browser and is not scored by the anomaly models.</p><form className="manual-form" onSubmit={addManualFund}><div className="manual-form-grid"><label>Project name<input name="project" required placeholder="e.g. Village road improvement"/></label><label>Project category<input name="category" required placeholder="e.g. Roads and bridges"/></label><label>District / constituency<input name="location" required placeholder="e.g. Satara"/></label><label>State<input name="state" required placeholder="e.g. Maharashtra"/></label><label>Sanctioned amount (₹)<input name="sanctioned" type="number" min="0" step="any" required placeholder="0.00"/></label><label>Funds released (₹)<input name="released" type="number" min="0" step="any" required placeholder="0.00"/></label><label className="manual-date-field">Sanction date<input name="sanctionDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)}/></label></div>{manualError && <div role="alert" className="auth-error">{manualError}</div>}<div className="manual-form-actions"><button className="button button-outline" type="button" onClick={() => { setManualFormOpen(false); setManualError(''); }}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15}/>Save fund</button></div></form></section></div>}
    {logoutConfirmOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setLogoutConfirmOpen(false); }}><section className="settings-modal logout-confirm" role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-description"><div className="modal-head"><div><div className="eyebrow">END SESSION</div><h2 id="logout-title">Log out of SchemeAudit?</h2></div><button className="icon-button" onClick={() => setLogoutConfirmOpen(false)} aria-label="Cancel logout"><X size={18}/></button></div><p id="logout-description" className="modal-copy">Your current analysis results will be cleared from this session. Your saved preferences and manually entered fund records will remain on this device.</p><div className="manual-form-actions"><button className="button button-outline" onClick={() => setLogoutConfirmOpen(false)}>Stay signed in</button><button className="button button-primary" onClick={() => { setLogoutConfirmOpen(false); signOut(); }}><LogOut size={15}/>Log out</button></div></section></div>}
    <ReviewDetail row={selectedProject} defaultMode={defaultExplanationMode} onClose={() => setSelectedProject(null)}/>
  </div>;
}

export default App;
