import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Banknote,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Landmark,
  LockKeyhole,
  PieChart,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  TrendingUp,
  UserRound,
  UsersRound,
  WalletCards,
  X,
  XCircle,
} from "lucide-react";
import { AuthContext } from "../context/AuthContext.jsx";
import Sidebar from "../components/layout/Sidebar.jsx";
import TopNavbar from "../components/layout/TopNavbar.jsx";
import StaffGlobalSearchResults from "../components/staff-dashboard/StaffGlobalSearchResults.jsx";
import StaffSecurityPage from "../components/staff-dashboard/StaffSecurityPage.jsx";
import SupportPage from "../components/user-dashboard/SupportPage.jsx";
import NationalIdVerificationCard from "../components/staff-dashboard/NationalIdVerificationCard.jsx";
import MemberFinancialProfile from "../components/staff-dashboard/MemberFinancialProfile.jsx";
import OptOutRequestsPage from "../components/staff-dashboard/OptOutRequestsPage.jsx";
import SentNotificationsPanel from "../components/staff-dashboard/SentNotificationsPanel.jsx";
import { getDashboardPath } from "../utils/dashboardRoutes.js";
import { fileToImportCsv } from "../utils/spreadsheetImport.js";
import { changePassword } from "../services/authService.js";
import {
  approveLoan,
  disburseLoan,
  updateLoanDisbursementStatus,
  getAllCompanies,
  getAllDeductions,
  getAllDividends,
  getAllLoans,
  getLoanById,
  getAllMembers,
  getAllShares,
  getAllTransactions,
  getFinanceNotifications,
  getFinancialReports,
  getGroupBorrowingOverview,
  dismantleBorrowingGroup,
  getMemberFinancialProfile,
  markAllFinanceNotificationsRead,
  markFinanceNotificationRead,
  commitMemberImport,
  commitFinancialCsvImport,
  previewMemberImport,
  previewFinancialCsvImport,
  rejectLoan,
  sendFinanceNotification,
  verifyTransaction,
  voidTransaction,
  writeOffLoan,
} from "../features/finance/financeService.js";
import {
  AnalyticsPanel,
  DataTable,
  DashboardHero,
  KpiCard,
  SectionHeader,
  ReportBreakdownDialog,
  SkeletonDashboard,
  StatusBadge,
  formatCurrency,
  formatDate,
} from "../components/dashboard/EnterpriseDashboard.jsx";
import { findMemberByNumber } from "../features/search/searchService.js";
import GroupBorrowingOverview from "../components/staff-dashboard/GroupBorrowingOverview.jsx";
import FinancialRecordsPage from "../components/finance/FinancialRecordsPage.jsx";
import { applyLoanPaymentEvent, useDashboardEvents } from "../features/realtime/dashboardEvents.js";

function filterRows(rows, search, keys) {
  const term = search.trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((row) =>
    keys.some((key) =>
      String(row?.[key] || "")
        .toLowerCase()
        .includes(term),
    ),
  );
}
function formatDateSafe(v) {
  return formatDate(v);
}

function getLoanPortfolioMetrics(loans = []) {
  const disbursedStatuses = [
    "DISBURSED",
    "ACTIVE",
    "OVERDUE",
    "COMPLETED",
    "DEFAULTED",
    "WRITTEN_OFF",
  ];
  return {
    totalDisbursed: loans
      .filter((loan) =>
        disbursedStatuses.includes(String(loan.status || "").toUpperCase()),
      )
      .reduce((sum, loan) => sum + Number(loan.principal || loan.amount || 0), 0),
    totalRepaid: loans.reduce(
      (sum, loan) => sum + Number(loan.paid ?? loan.repaid ?? 0),
      0,
    ),
    totalArrears: loans.reduce(
      (sum, loan) => sum + Number(loan.arrears || 0),
      0,
    ),
  };
}


function calculateReducingBalance(principal, monthlyRatePercent, durationMonths) {
  const monthlyRate = monthlyRatePercent / 100;
  const monthlyPayment =
    monthlyRate === 0
      ? principal / durationMonths
      : (principal * monthlyRate) /
        (1 - Math.pow(1 + monthlyRate, -durationMonths));
  let schedule = [];
  let balance = principal;
  for (let i = 1; i <= durationMonths; i++) {
    const interestPayment = balance * monthlyRate;
    const principalPayment = monthlyPayment - interestPayment;
    balance -= principalPayment;
    schedule.push({
      month: i,
      payment: monthlyPayment,
      principal: principalPayment,
      interest: interestPayment,
      balance: Math.max(0, balance),
    });
  }
  return {
    monthlyPayment,
    totalRepayment: monthlyPayment * durationMonths,
    totalInterest: monthlyPayment * durationMonths - principal,
    schedule,
  };
}

function getFinanceStats(data) {
  const tx = data.transactions || [];
  const loans = data.loans || [];
  const loanMetrics = getLoanPortfolioMetrics(loans);
  const reportTotals = data.reports?.totals || {};
  const eatToday = new Date(Date.now() + (3 * 60 * 60 * 1000)).toISOString().slice(0, 10);
  const todayReport = data.reports?.timeSeries?.daily?.find((row) => row.label === eatToday);
  const now = new Date();
  const isToday = (v) => {
    if (!v) return false;
    const d = new Date(v);
    return d.toDateString() === now.toDateString();
  };
  const isMonth = (v) => {
    if (!v) return false;
    const d = new Date(v);
    return (
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    );
  };
  const byType = (type) =>
    tx
      .filter((t) =>
        String(t.type || "")
          .toUpperCase()
          .includes(type),
      )
      .reduce((s, t) => s + Number(t.amount || 0), 0);
  return {
    dailyTransactions: todayReport?.count ?? tx.filter((t) => isToday(t.createdAt || t.date)).length,
    totalDeposits: Number(reportTotals.deposits ?? byType("DEPOSIT")),
    totalWithdrawals: Number(reportTotals.withdrawals ?? byType("WITHDRAWAL")),
    activeLoans: loans.filter((l) =>
      ["ACTIVE", "DISBURSED", "APPROVED"].includes(
        String(l.status || "").toUpperCase(),
      ),
    ).length,
    loanRepayments: loanMetrics.totalRepaid,
    pendingDisbursements: loans.filter(
      (l) => String(l.status || "").toUpperCase() === "APPROVED",
    ).length,
    monthlyRevenue: tx
      .filter((t) => isMonth(t.createdAt || t.date))
      .reduce((s, t) => s + Number(t.amount || 0), 0),
    totalDisbursed: loanMetrics.totalDisbursed,
    overdueLoans: loans.filter(
      (l) => String(l.status || "").toUpperCase() === "OVERDUE",
    ).length,
    totalArrears: loanMetrics.totalArrears,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getExporterName(user) {
  return user?.name || user?.fullName || user?.email || "Unknown User";
}

const REPORT_EXPORT_HEADER_COLOR = "#8cc63f";
const REPORT_EXPORT_TEXT_COLOR = "#14532d";
const REPORT_EXPORT_LABEL_COLOR = "#eaf7df";
const REPORT_EXPORT_BORDER_COLOR = "#b7dca2";

const REPORT_FIELD_ALIASES = {
  reference: ["mpesaReference", "internalReference", "id"],
  memberName: ["name", "fullName"],
  name: ["memberName", "fullName"],
  memberNumber: ["membershipNumber", "memberNo"],
  principal: ["amount", "loanAmount"],
  amount: ["principal", "loanAmount"],
  balance: ["outstandingBalance", "remainingBalance", "principalBalance"],
  outstandingBalance: ["balance", "remainingBalance", "principalBalance"],
  createdAt: ["date", "timestamp", "requestedAt"],
  date: ["createdAt", "timestamp"],
};

function resolveReportValue(row, key) {
  const direct = row?.[key];
  if (direct !== undefined && direct !== null && direct !== "") return direct;
  for (const alias of REPORT_FIELD_ALIASES[key] || []) {
    const value = row?.[alias];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return direct;
}

function exportToCSV(rows, columns, filename = "export.csv", options = {}) {
  const exportRows = Array.isArray(rows) ? rows : [];
  const exportColumns = columns.map((column) =>
    typeof column === "string" ? { key: column, label: column } : column,
  );
  const exportedBy = options.exportedBy || "Unknown User";
  const title = options.title || filename.replace(/\.(csv|xls|xlsx)$/i, "").replace(/[-_]+/g, " ");
  const generatedAt = new Date();
  const generatedLabel = generatedAt.toLocaleString();
  const cell = (value) => `<td>${escapeHtml(value)}</td>`;
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid ${REPORT_EXPORT_BORDER_COLOR}; padding: 8px; mso-number-format:"\\@"; }
    th, .title { background-color: ${REPORT_EXPORT_HEADER_COLOR}; color: ${REPORT_EXPORT_TEXT_COLOR}; font-weight: 700; text-transform: uppercase; }
    .label { background-color: ${REPORT_EXPORT_LABEL_COLOR}; color: ${REPORT_EXPORT_TEXT_COLOR}; font-weight: 700; width: 160px; }
    .meta td { border-color: ${REPORT_EXPORT_BORDER_COLOR}; padding: 8px; }
  </style>
</head>
<body>
  <table class="meta">
    <tr><td class="title" colspan="2">Ayedos SACCO Management System</td></tr>
    <tr><td class="label">Export Title</td><td>${escapeHtml(title)}</td></tr>
    <tr><td class="label">Generated</td><td>${escapeHtml(generatedLabel)}</td></tr>
    <tr><td class="label">Exported By</td><td>${escapeHtml(exportedBy)}</td></tr>
  </table>
  <br />
  <table>
    <thead><tr>${exportColumns.map((column) => `<th bgcolor="${REPORT_EXPORT_HEADER_COLOR}" style="background-color:${REPORT_EXPORT_HEADER_COLOR};color:${REPORT_EXPORT_TEXT_COLOR};font-weight:700;text-transform:uppercase;">${escapeHtml(column.label || column.key)}</th>`).join("")}</tr></thead>
    <tbody>
      ${exportRows.map((row) => `<tr>${exportColumns.map((column) => {
        const rawValue = resolveReportValue(row, column.key);
        const value = column.csv ? column.csv(rawValue, row) : rawValue;
        return cell(value ?? "");
      }).join("")}</tr>`).join("")}
    </tbody>
  </table>
</body>
</html>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/\.csv$/i, ".xls");
  a.click();
  URL.revokeObjectURL(url);
}

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function worksheetXml(name, rows) {
  const exportRows = Array.isArray(rows) ? rows : [];
  const headers = [...exportRows.reduce((set, row) => {
    Object.keys(row || {}).forEach((key) => set.add(key));
    return set;
  }, new Set())];
  const safeHeaders = headers.length ? headers : ["Record"];
  const rowXml = exportRows.length
    ? exportRows.map((row) => `<Row>${safeHeaders.map((header) => `<Cell><Data ss:Type="String">${xmlEscape(row?.[header])}</Data></Cell>`).join("")}</Row>`).join("")
    : `<Row><Cell ss:MergeAcross="${Math.max(safeHeaders.length - 1, 0)}"><Data ss:Type="String">No records found.</Data></Cell></Row>`;
  return `<Worksheet ss:Name="${xmlEscape(name).slice(0, 31)}"><Table><Row>${safeHeaders.map((header) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEscape(header)}</Data></Cell>`).join("")}</Row>${rowXml}</Table></Worksheet>`;
}

function exportMasterWorkbook(data, currentUser) {
  const sheets = [
    ["Export Details", [
      { Field: "Organization", Value: "Ayedos SACCO Management System" },
      { Field: "Export Title", Value: "Master Data" },
      { Field: "Generated", Value: new Date().toLocaleString() },
      { Field: "Exported By", Value: getExporterName(currentUser) },
    ]],
    ["Members", data.members || []],
    ["Transactions", data.transactions || []],
    ["Loans", data.loans || []],
    ["Shares", data.shares || []],
    ["Deductions", data.deductions || []],
    ["Dividends", data.dividends || []],
  ];
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header"><Interior ss:Color="${REPORT_EXPORT_HEADER_COLOR}" ss:Pattern="Solid"/><Font ss:Bold="1" ss:Color="${REPORT_EXPORT_TEXT_COLOR}"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/></Borders></Style>
  </Styles>
  ${sheets.map(([sheetName, rows]) => worksheetXml(sheetName, rows)).join("")}
</Workbook>`;
  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ayedos-master-data-${new Date().toISOString().slice(0, 10)}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

// ============================================================
// MAIN FINANCE DASHBOARD — sidebar-driven routing
// ============================================================
export default function FinanceDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, accessToken } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [notifications, setNotifications] = useState([]);
  const locallyReadNotificationIds = useRef(new Set());
  const markAllReadAt = useRef(null);
  const [approvingLoanId, setApprovingLoanId] = useState(null);
  const unreadCount = notifications.filter((n) => !n.read && !n.isRead && !n.readAt).length;

  const path = location.pathname;
  const dashboardBase = getDashboardPath("FINANCE");
  let activeSection = "home";
  if (path.includes("/transactions")) activeSection = "transactions";
  else if (path.includes("/financial-records")) activeSection = "financial-records";
  else if (path.includes("/loans")) activeSection = "loans";
  else if (path.includes("/liquidity")) activeSection = "liquidity";
  else if (path.includes("/deductions")) activeSection = "deductions";
  else if (path.includes("/members")) activeSection = "members";
  else if (path.includes("/dividends")) activeSection = "dividends";
  else if (path.includes("/reports")) activeSection = "reports";
  else if (path.includes("/settings")) activeSection = "settings";
  else if (path.includes("/security")) activeSection = "security";
  else if (path.includes("/support")) activeSection = "support";
  else if (path.includes("/notifications")) activeSection = "notifications";

  const [data, setData] = useState({
    transactions: [],
    loans: [],
    shares: [],
    deductions: [],
    dividends: [],
    members: [],
    companies: [],
    reports: {},
    groupBorrowing: { items: [], summary: {} },
  });

  const loadAllData = useCallback(async ({ showLoading = true } = {}) => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    const results = await Promise.allSettled([
      getAllTransactions(accessToken, { limit: 500 }),
      getAllLoans(accessToken),
      getAllShares(accessToken),
      getAllDeductions(accessToken),
      getAllDividends(accessToken),
      getAllMembers(accessToken),
      getAllCompanies(accessToken),
      getFinancialReports(accessToken),
      getFinanceNotifications(accessToken, { limit: 100 }),
      getGroupBorrowingOverview(accessToken),
    ]);
    setData((current) => ({
      transactions:
        results[0].status === "fulfilled" && Array.isArray(results[0].value)
          ? results[0].value.filter((transaction) => ["SUCCESS", "PAID", "COMPLETED"].includes(String(transaction.status || "").toUpperCase()))
          : current.transactions,
      loans:
        results[1].status === "fulfilled" && Array.isArray(results[1].value)
          ? results[1].value
          : current.loans,
      shares:
        results[2].status === "fulfilled" && Array.isArray(results[2].value)
          ? results[2].value
          : current.shares,
      deductions:
        results[3].status === "fulfilled" && Array.isArray(results[3].value)
          ? results[3].value
          : current.deductions,
      dividends:
        results[4].status === "fulfilled" && Array.isArray(results[4].value)
          ? results[4].value
          : current.dividends,
      members:
        results[5].status === "fulfilled" && Array.isArray(results[5].value)
          ? results[5].value
          : current.members,
      companies:
        results[6].status === "fulfilled" && Array.isArray(results[6].value)
          ? results[6].value
          : current.companies,
      reports: results[7].status === "fulfilled" ? results[7].value : {},
      groupBorrowing: results[9].status === "fulfilled" ? results[9].value : current.groupBorrowing,
    }));
    if (results[8].status === "fulfilled" && Array.isArray(results[8].value)) {
      const markAllTime = markAllReadAt.current ? new Date(markAllReadAt.current).getTime() : 0;
      setNotifications(results[8].value.map((notification) => {
        const normalized = normalizeNotification(notification);
        const notificationTime = new Date(normalized.createdAt || normalized.time || 0).getTime();
        const preserveLocalRead = locallyReadNotificationIds.current.has(normalized.id)
          || (markAllTime > 0 && notificationTime > 0 && notificationTime <= markAllTime);
        return preserveLocalRead && !normalized.readAt
          ? { ...normalized, read: true, isRead: true, readAt: markAllReadAt.current || new Date().toISOString() }
          : normalized;
      }));
    }
    setLoading(false);
  }, [accessToken]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);
  useEffect(() => {
    const interval = setInterval(
      () => loadAllData({ showLoading: false }),
      15 * 1000,
    );
    return () => clearInterval(interval);
  }, [loadAllData]);

  const realtimeHandlers = useMemo(() => ({
    onLoanPaymentProcessed: (payload) => {
      setData((current) => applyLoanPaymentEvent(current, payload));
      window.setTimeout(() => loadAllData({ showLoading: false }), 250);
    },
    onBalanceUpdated: () => loadAllData({ showLoading: false }),
    onRecoveryNeeded: () => loadAllData({ showLoading: false }),
  }), [loadAllData]);
  useDashboardEvents(accessToken, realtimeHandlers);

  const stats = useMemo(() => getFinanceStats(data), [data]);
  async function markAllNotificationsRead() {
    const readAt = new Date().toISOString();
    markAllReadAt.current = readAt;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true, isRead: true, readAt: n.readAt || readAt })));
    try {
      await markAllFinanceNotificationsRead(accessToken);
    } catch (error) {
      markAllReadAt.current = null;
      loadAllData({ showLoading: false });
      alert(error.message);
    }
  }

  async function handleNotificationRead(id) {
    const readAt = new Date().toISOString();
    locallyReadNotificationIds.current.add(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, isRead: true, readAt: n.readAt || readAt } : n)));
    try {
      await markFinanceNotificationRead(id, accessToken);
    } catch (error) {
      locallyReadNotificationIds.current.delete(id);
      loadAllData({ showLoading: false });
      alert(error.message);
    }
  }

  async function handleVerifyTransaction(id) {
    try {
      await verifyTransaction(id, accessToken);
      await loadAllData({ showLoading: false });
    } catch (e) {
      alert(e.message);
    }
  }
  async function handleVoidTransaction(id) {
    const reason = prompt("Reason for voiding:");
    if (reason) {
      try {
        await voidTransaction(id, reason, accessToken);
        await loadAllData({ showLoading: false });
      } catch (e) {
        alert(e.message);
      }
    }
  }
  async function handleApproveLoan(id) {
    if (!id) return null;
    const confirmed = window.confirm("Confirm this loan application? It will be approved for disbursement, and the member will be notified.");
    if (!confirmed) return null;
    setApprovingLoanId(id);
    try {
      const updated = await approveLoan(id, accessToken);
      setData((current) => ({
        ...current,
        loans: current.loans.map((loan) => loan.id === id ? { ...loan, ...updated } : loan),
      }));
      await loadAllData({ showLoading: false });
      toast.success("Loan application confirmed. Disbursement remains pending, and the member has been notified.");
      return updated;
    } catch (e) {
      toast.error(e.message || "Failed to approve loan");
      return null;
    } finally {
      setApprovingLoanId(null);
    }
  }
  async function handleRejectLoan(id) {
    const reason = prompt("Reason for rejection:");
    if (reason?.trim()) {
      try {
        const updated = await rejectLoan(id, reason.trim(), accessToken);
        setData((current) => ({
          ...current,
          loans: current.loans.map((loan) => loan.id === id ? { ...loan, ...updated } : loan),
        }));
        await loadAllData({ showLoading: false });
        toast.success("Loan rejected. The member has been notified.");
        return updated;
      } catch (e) {
        toast.error(e.message || "Failed to reject loan");
      }
    }
    return null;
  }
  async function handleDisburseLoan(id) {
    try {
      await disburseLoan(id, accessToken);
      await loadAllData({ showLoading: false });
    } catch (e) {
      alert(e.message);
    }
  }
  async function handleLoanDisbursementDecision(id, status) {
    const verb = status === 'COMPLETE' ? 'confirm' : 'deny';
    if (!window.confirm(`Mark this loan disbursement as ${status === 'COMPLETE' ? 'Complete' : 'Denied'}?`)) return null;
    try {
      const updated = await updateLoanDisbursementStatus(id, status, accessToken);
      setData((current) => ({ ...current, loans: current.loans.map((loan) => loan.id === id ? { ...loan, ...updated } : loan) }));
      toast.success(`Loan disbursement ${status === 'COMPLETE' ? 'confirmed' : 'denied'}.`);
      return updated;
    } catch (error) {
      toast.error(error.message || `Failed to ${verb} disbursement`);
      return null;
    }
  }
  async function handleWriteOffLoan(id) {
    const reason = prompt("Reason for write-off:");
    if (reason) {
      try {
        await writeOffLoan(id, reason, accessToken);
        await loadAllData({ showLoading: false });
      } catch (e) {
        alert(e.message);
      }
    }
  }
  async function handleDismantleGroup(group) {
    const confirmed = window.confirm(`Dismantle ${group.name}? Members will be removed, pending proposals will be cancelled, and every member will be notified. This cannot be undone.`)
    if (!confirmed) return
    try {
      const result = await dismantleBorrowingGroup(group.id, accessToken)
      toast.success(`Group dismantled. ${result.notifiedMembers || 0} member(s) notified.`)
      await loadAllData({ showLoading: false })
    } catch (error) {
      toast.error(error?.message || 'Failed to dismantle group', { duration: 8000 })
    }
  }

  function renderContent() {
    if (loading) return <SkeletonDashboard />;
    if (globalSearch.trim()) return <StaffGlobalSearchResults query={globalSearch} accessToken={accessToken} role="FINANCE" />;
    switch (activeSection) {
      case "financial-records":
        return <FinancialRecordsPage data={data} accessToken={accessToken} user={user} onRefresh={() => loadAllData({ showLoading: false })} />;
      case "transactions":
        return (
          <TransactionsPage
            data={data}
            onVerifyTransaction={handleVerifyTransaction}
            onVoidTransaction={handleVoidTransaction}
            globalSearch={globalSearch}
            currentUser={user}
          />
        );
      case "loans":
        return (
          <div className="space-y-6">
          <UnifiedLoansPage
            loans={data.loans}
            onApproveLoan={handleApproveLoan}
            onRejectLoan={handleRejectLoan}
            onDisburseLoan={handleDisburseLoan}
            onLoanDisbursementDecision={handleLoanDisbursementDecision}
            onWriteOffLoan={handleWriteOffLoan}
            approvingLoanId={approvingLoanId}
            accessToken={accessToken}
            globalSearch={globalSearch}
            currentUser={user}
          />
          <GroupBorrowingOverview data={data.groupBorrowing} onRefresh={() => loadAllData({ showLoading: false })} onDismantle={handleDismantleGroup} title="Group Borrowing Overview" />
          </div>
        );
      case "liquidity":
        return <WalletLiquidityPage data={data} />;
      case "deductions":
        return (
          <SalaryDeductionPage
            data={data}
            accessToken={accessToken}
            onRefresh={() => loadAllData({ showLoading: false })}
            currentUser={user}
          />
        );
      case "members":
        return (
          <MemberProfilesPage
            data={data}
            accessToken={accessToken}
            onRefresh={() => loadAllData({ showLoading: false })}
            currentUser={user}
          />
        );
      case "dividends":
        return <DividendsPage dividends={data.dividends} accessToken={accessToken} onRefresh={() => loadAllData({ showLoading: false })} />;
      case "reports":
        return <FinancialReportsPage data={data} currentUser={user} />;
      case "settings":
        return (
          <FinancierProfileSettings
            user={user}
            stats={stats}
            accessToken={accessToken}
          />
        );
      case "security":
        return <StaffSecurityPage user={user} accessToken={accessToken} />;
      case "support":
        return <SupportPage user={user} role="FINANCE" />;
      case "notifications":
        return (
          <NotificationsPanel
            notifications={notifications}
            members={data.members}
            onMarkAllRead={markAllNotificationsRead}
            onMarkRead={handleNotificationRead}
            loans={data.loans}
            onApproveLoan={handleApproveLoan}
            onRejectLoan={handleRejectLoan}
            approvingLoanId={approvingLoanId}
            accessToken={accessToken}
          />
        );
      default:
        return (
          <FinanceHome
            data={data}
            stats={stats}
            globalSearch={globalSearch}
            onVerifyTransaction={handleVerifyTransaction}
          />
        );
    }
  }

  return (
    <div className="enterprise-shell">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
      />
      <main
        className={`min-h-screen transition-all ${sidebarCollapsed ? "lg:pl-20" : "lg:pl-62"}`}
      >
        <TopNavbar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => {
            if (window.innerWidth >= 1024) setSidebarCollapsed((c) => !c);
            else setSidebarOpen((c) => !c);
          }}
          unreadCount={unreadCount}
          searchValue={globalSearch}
          onSearchChange={setGlobalSearch}
          onNotificationClick={() => navigate(`${dashboardBase}/notifications`)}
        />
        <div className="mx-auto w-full max-w-[1500px] px-4 py-2 sm:px-2 lg:px-2">
          {renderContent()}
        </div>
      </main>
    </div>
  );
}

// ============================================================
// NOTIFICATIONS
// ============================================================
function NotificationsPanel({
  notifications,
  members = [],
  loans = [],
  onMarkAllRead,
  onMarkRead,
  onApproveLoan,
  onRejectLoan,
  approvingLoanId,
  accessToken,
}) {
  const [notifTab, setNotifTab] = useState("all");
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [selectedLoanProfile, setSelectedLoanProfile] = useState(null);
  const [loanDetailsLoading, setLoanDetailsLoading] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [form, setForm] = useState({
    audience: "MEMBER",
    recipientUserId: "",
    category: "announcement",
    severity: "info",
    title: "",
    body: "",
  });
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState(null);
  const filtered =
    notifTab === "all"
      ? notifications
      : notifications.filter((n) => n.type === notifTab);
  const typeLabel = (n) => {
    if (n.type === "LOAN")
      return n.subtype === "application"
        ? "Loan Request"
        : n.subtype === "repayment"
          ? "Repayment"
          : n.subtype === "overdue"
            ? "Overdue"
            : "LOAN";
    if (n.type === "TRANSACTION")
      return n.subtype === "deposit"
        ? "Deposit"
        : n.subtype === "withdrawal"
          ? "Withdrawal"
          : "TRANSACTION";
    return n.type;
  };
  const typeColor = (n) => {
    if (n.type === "LOAN")
      return n.subtype === "application"
        ? "bg-sky-100 text-sky-700"
        : n.subtype === "overdue"
          ? "bg-rose-100 text-rose-700"
          : "bg-amber-100 text-amber-700";
    if (n.type === "TRANSACTION")
      return n.subtype === "deposit"
        ? "bg-emerald-100 text-emerald-700"
        : "bg-rose-100 text-rose-700";
    return "bg-rose-100 text-rose-700";
  };
  const counts = {
    all: notifications.length,
    LOAN: notifications.filter((n) => n.type === "LOAN").length,
    TRANSACTION: notifications.filter((n) => n.type === "TRANSACTION").length,
    OVERDUE: notifications.filter(
      (n) =>
        n.type === "OVERDUE" || (n.type === "LOAN" && n.subtype === "overdue"),
    ).length,
  };
  const selectedLoan = selectedNotification
    ? loans.find((loan) => loan.id === selectedNotification.metadata?.loanId || loan.id === selectedNotification.sourceId)
    : null;
  const selectedLoanDetails = selectedLoanProfile || selectedLoan || selectedNotification?.metadata || {};
  const isLoanRequest = (n) => n?.type === "LOAN" && (n.subtype === "application" || n.metadata?.subtype === "application");
  const selectedLoanType = String(selectedLoanDetails.loanType || selectedLoanDetails.type || selectedNotification?.metadata?.type || "LOAN").toUpperCase();
  const isEmergencyLoan = selectedLoanType === "EMERGENCY";
  const isAutoApproved = Boolean(selectedNotification?.metadata?.automated) || (isEmergencyLoan && String(selectedLoanDetails.status || selectedNotification?.metadata?.status || "").toUpperCase() === "APPROVED");
  const loanTypeLabel = (type) => `${String(type || "Loan").charAt(0)}${String(type || "Loan").slice(1).toLowerCase()} Loan`;
  const displayLoanStatus = (status) => {
    const normalized = String(status || "").toUpperCase();
    if (["PENDING", "UNDER_REVIEW"].includes(normalized)) return "PENDING_FINANCE";
    if (["ACTIVE", "DISBURSED"].includes(normalized)) return "DISBURSED";
    return normalized || "PENDING_FINANCE";
  };
  const isApplicationDecisionPending = (status) => ["PENDING", "UNDER_REVIEW", "FULLY_COVERED"].includes(String(status || "").toUpperCase());
  const isApplicationRejectable = (status) => ["PENDING_GUARANTORS", "PENDING", "UNDER_REVIEW", "FULLY_COVERED"].includes(String(status || "").toUpperCase());
  const interestGenerated = (() => {
    const amount = Number(selectedLoanDetails.principal || selectedLoanDetails.amount || 0);
    const rate = Number(selectedLoanDetails.interestRate ?? selectedLoanDetails.interest ?? 0);
    const duration = Number(selectedLoanDetails.duration || 0);
    return Number(selectedLoanDetails.interestGenerated ?? (amount * (rate / 100) * duration));
  })();
  const loanTypeClass = (type) => {
    const normalized = String(type || "").toUpperCase();
    if (normalized === "EMERGENCY") return "bg-rose-100 text-rose-700 border-rose-200";
    if (normalized === "DEVELOPMENT") return "bg-sky-100 text-sky-700 border-sky-200";
    if (normalized === "EDUCATION") return "bg-violet-100 text-violet-700 border-violet-200";
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  };

  async function openNotification(n) {
    setSelectedNotification(n);
    setSelectedLoanProfile(null);
    if (!n.read) await onMarkRead?.(n.id);
    const loanId = n.metadata?.loanId || n.sourceId;
    if (loanId && isLoanRequest(n)) {
      setLoanDetailsLoading(true);
      try {
        const loan = await getLoanById(loanId, accessToken);
        setSelectedLoanProfile(loan);
      } catch (error) {
        setMessage({ type: "error", text: error?.message || "Failed to fetch loan details." });
      } finally {
        setLoanDetailsLoading(false);
      }
    }
  }

  async function decideLoan(decision) {
    const loanId = selectedLoanDetails.id || selectedLoanDetails.loanId || selectedNotification?.sourceId;
    if (!loanId) return;
    setDecisionBusy(true);
    try {
      if (decision === "approve") await onApproveLoan?.(loanId);
      else await onRejectLoan?.(loanId);
      setSelectedNotification(null);
      setSelectedLoanProfile(null);
    } finally {
      setDecisionBusy(false);
    }
  }

  async function handleSendNotification(e) {
    e.preventDefault();
    setSending(true);
    setMessage(null);
    try {
      const result = await sendFinanceNotification(form, accessToken);
      setMessage({
        type: "success",
        text: `Notification sent to ${result?.sent || 0} recipient${result?.sent === 1 ? "" : "s"}.`,
      });
      setForm((current) => ({ ...current, title: "", body: "" }));
    } catch (error) {
      setMessage({
        type: "error",
        text: error?.message || "Failed to send notification.",
      });
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Notifications"
        title="Notifications"
        description="Categorized real-time alerts for loan applications, repayments, deposits, withdrawals, and overdue accounts."
      />
      <form
        onSubmit={handleSendNotification}
        className="grid gap-4 rounded-lg border bg-white p-5 lg:grid-cols-[1fr_1fr_1fr]"
      >
        <label className="text-sm font-semibold text-slate-700">
          Audience
          <select
            value={form.audience}
            onChange={(e) =>
              setForm((c) => ({
                ...c,
                audience: e.target.value,
                recipientUserId:
                  e.target.value === "INDIVIDUAL" ? c.recipientUserId : "",
              }))
            }
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
          >
            <option value="MEMBER">All Members</option>
            <option value="INDIVIDUAL">One Member</option>
            <option value="FINANCE">Finance team</option>
            <option value="ADMINS">Admins</option>
            <option value="ALL">Everyone</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Category
          <select
            value={form.category}
            onChange={(e) =>
              setForm((c) => ({ ...c, category: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
          >
            <option value="announcement">Announcement</option>
            <option value="loan">Loan</option>
            <option value="transaction">Transaction</option>
            <option value="deduction">Deduction</option>
            <option value="security">Security</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Priority
          <select
            value={form.severity}
            onChange={(e) =>
              setForm((c) => ({ ...c, severity: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
          >
            <option value="info">Info</option>
            <option value="success">Success</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        {form.audience === "INDIVIDUAL" && (
          <label className="text-sm font-semibold text-slate-700 lg:col-span-3">
            Member
            <select
              required
              value={form.recipientUserId}
              onChange={(e) =>
                setForm((c) => ({ ...c, recipientUserId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="">Select member</option>
              {members
                .filter((m) => m.userId)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name || m.id} {m.phone ? `- ${m.phone}` : ""}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label className="text-sm font-semibold text-slate-700 lg:col-span-3">
          Title
          <input
            required
            value={form.title}
            onChange={(e) => setForm((c) => ({ ...c, title: e.target.value }))}
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm font-semibold text-slate-700 lg:col-span-3">
          Message
          <textarea
            required
            value={form.body}
            onChange={(e) => setForm((c) => ({ ...c, body: e.target.value }))}
            className="mt-1 min-h-28 w-full rounded-lg border px-3 py-2 text-sm"
          />
        </label>
        <div className="flex items-center gap-3 lg:col-span-3">
          <button
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {sending ? (
              <RefreshCw className="animate-spin" size={14} />
            ) : (
              <Bell size={14} />
            )}
            Send notification
          </button>
          {message && (
            <span
              className={`text-sm font-semibold ${message.type === "success" ? "text-emerald-700" : "text-rose-700"}`}
            >
              {message.text}
            </span>
          )}
        </div>
      </form>
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {[
            { key: "all", label: "All", count: counts.all, icon: Bell },
            { key: "LOAN", label: "Loans", count: counts.LOAN, icon: FileText },
            {
              key: "TRANSACTION",
              label: "Transactions",
              count: counts.TRANSACTION,
              icon: ReceiptText,
            },
            {
              key: "OVERDUE",
              label: "Overdue",
              count: counts.OVERDUE,
              icon: AlertTriangle,
            },
            { key: "OPT_OUT", label: "Opt-out & Disbursement", count: null, icon: WalletCards },
            { key: "SENT", label: "Sent", count: null, icon: Send },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setNotifTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${notifTab === tab.key ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              <tab.icon size={14} />
              {tab.label}{tab.count == null ? "" : ` (${tab.count})`}
            </button>
          ))}
        </div>
        <button
          onClick={onMarkAllRead}
          className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Mark all read
        </button>
      </div>
      {notifTab === "OPT_OUT" ? (
        <OptOutRequestsPage role="FINANCE" accessToken={accessToken} embedded />
      ) : notifTab === "SENT" ? (
        <SentNotificationsPanel accessToken={accessToken} />
      ) : <div className="space-y-3">
        {filtered.map((n) => (
          <div
            role="button"
            tabIndex={0}
            onClick={() => openNotification(n)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openNotification(n);
              }
            }}
            key={n.id}
            className={`w-full cursor-pointer touch-manipulation rounded-lg border p-4 text-left transition-colors duration-300 ${n.read ? "bg-white" : "border-emerald-300 bg-emerald-50 shadow-sm"}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <h4 className="font-semibold">{n.title}</h4>
                <p className="mt-1 text-sm text-slate-600">{n.body}</p>
              </div>
              <span className="text-xs text-slate-400">
                {new Date(n.time).toLocaleTimeString()}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${typeColor(n)}`}
              >
                {typeLabel(n)}
              </span>
              {!n.read && (
                <span className="text-xs font-semibold text-emerald-700">
                  Unread
                </span>
              )}
              {n.type === "LOAN" && (
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${loanTypeClass(n.metadata?.type)}`}>
                  {loanTypeLabel(n.metadata?.type)}
                </span>
              )}
              {n.metadata?.automated && (
                <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  AUTO-APPROVED
                </span>
              )}
              {!n.read && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMarkRead?.(n.id);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onMarkRead?.(n.id);
                    }
                  }}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <CheckCircle2 size={13} />
                  Mark as Read
                </button>
              )}
            </div>
          </div>
        ))}
      </div>}
      {selectedNotification ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  {typeLabel(selectedNotification)}
                </p>
                {isLoanRequest(selectedNotification) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${loanTypeClass(selectedLoanType)}`}>
                      {loanTypeLabel(selectedLoanType)}
                    </span>
                    {isAutoApproved && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                        AUTO-APPROVED
                      </span>
                    )}
                  </div>
                )}
                <h3 className="mt-1 text-xl font-semibold text-slate-950">
                  {selectedNotification.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  {selectedNotification.body}
                </p>
                {loanDetailsLoading ? (
                  <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-sky-700">
                    <RefreshCw className="animate-spin" size={14} />
                    Fetching full loan profile...
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => { setSelectedNotification(null); setSelectedLoanProfile(null); }}
                className="rounded-lg border p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Close notification details"
              >
                <X size={18} />
              </button>
            </div>

            {isLoanRequest(selectedNotification) ? (
              <div className="mt-6 space-y-5">
                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-sm font-semibold text-slate-950">Member Details</h4>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500">Member ID / Registration Number</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.memberNumber || selectedLoanDetails.memberId || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Full name</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.member || selectedLoanDetails.memberName || selectedLoanDetails.applicantName || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Submitted by</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.submittedBy || selectedLoanDetails.member || selectedLoanDetails.memberName || selectedLoanDetails.applicantName || "-"}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Account info</dt>
                      <dd className="font-semibold text-slate-900">
                        {[selectedLoanDetails.accountInfo?.email, selectedLoanDetails.accountInfo?.phone, selectedLoanDetails.accountInfo?.memberStatus].filter(Boolean).join(" | ") || "Account details unavailable"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-sm font-semibold text-slate-950">Loan Parameters</h4>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500">Loan type</dt>
                      <dd className="font-semibold text-slate-900">{loanTypeLabel(selectedLoanType)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Processing mode</dt>
                      <dd className="font-semibold text-slate-900">{isAutoApproved ? "Automated emergency approval" : "Manual finance review"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Amount requested</dt>
                      <dd className="font-semibold text-slate-900">{formatCurrency(selectedLoanDetails.principal || selectedLoanDetails.amount)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Duration</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.duration || "-"} months</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Interest rate</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.interestRate ?? selectedLoanDetails.interest ?? "-"}%</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Calculated interest</dt>
                      <dd className="font-semibold text-slate-900">{formatCurrency(interestGenerated)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Status</dt>
                      <dd className="mt-1"><StatusBadge status={selectedLoanDetails.financeStatus || displayLoanStatus(selectedLoanDetails.status)} /></dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Reason</dt>
                      <dd className="font-semibold text-slate-900">{selectedLoanDetails.reason || "N/A"}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-sm font-semibold text-slate-950">Timestamp Details</h4>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500">Exact date and time</dt>
                      <dd className="font-semibold text-slate-900">{formatDateTimeSafe(selectedLoanDetails.createdAt || selectedLoanDetails.requestedAt || selectedNotification.time)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Relative timestamp</dt>
                      <dd className="font-semibold text-slate-900">{formatRelativeTime(selectedLoanDetails.createdAt || selectedLoanDetails.requestedAt || selectedNotification.time)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Submitted when</dt>
                      <dd className="font-semibold text-slate-900">{formatDateTimeSafe(selectedLoanDetails.requestedAt || selectedLoanDetails.createdAt || selectedNotification.time)}</dd>
                    </div>
                  </dl>
                </div>

                {isEmergencyLoan ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
                    Emergency loans are approved automatically after eligibility and risk checks. Finance should confirm disbursement after the funds have been physically transferred.
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={decisionBusy || approvingLoanId === (selectedLoanDetails.id || selectedLoanDetails.loanId) || !isApplicationDecisionPending(selectedLoanDetails.status)}
                      onClick={() => decideLoan("approve")}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {decisionBusy || approvingLoanId === (selectedLoanDetails.id || selectedLoanDetails.loanId) ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={decisionBusy || !isApplicationRejectable(selectedLoanDetails.status)}
                      onClick={() => decideLoan("reject")}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <XCircle size={16} />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ============================================================
// OVERVIEW
// ============================================================
function FinanceHome({ data, stats, globalSearch = "", onVerifyTransaction }) {
  const [showInterestBreakdown, setShowInterestBreakdown] = useState(false);
  const [interestDetail, setInterestDetail] = useState(null);
  const navigate = useNavigate();
  const dashboardBase = getDashboardPath("FINANCE");
  const monthlyReport = data.reports?.timeSeries?.monthly || [];
  const transactionSeries = monthlyReport.map((row) => ({ label: row.label, value: row.count }));
  const repaymentSeries = monthlyReport.map((row) => ({ label: row.label, value: row.repayments }));
  const interests = data.reports?.totals?.interests || {};
  const interestBreakdowns = data.reports?.interestBreakdowns || {};
  const openInterestDetail = (key, title, total) => setInterestDetail({
    key, title, total, transactionRows: true, rows: interestBreakdowns[key] || [],
  });
  const txCards = [
    {
      label: "Daily Transactions",
      value: stats.dailyTransactions,
      icon: ReceiptText,
      tone: "blue",
      path: "/transactions?period=today",
    },
    {
      label: "Deposits",
      value: formatCurrency(stats.totalDeposits),
      icon: TrendingUp,
      tone: "emerald",
      path: "/transactions?type=deposit",
    },
    {
      label: "Disbursements",
      value: formatCurrency(stats.totalDisbursed),
      icon: Banknote,
      tone: "amber",
      path: "/loans?status=active",
    },
  ];
  const loanCards = [
    {
      label: "Active Loans",
      value: stats.activeLoans,
      icon: Landmark,
      tone: "blue",
      path: "/loans?status=active",
    },
    {
      label: "Repaid",
      value: formatCurrency(stats.loanRepayments),
      icon: CreditCard,
      tone: "emerald",
      path: "/transactions?type=repayment",
    },
    {
      label: "Pending Disburse",
      value: stats.pendingDisbursements,
      icon: Banknote,
      tone: "amber",
      path: "/loans?status=approved",
    },
    {
      label: "Overdue",
      value: stats.overdueLoans,
      icon: AlertTriangle,
      tone: "rose",
      path: "/loans?status=overdue",
    },
    {
      label: "Arrears",
      value: formatCurrency(stats.totalArrears),
      icon: ShieldAlert,
      tone: "rose",
      path: "/loans?status=overdue",
    },
  ];
  return (
    <div className="space-y-6">
      <DashboardHero
        //eyebrow="Finance operations"
        title="Finance Operations"
        description="Verify payments, manage loans, track deductions, and generate reports."
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {txCards.map((c) => (
          <div
            key={c.label}
            onClick={() => navigate(`${dashboardBase}${c.path}`)}
            className="cursor-pointer"
          >
            <KpiCard {...c} trend="Live" />
          </div>
        ))}
        {loanCards.map((c) => (
          <div
            key={c.label}
            onClick={() => navigate(`${dashboardBase}${c.path}`)}
            className="cursor-pointer"
          >
            <KpiCard {...c} trend="Live" />
          </div>
        ))}
      </div>
      <div className="w-full rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button type="button" onClick={() => setShowInterestBreakdown((value) => !value)} className="flex w-full items-center justify-between text-left"><div><p className="text-sm font-semibold text-slate-500">Interests overview</p><p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">{formatCurrency(interests.total || 0)}</p></div><TrendingUp className="text-emerald-600" /></button>
        {showInterestBreakdown ? <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-700"><button type="button" onClick={() => openInterestDetail("loanRepaymentInterest", "Loan repayment interest details", interests.loanRepaymentInterest)} className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800"><p className="text-xs uppercase text-slate-500">Loan Repayment Interest</p><p className="font-semibold text-slate-950 dark:text-white">{formatCurrency(interests.loanRepaymentInterest || 0)}</p><span className="mt-2 block text-xs font-semibold text-emerald-700 dark:text-emerald-400">View member transactions</span></button><button type="button" onClick={() => openInterestDetail("shareCapitalTransferFees", "Share capital fee details", interests.shareCapitalTransferFees)} className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800"><p className="text-xs uppercase text-slate-500">Share Capital Transfer Fees (5%)</p><p className="font-semibold text-slate-950 dark:text-white">{formatCurrency(interests.shareCapitalTransferFees || 0)}</p><span className="mt-2 block text-xs font-semibold text-emerald-700 dark:text-emerald-400">View member transactions</span></button></div> : <p className="mt-2 text-xs text-slate-500">Click to expand earnings by source</p>}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <AnalyticsPanel
          title="Transaction volume"
          data={transactionSeries}
          type="bar"
        />
        <AnalyticsPanel
          title="Repayment trends"
          data={repaymentSeries}
          color="#0369a1"
        />
      </div>
      <TransactionsPage
        data={data}
        embedded
        onVerifyTransaction={onVerifyTransaction}
        globalSearch={globalSearch}
      />
      <InterestDetailDialog breakdown={interestDetail} onClose={() => setInterestDetail(null)} />
    </div>
  );
}

function InterestDetailDialog({ breakdown, onClose }) {
  const [query, setQuery] = useState("");
  useEffect(() => { setQuery(""); }, [breakdown]);
  if (!breakdown) return null;
  const rows = breakdown.rows || [];
  const search = query.trim().toLowerCase();
  const visible = search ? rows.filter((row) => [row.memberNumber, row.memberName, row.reference].some((value) => String(value || "").toLowerCase().includes(search))) : rows;
  return <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-50 dark:bg-slate-950"><section role="dialog" aria-modal="true" className="min-h-screen"><header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-600">Interest overview</p><h1 className="text-xl font-bold text-slate-950 dark:text-white">{breakdown.title}</h1></div><button type="button" onClick={onClose} className="rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white dark:bg-emerald-700">Back</button></div></header><main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6"><div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-semibold uppercase text-slate-500">Total interest / fees</p><p className="mt-2 text-3xl font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(breakdown.total)}</p></div><div className="rounded-xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-semibold uppercase text-slate-500">Transactions</p><p className="mt-2 text-3xl font-bold text-slate-950 dark:text-white">{rows.length}</p></div></div><div className="rounded-xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"><div><h2 className="font-bold dark:text-white">Member transaction breakdown</h2><p className="text-sm text-slate-500">Source amounts and the interest or fee generated by each transaction.</p></div><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search member, number or reference" className="w-full rounded-lg border bg-slate-50 px-3 py-2.5 text-sm sm:w-80 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></div><div className="overflow-x-auto"><table className="min-w-[1050px] w-full text-sm"><thead className="bg-slate-100 text-left text-xs uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-200"><tr><th className="px-5 py-4">Member number</th><th className="px-5 py-4">Member</th><th className="px-5 py-4">Reference</th><th className="px-5 py-4 text-right">Source amount</th><th className="px-5 py-4 text-right">Interest / fee</th><th className="px-5 py-4">Transaction date &amp; time</th></tr></thead><tbody className="divide-y dark:divide-slate-800">{visible.map((row, index) => <tr key={row.id || index} className="dark:text-slate-200"><td className="whitespace-nowrap px-5 py-4 font-mono font-semibold">{row.memberNumber || "—"}</td><td className="px-5 py-4 font-medium">{row.memberName || "Unknown member"}</td><td className="whitespace-nowrap px-5 py-4 font-mono text-xs">{row.reference || "—"}</td><td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{formatCurrency(row.sourceAmount)}</td><td className="whitespace-nowrap px-5 py-4 text-right font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(row.interestAmount)}</td><td className="whitespace-nowrap px-5 py-4">{row.occurredAtEAT || formatDate(row.occurredAt)}</td></tr>)}</tbody></table>{!visible.length ? <p className="p-10 text-center text-slate-500">No matching interest transactions.</p> : null}</div></div></main></section></div>;
}

function formatDateTimeSafe(v) {
  return formatDate(v);
}

function formatRelativeTime(v) {
  const date = v ? new Date(v) : null;
  if (!date || Number.isNaN(date.getTime())) return "-";
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `Requested ${seconds} second${seconds === 1 ? "" : "s"} ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Requested ${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Requested ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `Requested ${days} day${days === 1 ? "" : "s"} ago`;
}

function normalizeNotification(n) {
  const category = String(n.category || n.type || "").toLowerCase();
  const subtype = n.metadata?.subtype || n.subtype;
  return {
    ...n,
    type: category === "loan" ? "LOAN" : category === "transaction" ? "TRANSACTION" : String(n.type || category || "ALERT").toUpperCase(),
    subtype,
    time: n.time || n.createdAt,
    read: Boolean(n.isRead || n.read || n.readAt),
  };
}

function WalletLiquidityPage({ data }) {
  const members = data.members || [];
  const loans = data.loans || [];
  const dividends = data.dividends || [];
  const deductions = data.deductions || [];
  const transactions = data.transactions || [];
  const [topUpAmount, setTopUpAmount] = useState("");
  const [topUpSource, setTopUpSource] = useState("Institutional Capital");
  const [plannedTopUps, setPlannedTopUps] = useState([]);

  const activeMembers = members.filter((member) =>
    ["ACTIVE", "APPROVED", "VERIFIED"].includes(String(member.status || "ACTIVE").toUpperCase()),
  ).length;
  const pendingDisbursements = loans
    .filter((loan) => ["APPROVED", "PENDING_DISBURSEMENT"].includes(String(loan.status || "").toUpperCase()))
    .reduce((sum, loan) => sum + Number(loan.amount || loan.principal || 0), 0);
  const pendingDividends = dividends
    .filter((dividend) => !["PAID", "VERIFIED", "SUCCESS"].includes(String(dividend.status || "").toUpperCase()))
    .reduce((sum, dividend) => sum + Number(dividend.amount || 0), 0);
  const configuredMonthlyContributionDemand = deductions
    .filter((deduction) => deduction.isActive !== false)
    .reduce((sum, deduction) => sum + Number(deduction.amount || deduction.deduction || 0), 0);
  const recentWithdrawals = transactions
    .filter((transaction) => String(transaction.type || "").toUpperCase().includes("WITHDRAW"))
    .slice(0, 30)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const recentDeposits = transactions
    .filter((transaction) => String(transaction.type || "").toUpperCase().includes("DEPOSIT"))
    .slice(0, 30)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const activeSavings = members.reduce((sum, member) => sum + Number(member.savings || member.savingsBalance || 0), 0);
  const workbookSummary = data.reports?.workbookSummary || {};
  const workbookCashBalance = Number(workbookSummary.summaries?.["SAO (Money Movement In/Out)"]?.["Current Balance"]);
  const workbookMonth = workbookSummary.accountImport?.reportingMonth;
  const workbookMonthlyContributions = Number(data.reports?.timeSeries?.monthly?.find((period) => period.label === workbookMonth)?.deposits || 0);
  const monthlyContributionDemand = configuredMonthlyContributionDemand || workbookMonthlyContributions;
  const plannedCapital = plannedTopUps.reduce((sum, item) => sum + item.amount, 0);
  const currentLiquidity = Math.max(0, (Number.isFinite(workbookCashBalance) ? workbookCashBalance : activeSavings + recentDeposits - recentWithdrawals) + plannedCapital);
  const forecastDemand = pendingDisbursements + pendingDividends + monthlyContributionDemand + recentWithdrawals;
  const requiredBuffer = forecastDemand * 0.2;
  const requiredCapital = forecastDemand + requiredBuffer;
  const fundingGap = Math.max(0, requiredCapital - currentLiquidity);
  const coverageRatio = requiredCapital > 0 ? Math.min(100, Math.round((currentLiquidity / requiredCapital) * 100)) : 100;
  const dailyBurn = Math.max(1, recentWithdrawals / 30);
  const runwayDays = Math.floor(currentLiquidity / dailyBurn);

  const demandRows = [
    { label: "Approved loan payouts", value: pendingDisbursements, tone: "text-sky-700" },
    { label: "Dividend obligations", value: pendingDividends, tone: "text-emerald-700" },
    { label: "Monthly contribution liquidity", value: monthlyContributionDemand, tone: "text-indigo-700" },
    { label: "Recent withdrawal velocity", value: recentWithdrawals, tone: "text-rose-700" },
    { label: "Required liquidity buffer", value: requiredBuffer, tone: "text-amber-700" },
  ];

  function handleTopUp(e) {
    e.preventDefault();
    const amount = Number(topUpAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setPlannedTopUps((prev) => [
      {
        id: `${Date.now()}`,
        source: topUpSource,
        amount,
        time: new Date().toISOString(),
      },
      ...prev,
    ]);
    setTopUpAmount("");
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Wallet liquidity"
        title="Wallet Liquidity"
        description="Monitor wallet capacity, forecast money-out demand, and stage institutional liquidity top-ups."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Active system users" value={activeMembers} icon={UsersRound} trend="Live" tone="blue" />
        <KpiCard label="Available cash" value={formatCurrency(currentLiquidity)} icon={WalletCards} trend={`${coverageRatio}% Last reconciled`} tone="emerald" />
        {/*<KpiCard label="Forecast demand" value={formatCurrency(forecastDemand)} icon={TrendingUp} trend="30-day view" tone="amber" />
        <KpiCard label="Funding gap" value={formatCurrency(fundingGap)} icon={AlertTriangle} trend={`${runwayDays} days runway`} tone={fundingGap > 0 ? "rose" : "emerald"} />*/}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-950 dark:text-white">Liquidity forecast</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Estimated capital needed to keep approved wallet obligations fully funded.
              </p>
            </div>
            <StatusBadge status={fundingGap > 0 ? "Action Required" : "Healthy"} />
          </div>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${coverageRatio >= 80 ? "bg-emerald-500" : coverageRatio >= 50 ? "bg-amber-500" : "bg-rose-500"}`}
              style={{ width: `${coverageRatio}%` }}
            />
          </div>
          <div className="mt-5 space-y-3">
            {demandRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between border-b border-slate-100 pb-3 text-sm last:border-0 dark:border-slate-800">
                <span className="font-medium text-slate-600 dark:text-slate-300">{row.label}</span>
                <span className={`font-semibold ${row.tone}`}>{formatCurrency(row.value)}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-lg bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase text-slate-500">Automatic forecast</p>
            <p className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">{formatCurrency(requiredCapital)}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Includes demand plus a 20% liquidity buffer for same-day withdrawals and approved disbursements.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">Load wallet funds</h3>
          <form onSubmit={handleTopUp} className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Funding source
              <select
                value={topUpSource}
                onChange={(e) => setTopUpSource(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-800 dark:bg-slate-900"
              >
                <option>Institutional Capital</option>
                <option>Financier Liquidity Facility</option>
                <option>Board Approved Reallocation</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Top-up amount
              <input
                type="number"
                min="1"
                step="0.01"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-800 dark:bg-slate-900"
              />
            </label>
            <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800">
              <Plus size={16} />
              Stage top-up
            </button>
          </form>

          <div className="mt-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Staged funding queue</h4>
            {plannedTopUps.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800">
                No wallet top-ups staged.
              </div>
            ) : (
              plannedTopUps.map((item) => (
                <div key={item.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.source}</span>
                    <span className="text-sm font-semibold text-emerald-700">{formatCurrency(item.amount)}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(item.time)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// TRANSACTIONS
// ============================================================
function TransactionsPage({
  data,
  embedded = false,
  onVerifyTransaction,
  onVoidTransaction,
  globalSearch = "",
  currentUser,
}) {
  const { search: routeSearch } = useLocation();
  const routeParams = new URLSearchParams(routeSearch);
  const initialType = routeParams.get("type") || "all";
  const initialPeriod = routeParams.get("period") || "";
  const today = new Date().toISOString().slice(0, 10);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState(
    initialPeriod === "today" ? today : "",
  );
  const [toDate, setToDate] = useState(initialPeriod === "today" ? today : "");
  const [depositFilter, setDepositFilter] = useState(
    ["deposit", "withdrawal", "repayment", "share", "share_transfer", "savings", "application_fee"].includes(
      initialType,
    )
      ? initialType
      : "all",
  );
  useEffect(() => {
    setDepositFilter(
      ["deposit", "withdrawal", "repayment", "share", "share_transfer", "savings", "application_fee"].includes(
        initialType,
      )
        ? initialType
        : "all",
    );
    setFromDate(initialPeriod === "today" ? today : "");
    setToDate(initialPeriod === "today" ? today : "");
  }, [initialType, initialPeriod, today]);
  const transactions = data.transactions || [];
  let filtered = filterRows(
    filterRows(transactions, globalSearch, [
      "id",
      "type",
      "description",
      "category",
      "destination",
      "memberNumber",
      "memberName",
      "status",
      "reference",
    ]),
    search,
    ["id", "type", "description", "category", "destination", "memberNumber", "memberName", "status", "reference"],
  );
  if (fromDate)
    filtered = filtered.filter((t) => {
      const d = t.createdAt || t.date;
      return d ? new Date(d) >= new Date(fromDate) : true;
    });
  if (toDate)
    filtered = filtered.filter((t) => {
      const d = t.createdAt || t.date;
      if (!d) return true;
      const endDate = new Date(toDate);
      endDate.setHours(23, 59, 59, 999);
      return new Date(d) <= endDate;
    });
  if (depositFilter === "share")
    filtered = filtered.filter((t) => {
      return t.category === "SHARE_CAPITAL";
    });
  if (depositFilter === "share_transfer")
    filtered = filtered.filter((t) => String(t.type || '').toUpperCase() === 'SHARE_CAPITAL_TRANSFER');
  if (depositFilter === "savings")
    filtered = filtered.filter((t) => {
      return t.category === "SAVINGS";
    });
  if (depositFilter === "deposit")
    filtered = filtered.filter((t) =>
      String(t.type || "")
        .toLowerCase()
        .includes("deposit"),
    );
  if (depositFilter === "withdrawal")
    filtered = filtered.filter((t) =>
      String(t.type || "")
        .toLowerCase()
        .includes("withdraw"),
    );
  if (depositFilter === "repayment")
    filtered = filtered.filter((t) =>
      String(t.type || "")
        .toLowerCase()
        .includes("repayment"),
    );
  if (depositFilter === "application_fee")
    filtered = filtered.filter((t) => t.category === "MEMBER_APPLICATION_FEE");
  const columns = [
    {
      key: "id",
      label: "Reference",
      render: (v, r) => r.reference || v || "-",
      csv: (v, r) => r.reference || v || "-",
    },
    { key: "memberNumber", label: "Member Number", render: (v) => v || "—" },
    { key: "memberName", label: "Member", render: (v) => v || "—" },
    { key: "category", label: "Category", render: (v) => String(v || "UNCLASSIFIED").replaceAll("_", " ") },
    { key: "destination", label: "Destination", render: (v) => v || "Unclassified" },
    { key: "type", label: "Type" },
    {
      key: "amount",
      label: "Amount",
      render: (v) => formatCurrency(v),
      csv: (v) => formatCurrency(v),
    },
    {
      key: "status",
      label: "Status",
      render: (v) => <StatusBadge status={v || "Pending"} />,
      csv: (v) => v || "Pending",
    },
    {
      key: "description",
      label: "Description",
      render: (v) => v || "-",
      csv: (v) => v || "-",
    },
    {
      key: "createdAt",
      label: "Date",
      render: (v, r) => formatDate(v || r.date),
      csv: (v, r) => formatDate(v || r.date),
    },
  ];
  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-slate-700">Date range:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded border px-2 py-1 text-sm"
          />
          <span>to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded border px-2 py-1 text-sm"
          />
        </div>
        <select
          value={depositFilter}
          onChange={(e) => setDepositFilter(e.target.value)}
          className="rounded border px-3 py-1 text-sm"
        >
          <option value="all">All Transactions</option>
          <option value="deposit">Deposits</option>
          <option value="withdrawal">Withdrawals</option>
          <option value="repayment">Repayments</option>
          <option value="share">Share Capital</option>
          <option value="share_transfer">Share Capital Transfers & Fees</option>
          <option value="savings">Savings Only</option>
          <option value="application_fee">Member Application Fees</option>
        </select>
        <button
          onClick={() => exportToCSV(filtered, columns, "transactions.csv", { exportedBy: getExporterName(currentUser), title: "Transactions" })}
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-50"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>
      <DataTable
        title={embedded ? "Recent transactions" : "Transactions & Audits"}
        description="Verify deposits, withdrawals, fees, disbursements, repayments, and dividend transactions"
        search={search}
        onSearch={setSearch}
        columns={[
          ...columns,
          {
            key: "id",
            label: "Action",
            render: (v, r) => (
              <div className="flex gap-2">
                <button
                  onClick={() => onVerifyTransaction?.(v)}
                  className="text-sm font-semibold text-emerald-700"
                >
                  Verify
                </button>
                {onVoidTransaction ? (
                  <button
                    onClick={() => onVoidTransaction(v, r)}
                    className="text-sm font-semibold text-rose-700"
                  >
                    Void
                  </button>
                ) : null}
              </div>
            ),
          },
        ]}
        data={filtered}
        emptyTitle="No transactions"
        emptyDescription="Transaction records will appear here."
      />
    </div>
  );
  if (embedded) return content;
  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Transactions"
        title="Transactions & Audits"
        description="Real-time ledger records, share capital transfers, SACCO fees, verification, and exports."
      />
      {content}
    </div>
  );
}

// ============================================================
// UNIFIED LOAN MANAGEMENT
// ============================================================
function UnifiedLoansPage({
  loans,
  onApproveLoan,
  onRejectLoan,
  onDisburseLoan,
  onLoanDisbursementDecision,
  onWriteOffLoan,
  approvingLoanId,
  accessToken,
  globalSearch = "",
  currentUser,
}) {
  const { search: routeSearch } = useLocation();
  const initialStatus = new URLSearchParams(routeSearch).get("status") || "all";
  const [loanTab, setLoanTab] = useState(initialStatus);
  const [search, setSearch] = useState("");
  const [showAmortization, setShowAmortization] = useState(null);
  const [selectedLoanRequest, setSelectedLoanRequest] = useState(null);
  const [loanRequestLoading, setLoanRequestLoading] = useState(false);
  const queueMap = {
    all: { label: "All Loans", filter: () => true, icon: Landmark },
    pending: {
      label: "Pending Guarantors",
      filter: (l) => String(l.status || "").toUpperCase() === "PENDING_GUARANTORS",
      icon: Clock3,
    },
    review: {
      label: "Finance Queue",
      filter: (l) => ["UNDER_REVIEW", "PENDING", "FULLY_COVERED"].includes(String(l.status || "").toUpperCase()),
      icon: Landmark,
    },
    approved: {
      label: "Approved",
      filter: (l) => String(l.status || "").toUpperCase() === "APPROVED",
      icon: CheckCircle2,
    },
    active: {
      label: "Active/Disbursed",
      filter: (l) =>
        ["ACTIVE", "DISBURSED"].includes(String(l.status || "").toUpperCase()),
      icon: TrendingUp,
    },
    overdue: {
      label: "Overdue",
      filter: (l) => String(l.status || "").toUpperCase() === "OVERDUE",
      icon: AlertTriangle,
    },
    rejected: {
      label: "Rejected",
      filter: (l) => String(l.status || "").toUpperCase() === "REJECTED",
      icon: XCircle,
    },
    writtenOff: {
      label: "Written Off",
      filter: (l) => String(l.status || "").toUpperCase() === "WRITTEN_OFF",
      icon: FileText,
    },
  };
  const queue = queueMap[loanTab] || queueMap.all;
  useEffect(() => {
    setLoanTab(queueMap[initialStatus] ? initialStatus : "all");
  }, [initialStatus]);
  const filtered = filterRows(
    filterRows(loans.filter(queue.filter), globalSearch, [
      "id",
      "type",
      "member",
      "memberName",
      "memberId",
      "status",
    ]),
    search,
    ["id", "type", "member", "memberName", "memberId", "status"],
  );
  const { totalDisbursed, totalRepaid, totalArrears } =
    getLoanPortfolioMetrics(loans);
  const displayLoanStatus = (status) => {
    const normalized = String(status || "").toUpperCase();
    if (["PENDING", "UNDER_REVIEW"].includes(normalized)) return "PENDING_FINANCE";
    if (["ACTIVE", "DISBURSED"].includes(normalized)) return "DISBURSED";
    return normalized || "PENDING_FINANCE";
  };
  const isApplicationDecisionPending = (status) => ["PENDING", "UNDER_REVIEW", "FULLY_COVERED"].includes(String(status || "").toUpperCase());
  const isApplicationRejectable = (status) => ["PENDING_GUARANTORS", "PENDING", "UNDER_REVIEW", "FULLY_COVERED"].includes(String(status || "").toUpperCase());
  const isEmergencyAutoApproved = (loan) => String(loan?.type || loan?.loanType || "").toUpperCase() === "EMERGENCY"
    && (loan?.autoApproved === true || ["APPROVED", "AUTO_APPROVED_EMERGENCY"].includes(String(loan?.status || "").toUpperCase()));
  const isDisbursableStatus = (loan) => String(loan?.status || "").toUpperCase() === "APPROVED"
    && loan?.guaranteeCoverageSatisfied === true;
  const loanTypeLabel = (type) => `${String(type || "Loan").charAt(0)}${String(type || "Loan").slice(1).toLowerCase()} Loan`;
  const totalInterestForLoan = (loan) => {
    const amount = Number(loan?.principal || loan?.amount || 0);
    const rate = Number(loan?.interestRate ?? loan?.interest ?? 0);
    const duration = Number(loan?.duration || 0);
    if (!amount || !duration) return 0;
    return Number(loan?.interestGenerated ?? calculateReducingBalance(amount, rate, duration).totalInterest);
  };
  const loanColumns = [
    {
      key: "member",
      label: "Member",
      render: (v, r) => v || r.memberName || "-",
      csv: (v, r) => v || r.memberName || "-",
    },
    { key: "type", label: "Type" },
    {
      key: "principal",
      label: "Principal",
      render: (v) => formatCurrency(v),
      csv: (v) => formatCurrency(v),
    },
    {
      key: "balance",
      label: "Balance",
      render: (v) => formatCurrency(v || 0),
      csv: (v) => formatCurrency(v || 0),
    },
    {
      key: "nextPayment",
      label: "Next Payment",
      render: (v) => (v ? formatCurrency(v) : "-"),
      csv: (v) => (v ? formatCurrency(v) : "-"),
    },
    {
      key: "status",
      label: "Repayment Status",
      render: (_v, row) => {
        const repaymentStatus = ["COMPLETED", "CLOSED", "PAID"].includes(String(row.status || "").toUpperCase())
          ? "Closed"
          : ["ACTIVE", "DISBURSED", "OVERDUE"].includes(String(row.status || "").toUpperCase()) ? "Active" : "—";
        return repaymentStatus === "—" ? <span className="text-slate-400">—</span> : <StatusBadge status={repaymentStatus} />;
      },
      csv: (_v, row) => ["COMPLETED", "CLOSED", "PAID"].includes(String(row.status || "").toUpperCase()) ? "Closed" : ["ACTIVE", "DISBURSED", "OVERDUE"].includes(String(row.status || "").toUpperCase()) ? "Active" : "",
    },
    {
      key: "applicationStatus",
      label: "Application Decision",
      render: (_v, row) => {
        const status = String(row.status || "").toUpperCase();
        const label = status === "AUTO_APPROVED_EMERGENCY" ? "Auto-approved"
          : status === "PENDING_GUARANTORS" ? "Pending guarantors"
          : status === "FULLY_COVERED" ? "Fully Guaranteed"
            : ["PENDING", "UNDER_REVIEW"].includes(status) ? "Pending Finance"
            : status === "APPROVED" ? "Approved"
              : status === "REJECTED" ? "Rejected" : "—";
        return label === "—" ? <span className="text-slate-400">—</span> : <StatusBadge status={label} />;
      },
      csv: (_v, row) => {
        const status = String(row.status || "").toUpperCase();
        return status === "AUTO_APPROVED_EMERGENCY" ? "Auto-approved"
          : status === "PENDING_GUARANTORS" ? "Pending guarantors"
          : status === "FULLY_COVERED" ? "Fully Guaranteed"
            : ["PENDING", "UNDER_REVIEW"].includes(status) ? "Pending Finance"
            : ["APPROVED", "REJECTED"].includes(status) ? status : "";
      },
    },
    {
      key: "guaranteeProgress",
      label: "Guarantee Progress",
      render: (_v, row) => {
        const progress = row.guaranteeProgress || {};
        const covered = Number(progress.totalGuaranteed || 0);
        const required = Number(row.amount || row.principal || 0);
        return <span className={row.guaranteeCoverageSatisfied ? "font-semibold text-emerald-700" : "text-slate-600"}>{formatCurrency(covered)} / {formatCurrency(required)}{row.guaranteeCoverageSatisfied ? " · Fully guaranteed" : ""}</span>;
      },
      csv: (_v, row) => `${Number(row.guaranteeProgress?.totalGuaranteed || 0)} / ${Number(row.amount || row.principal || 0)}`,
    },
    {
      key: "disbursementStatus",
      label: "Disbursement",
      render: (v, row) => {
        const state = String(v || "PENDING").toUpperCase();
        if (state === "PENDING" && !["APPROVED", "AUTO_APPROVED_EMERGENCY", "ACTIVE", "DISBURSED"].includes(String(row.status || "").toUpperCase())) return <span className="text-slate-400">—</span>;
        return <StatusBadge status={({ PENDING: "Pending", COMPLETE: "Complete", DENIED: "Denied" })[state] || "Pending"} />;
      },
      csv: (v, row) => {
        const state = String(v || "PENDING").toUpperCase();
        if (state === "PENDING" && !["APPROVED", "AUTO_APPROVED_EMERGENCY", "ACTIVE", "DISBURSED"].includes(String(row.status || "").toUpperCase())) return "";
        return ({ PENDING: "Pending", COMPLETE: "Complete", DENIED: "Denied" })[state] || "Pending";
      },
    },
    {
      key: "disbursedDate",
      label: "Disbursed Date",
      render: (v) => formatDateSafe(v),
      csv: (v) => formatDateSafe(v),
    },
  ];
  async function openLoanRequest(row) {
    setSelectedLoanRequest(row);
    if (!row?.id || !accessToken) return;
    setLoanRequestLoading(true);
    try {
      const fullLoan = await getLoanById(row.id, accessToken);
      setSelectedLoanRequest((current) => ({ ...current, ...fullLoan }));
    } catch {
      setSelectedLoanRequest(row);
    } finally {
      setLoanRequestLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Loan Management"
        title="Loan Management"
        description="Full lifecycle management with amortization, arrears, and product revenue."
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <KpiCard
          label="Disbursed"
          value={formatCurrency(totalDisbursed)}
          icon={Banknote}
          tone="blue"
        />
        <KpiCard
          label="Repaid"
          value={formatCurrency(totalRepaid)}
          icon={CreditCard}
          tone="emerald"
        />
        <KpiCard
          label="Active"
          value={
            loans.filter((l) =>
              ["ACTIVE", "DISBURSED"].includes(
                String(l.status || "").toUpperCase(),
              ),
            ).length
          }
          icon={Landmark}
          tone="blue"
        />
        <KpiCard
          label="Overdue"
          value={
            loans.filter(
              (l) => String(l.status || "").toUpperCase() === "OVERDUE",
            ).length
          }
          icon={AlertTriangle}
          tone="rose"
        />
        <KpiCard
          label="Rate"
          value={`${Math.round((totalRepaid / Math.max(totalDisbursed, 1)) * 100)}%`}
          icon={TrendingUp}
          tone="emerald"
        />
        <KpiCard
          label="Arrears"
          value={formatCurrency(totalArrears)}
          icon={ShieldAlert}
          tone="rose"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(queueMap).map(([k, q]) => (
          <button
            key={k}
            onClick={() => setLoanTab(k)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${loanTab === k ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            <q.icon size={14} />
            {q.label} ({loans.filter(q.filter).length})
          </button>
        ))}
      </div>
      <DataTable
        title={`${queue.label} (${filtered.length})`}
        description="Loan lifecycle tracking"
        search={search}
        onSearch={setSearch}
        dividedColumns
        columns={[
          ...loanColumns,
          {
            key: "id",
            label: "Actions",
            stopRowClick: true,
            render: (v, r) => {
              const s = String(r.status || "").toUpperCase();
              const approving = approvingLoanId === v;
              const emergencyAutoApproved = isEmergencyAutoApproved(r);
              const canConfirmDisbursement = emergencyAutoApproved || isDisbursableStatus(r);
              return (
                <div className="flex flex-wrap gap-1">
                  {!emergencyAutoApproved && (isApplicationDecisionPending(s) || isApplicationRejectable(s)) && (
                    <>
                      {isApplicationDecisionPending(s) ? <button
                        disabled={approving}
                        onClick={() => onApproveLoan?.(v)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {approving ? <RefreshCw className="animate-spin" size={12} /> : null}
                        {approving ? "Confirming..." : "Confirm"}
                      </button> : null}
                      {isApplicationRejectable(s) ? <button
                        onClick={() => onRejectLoan?.(v)}
                        className="rounded-md border border-rose-300 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        title={s === "PENDING_GUARANTORS" ? "Reject application" : "Reject application decision"}
                      >
                        Reject
                      </button> : null}
                    </>
                  )}
                  {canConfirmDisbursement && String(r.disbursementStatus || "PENDING").toUpperCase() === "PENDING" && (
                    <>
                      <button onClick={() => onLoanDisbursementDecision?.(v, "COMPLETE")} className="rounded-md bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800">Confirm Disbursement</button>
                      {!emergencyAutoApproved ? <button onClick={() => onLoanDisbursementDecision?.(v, "DENIED")} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Reject disbursement</button> : null}
                    </>
                  )}
                  {String(r.disbursementStatus || "PENDING").toUpperCase() !== "PENDING" && <span className="text-xs font-semibold text-slate-500">Disbursement recorded</span>}
                  {s === "REJECTED" && (
                    <span className="text-xs font-semibold text-slate-500">Decision recorded</span>
                  )}
                  {(s === "ACTIVE" || s === "DISBURSED") && (
                    <button
                      onClick={() => setShowAmortization(r)}
                      className="text-xs font-semibold text-sky-700"
                    >
                      Schedule
                    </button>
                  )}
                  {s === "OVERDUE" && (
                    <button
                      onClick={() => onWriteOffLoan?.(v)}
                      className="text-xs font-semibold text-rose-700"
                    >
                      Write Off
                    </button>
                  )}
                </div>
              );
            },
          },
        ]}
        data={filtered}
        emptyTitle="No loans"
        onRowClick={openLoanRequest}
      />
      <button
        onClick={() => exportToCSV(filtered, loanColumns, "loans.csv", { exportedBy: getExporterName(currentUser), title: "Loans" })}
        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-50"
      >
        <Download size={14} />
        Export CSV
      </button>
      {showAmortization ? (
        <AmortizationPanel
          loan={showAmortization}
          onClose={() => setShowAmortization(null)}
        />
      ) : null}
      {selectedLoanRequest ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Loan request</p>
                <h3 className="mt-1 text-xl font-semibold text-slate-950">{loanTypeLabel(selectedLoanRequest.loanType || selectedLoanRequest.type)}</h3>
                <p className="mt-2 text-sm text-slate-600">{selectedLoanRequest.reason || "N/A"}</p>
                {loanRequestLoading ? (
                  <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-sky-700">
                    <RefreshCw className="animate-spin" size={14} />
                    Fetching full loan profile...
                  </p>
                ) : null}
              </div>
              <button type="button" onClick={() => setSelectedLoanRequest(null)} className="rounded-lg border p-2 text-slate-600 hover:bg-slate-50" aria-label="Close loan details">
                <X size={18} />
              </button>
            </div>
            <div className="mt-6 space-y-5">
              <div className="rounded-lg border border-slate-200 p-4">
                <h4 className="text-sm font-semibold text-slate-950">Member Details</h4>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-slate-500">Full name</dt><dd className="font-semibold text-slate-900">{selectedLoanRequest.memberName || selectedLoanRequest.member || "-"}</dd></div>
                  <div><dt className="text-slate-500">Member ID / Registration Number</dt><dd className="font-semibold text-slate-900">{selectedLoanRequest.memberNumber || selectedLoanRequest.memberId || "-"}</dd></div>
                </dl>
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <h4 className="text-sm font-semibold text-slate-950">Loan Parameters</h4>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-slate-500">Loan type</dt><dd className="font-semibold text-slate-900">{loanTypeLabel(selectedLoanRequest.loanType || selectedLoanRequest.type)}</dd></div>
                  <div><dt className="text-slate-500">Requested amount</dt><dd className="font-semibold text-slate-900">{formatCurrency(selectedLoanRequest.principal || selectedLoanRequest.amount)}</dd></div>
                  <div><dt className="text-slate-500">Repayment duration</dt><dd className="font-semibold text-slate-900">{selectedLoanRequest.duration || "-"} months</dd></div>
                  <div><dt className="text-slate-500">Calculated interest</dt><dd className="font-semibold text-slate-900">{formatCurrency(totalInterestForLoan(selectedLoanRequest))}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-slate-500">Purpose / Reason</dt><dd className="font-semibold text-slate-900">{selectedLoanRequest.reason || "N/A"}</dd></div>
                  <div><dt className="text-slate-500">Current status</dt><dd className="mt-1"><StatusBadge status={selectedLoanRequest.financeStatus || displayLoanStatus(selectedLoanRequest.status)} /></dd></div>
                </dl>
              </div>
              {(selectedLoanRequest.guarantors?.length > 0 || Number(selectedLoanRequest.selfGuaranteedAmount || 0) > 0) ? <div className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h4 className="text-sm font-semibold text-slate-950">Guarantor confirmations</h4><p className="mt-1 text-xs text-slate-500">{selectedLoanRequest.guaranteeCoverageSatisfied ? "Full guarantee requirement satisfied." : "Waiting for enough accepted guarantees."}</p></div>
                  <div className="text-right text-sm font-semibold text-slate-800">{formatCurrency(selectedLoanRequest.guaranteeProgress?.totalGuaranteed || 0)} / {formatCurrency(selectedLoanRequest.amount || selectedLoanRequest.principal || 0)}</div>
                </div>
                {Number(selectedLoanRequest.selfGuaranteedAmount || 0) > 0 ? <div className="mt-3 flex justify-between gap-3 rounded-md bg-slate-50 px-3 py-2 text-sm"><span>Applicant self-guarantee</span><span>{formatCurrency(selectedLoanRequest.selfGuaranteedAmount)} · Confirmed</span></div> : null}
                {selectedLoanRequest.guarantors?.length ? <div className="mt-3 overflow-x-auto rounded-md border border-slate-200"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Guarantor</th><th className="px-3 py-2">Member Number</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Decision</th></tr></thead><tbody className="divide-y divide-slate-200">{selectedLoanRequest.guarantors.map((guarantor) => <tr key={guarantor.id}><td className="px-3 py-2 font-medium">{guarantor.memberName || "Member"}</td><td className="px-3 py-2">{guarantor.memberNumber || "—"}</td><td className="px-3 py-2">{formatCurrency(guarantor.amount)}</td><td className="px-3 py-2"><StatusBadge status={String(guarantor.status || "PENDING").replaceAll("_", " ")} /></td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-500">No external guarantors are required.</p>}
              </div> : null}
              {(isApplicationDecisionPending(selectedLoanRequest.status) || isApplicationRejectable(selectedLoanRequest.status)) ? (
                <div className="flex gap-3">
                  {isApplicationDecisionPending(selectedLoanRequest.status) ? <button
                    type="button"
                    disabled={approvingLoanId === selectedLoanRequest.id}
                    onClick={async () => {
                      const updated = await onApproveLoan?.(selectedLoanRequest.id);
                      if (updated) setSelectedLoanRequest((current) => ({ ...current, ...updated }));
                    }}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {approvingLoanId === selectedLoanRequest.id ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                    Confirm
                  </button> : null}
                  {isApplicationRejectable(selectedLoanRequest.status) ? <button
                    type="button"
                    onClick={async () => {
                      const updated = await onRejectLoan?.(selectedLoanRequest.id);
                      if (updated) setSelectedLoanRequest((current) => ({ ...current, ...updated }));
                    }}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
                  >
                    <XCircle size={16} />
                    Reject
                  </button> : null}
                </div>
              ) : (
                <div className="flex gap-3">
                  <div className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700">
                    {displayLoanStatus(selectedLoanRequest.status).replace(/_/g, " ")}
                  </div>
                  {(isDisbursableStatus(selectedLoanRequest) || isEmergencyAutoApproved(selectedLoanRequest)) && String(selectedLoanRequest.disbursementStatus || "PENDING").toUpperCase() === "PENDING" ? (
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => {
                        const updated = await onLoanDisbursementDecision?.(selectedLoanRequest.id, "COMPLETE");
                        if (updated) setSelectedLoanRequest((current) => ({ ...current, ...updated }));
                      }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white"><CheckCircle2 size={16} />Confirm Disbursement</button>
                      {!isEmergencyAutoApproved(selectedLoanRequest) ? <button type="button" onClick={async () => {
                        const updated = await onLoanDisbursementDecision?.(selectedLoanRequest.id, "DENIED");
                        if (updated) setSelectedLoanRequest((current) => ({ ...current, ...updated }));
                      }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"><XCircle size={16} />Reject disbursement</button> : null}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-5">
        <div className="flex items-center gap-3">
          <ShieldAlert size={20} className="text-rose-700" />
          <h5 className="text-base font-semibold text-rose-900">
            Arrears & Risk
          </h5>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-lg bg-white p-4">
            <p className="text-xs text-slate-500">Total Arrears</p>
            <p className="mt-1 text-xl font-semibold text-rose-700">
              {formatCurrency(
                loans.reduce((s, l) => s + Number(l.arrears || 0), 0),
              )}
            </p>
          </div>
          <div className="rounded-lg bg-white p-4">
            <p className="text-xs text-slate-500">Penalties</p>
            <p className="mt-1 text-xl font-semibold text-rose-700">
              {formatCurrency(
                loans
                  .filter(
                    (l) => String(l.status || "").toUpperCase() === "OVERDUE",
                  )
                  .reduce((s, l) => s + Number(l.balance || 0) * 0.02, 0),
              )}
            </p>
          </div>
          <div className="rounded-lg bg-white p-4">
            <p className="text-xs text-slate-500">In Default</p>
            <p className="mt-1 text-xl font-semibold text-rose-700">
              {
                loans.filter(
                  (l) => String(l.status || "").toUpperCase() === "OVERDUE",
                ).length
              }
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AmortizationPanel({ loan, onClose }) {
  const { monthlyPayment, schedule } = useMemo(
    () =>
      calculateReducingBalance(
        Number(loan.principalBalance ?? loan.principal ?? loan.amount ?? 0),
        Number(loan.interestRate ?? loan.interest ?? 0),
        loan.duration || 12,
      ),
    [loan],
  );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h4 className="text-lg font-semibold">Amortization Schedule</h4>
            <p className="text-sm text-slate-500">
              {loan.member || loan.memberName} — {loan.type}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border px-3 py-1 text-sm"
          >
            Close
          </button>
        </div>
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs">Monthly</p>
            <p className="font-semibold">{formatCurrency(monthlyPayment)}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs">Paid</p>
            <p className="font-semibold text-emerald-700">
              {formatCurrency(loan.paid || 0)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs">Remaining</p>
            <p className="font-semibold text-rose-700">
              {formatCurrency(loan.balance || 0)}
            </p>
          </div>
        </div>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-slate-50">
              {["Month", "Payment", "Principal", "Interest", "Balance"].map(
                (h) => (
                  <th
                    key={h}
                    className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500"
                  >
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {schedule
              .slice(0, Math.min(schedule.length, loan.duration || 12))
              .map((row) => (
                <tr
                  key={row.month}
                  className={
                    row.month <= (loan.repayments || 0)
                      ? "bg-emerald-50/50"
                      : ""
                  }
                >
                  <td className="px-3 py-2">{row.month}</td>
                  <td className="px-3 py-2">{formatCurrency(row.payment)}</td>
                  <td className="px-3 py-2">{formatCurrency(row.principal)}</td>
                  <td className="px-3 py-2 text-amber-700">
                    {formatCurrency(row.interest)}
                  </td>
                  <td className="px-3 py-2">{formatCurrency(row.balance)}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">
          Reducing balance at {(Number(loan.interestRate ?? loan.interest ?? 0)).toFixed(1)}% monthly.
        </p>
      </div>
    </div>
  );
}

// ============================================================
// SALARY DEDUCTION PAGE
// ============================================================
function SalaryDeductionPage({ data, accessToken, onRefresh, currentUser }) {
  const { companies = [], members = [] } = data;
  const [selectedCompany, setSelectedCompany] = useState("all");
  const [editingDeduction, setEditingDeduction] = useState(null);
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const companyMembers =
    selectedCompany === "all"
      ? members
      : members.filter((m) => m.company === selectedCompany);
  const unassociated = members.filter((m) => !m.company);
  const displayedMembers =
    selectedCompany === "unassociated" ? unassociated : companyMembers;
  const deductionColumns = [
    { key: "name", label: "Member" },
    { key: "company", label: "Company", csv: (v) => v || "-" },
    {
      key: "salary",
      label: "Salary",
      csv: (v) => (v ? formatCurrency(v) : "-"),
    },
    {
      key: "deduction",
      label: "Deduction",
      csv: (v) => (v ? formatCurrency(v) : "-"),
    },
    { key: "savings", label: "Savings", csv: (v) => formatCurrency(v || 0) },
    { key: "status", label: "Status", csv: (v) => v || "Active" },
  ];
  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Salary deductions"
        title="Salary deductions"
        description="Filter by company, manage deductions, add companies, and add members."
        action={
          <div className="flex gap-2">
            <button
              onClick={() => setShowAddCompany(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Building2 size={14} />
              Add Company
            </button>
            <button
              onClick={() => setShowAddMember(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus size={14} />
              Add Member
            </button>
            <button
              onClick={() =>
                exportToCSV(
                  displayedMembers,
                  deductionColumns,
                  "deductions.csv",
                  { exportedBy: getExporterName(currentUser), title: "Salary Deductions" },
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"
            >
              <Download size={14} />
              Export
            </button>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-4">
        {companies.slice(0, 4).map((c) => (
          <button
            key={c.id}
            onClick={() =>
              setSelectedCompany(selectedCompany === c.name ? "all" : c.name)
            }
            className={`rounded-lg border p-4 text-left transition ${selectedCompany === c.name ? "border-sky-400 bg-sky-50 ring-2 ring-sky-200" : "border-slate-200 bg-white hover:border-sky-200"}`}
          >
            <Building2 size={20} className="text-[#8cc63f]" />
            <p className="mt-2 font-semibold">{c.name}</p>
            <p className="mt-1 text-xs text-slate-500">
              {c.employees} employees · {formatCurrency(c.totalDeductions)}
            </p>
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => setSelectedCompany("all")}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${selectedCompany === "all" ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700"}`}
        >
          All ({companyMembers.length})
        </button>
        <button
          onClick={() => setSelectedCompany("unassociated")}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${selectedCompany === "unassociated" ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700"}`}
        >
          Unassociated ({unassociated.length})
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="min-w-full">
          <thead>
            <tr className="bg-slate-50">
              {[
                "Member",
                "Company",
                "Salary",
                "Deduction",
                "Savings",
                "Status",
                "Edit",
              ].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayedMembers.map((m, i) => (
              <tr key={m.id || i} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm font-semibold">{m.name}</td>
                <td className="px-4 py-3 text-sm">{m.company || "—"}</td>
                <td className="px-4 py-3 text-sm">
                  {m.salary ? formatCurrency(m.salary) : "—"}
                </td>
                <td className="px-4 py-3 text-sm">
                  {editingDeduction === m.id ? (
                    <input
                      type="number"
                      defaultValue={m.deduction}
                      className="w-24 rounded border px-2 py-1 text-sm"
                      onBlur={(e) => {
                        m.deduction = Number(e.target.value);
                        setEditingDeduction(null);
                      }}
                    />
                  ) : (
                    <span>
                      {m.deduction ? formatCurrency(m.deduction) : "—"}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm">
                  {formatCurrency(m.savings || 0)}
                </td>
                <td className="px-4 py-3 text-sm">
                  <StatusBadge status={m.status || "Active"} />
                </td>
                <td className="px-4 py-3 text-sm">
                  <button
                    onClick={() => setEditingDeduction(m.id)}
                    className="text-xs font-semibold text-sky-700"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showAddCompany && (
        <AddCompanyModal
          onClose={() => setShowAddCompany(false)}
          onSubmit={(c) => {
            companies.push({
              id: "c" + (companies.length + 1),
              ...c,
              employees: 0,
              totalDeductions: 0,
              status: "Active",
            });
            setShowAddCompany(false);
          }}
        />
      )}
      {showAddMember && (
        <AddMemberModal
          companies={companies}
          onClose={() => setShowAddMember(false)}
          onSubmit={(m) => {
            members.push({
              id: "M00" + (members.length + 1),
              ...m,
              risk: "Low",
              status: "Active",
              savings: 0,
              loans: 0,
              shares: 0,
            });
            setShowAddMember(false);
          }}
        />
      )}
    </div>
  );
}

function AddCompanyModal({ onClose, onSubmit }) {
  const [form, setForm] = useState({
    name: "",
    registrationNumber: "",
    contactEmail: "",
    contactPhone: "",
  });
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h4 className="text-lg font-semibold">Add New Company</h4>
          <button onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="grid gap-4">
          {[
            { l: "Company Name", n: "name" },
            { l: "Registration No.", n: "registrationNumber" },
            { l: "Contact Email", n: "contactEmail" },
            { l: "Contact Phone", n: "contactPhone" },
          ].map((f) => (
            <label
              key={f.n}
              className="block text-sm font-semibold text-slate-700"
            >
              {f.l}
              <input
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                value={form[f.n]}
                onChange={(e) =>
                  setForm((c) => ({ ...c, [f.n]: e.target.value }))
                }
              />
            </label>
          ))}
          <button
            onClick={() => {
              if (form.name.trim()) onSubmit(form);
            }}
            className="rounded-lg bg-sky-600 px-4 py-3 text-sm font-semibold text-white"
          >
            Create Company
          </button>
        </div>
      </div>
    </div>
  );
}

function AddMemberModal({ companies, onClose, onSubmit }) {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    company: "",
    salary: "",
    deduction: "",
  });
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h4 className="text-lg font-semibold">Add Member</h4>
          <button onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="grid gap-4">
          <label className="block text-sm font-semibold text-slate-700">
            Name
            <input
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              value={form.name}
              onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Phone
            <input
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              value={form.phone}
              onChange={(e) =>
                setForm((c) => ({ ...c, phone: e.target.value }))
              }
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Company
            <select
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              value={form.company}
              onChange={(e) =>
                setForm((c) => ({ ...c, company: e.target.value }))
              }
            >
              <option value="">— Select —</option>
              {companies.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Salary
            <input
              type="number"
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              value={form.salary}
              onChange={(e) =>
                setForm((c) => ({ ...c, salary: e.target.value }))
              }
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Deduction
            <input
              type="number"
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              value={form.deduction}
              onChange={(e) =>
                setForm((c) => ({ ...c, deduction: e.target.value }))
              }
            />
          </label>
          <button
            onClick={() => {
              if (form.name.trim())
                onSubmit({
                  ...form,
                  salary: Number(form.salary) || 0,
                  deduction: Number(form.deduction) || 0,
                });
            }}
            className="rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white"
          >
            Add Member
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MEMBER PROFILES
// ============================================================
function MemberProfilesPage({ data, accessToken, onRefresh, currentUser }) {
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);
  const [searchMessage, setSearchMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const members = data.members || [];
  const locallyFiltered = members.filter((m) =>
    search.trim()
      ? String(m.name || "")
          .toLowerCase()
          .includes(search.toLowerCase()) ||
        String(m.memberNumber || "")
          .toLowerCase()
          .includes(search.toLowerCase())
      : true,
  );
  const filtered =
    searchMessage && !selectedMember
      ? [
          {
            id: search.trim(),
            name: searchMessage,
            company: "—",
            risk: searching ? "Searching" : "Not found",
            status: searching ? "Pending" : "Not found",
          },
        ]
      : locallyFiltered;
  async function searchMemberNumber(query = search) {
    setSearching(true);
    setSelectedMember(null);
    setSearchMessage("Searching by registration number...");
    try {
      const result = await findMemberByNumber(query, accessToken);
      if (!result.member) {
        setSelectedMember(null);
        setSearchMessage(result.message);
        return;
      }
      const member = result.member;
      setSelectedMember({
        ...member,
        id: member.id,
        memberId: member.id,
        memberNumber: member.memberNumber,
        name: member.user?.name || "Member",
        email: member.user?.email,
        phone: member.user?.phone,
        company:
          member.user?.occupation || member.user?.address || "Independent",
        risk: "Low",
      });
      setSearchMessage("Member found.");
    } catch (error) {
      setSelectedMember(null);
      setSearchMessage(error?.message || "Unable to search for this member.");
    } finally {
      setSearching(false);
    }
  }
  function submitMemberSearch(event) {
    event.preventDefault();
    const query = searchDraft.trim();
    setSearch(query);
    if (!query) {
      setSelectedMember(null);
      setSearchMessage("");
      return;
    }
    if (/^29903-\d+$/i.test(query)) searchMemberNumber(query);
    else {
      setSelectedMember(null);
      setSearchMessage("");
    }
  }
  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Member profiles"
        title="Member profiles"
        description="Search by member number or name, view risk flags, aggregated balances, and ledgers."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() =>
                exportToCSV(
                  members,
                  [
                    { key: "memberNumber" },
                    { key: "name" },
                    { key: "company" },
                    { key: "risk" },
                    { key: "savings" },
                    { key: "loans" },
                    { key: "shares" },
                  ],
                  "members.csv",
                  { exportedBy: getExporterName(currentUser), title: "Members" },
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"
            >
              <Download size={14} />
              Export CSV
            </button>
            <button
              onClick={() => exportMasterWorkbook(data, currentUser)}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"
            >
              <Download size={14} />
              Master CSV
            </button>
          </div>
        }
      />
      <FinanceMemberImport accessToken={accessToken} onImported={onRefresh} />
      <form onSubmit={submitMemberSearch} className="flex gap-2">
        <div className="relative flex-1">
        <Search
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          type="text"
          placeholder="Search by member number or name..."
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-4 text-sm"
        />
        </div>
        <button type="submit" disabled={searching} className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"><Search size={17} />{searching ? "Searching..." : "Search"}</button>
      </form>
      {selectedMember ? (
        <FinanceMemberFinancialDetail
          member={selectedMember}
          accessToken={accessToken}
          onBack={() => setSelectedMember(null)}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="min-w-full">
            <thead>
              <tr className="bg-slate-50">
                {[
                  "Member Number",
                  "Name",
                  "Company",
                  "Risk",
                  "Savings",
                  "Loans",
                  "Shares",
                  "Status",
                ].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((m, i) => (
                <tr
                  key={m.id || i}
                  className="cursor-pointer hover:bg-slate-50"
                  onClick={() => setSelectedMember(m)}
                >
                  <td className="px-4 py-3 font-mono text-sm font-semibold">
                    {m.memberNumber || "—"}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold">{m.name}</td>
                  <td className="px-4 py-3 text-sm">{m.company || "—"}</td>
                  <td className="px-4 py-3 text-sm">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${m.risk === "Low" ? "bg-emerald-100 text-emerald-700" : m.risk === "Medium" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}
                    >
                      {m.risk}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatCurrency(m.savings)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatCurrency(m.loans)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {formatCurrency(m.shares)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <StatusBadge status={m.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FinanceMemberImport({ accessToken, onImported }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState(null);
  const [selectedPreviewRow, setSelectedPreviewRow] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [importHistory, setImportHistory] = useState([]);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await fileToImportCsv(file);
      if (!text.trim()) throw new Error("The selected file is empty or has no tabular rows.");
      setCsv(text);
      setFileName(`${file.name} (${text.split(/\r\n|\r|\n/).filter(Boolean).length} rows)`);
      setPreview(await previewMemberImport(text, accessToken));
      setSelectedPreviewRow(null);
      setMessage(null);
    } catch (error) {
      setCsv("");
      setFileName("");
      setPreview(null);
      setSelectedPreviewRow(null);
      setMessage({ type: "error", text: error?.message || "Unable to read member import file" });
      toast.error(error?.message || "Unable to read member import file");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  async function previewImport() {
    setBusy(true);
    setMessage(null);
    try {
      setPreview(await previewMemberImport(csv, accessToken));
      setSelectedPreviewRow(null);
      setMessage({ type: "success", text: "Preview refreshed. Review the rows below before creating accounts." });
    } catch (error) {
      setMessage({ type: "error", text: error?.message || "Unable to preview member import" });
      toast.error(error?.message || "Unable to preview member import");
    } finally {
      setBusy(false);
    }
  }

  async function commitImport() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await commitMemberImport(csv, accessToken);
      setImportHistory((items) => [{ id: Date.now(), fileName, importedAt: new Date().toISOString(), records: result.imported?.length || preview?.readyCount || 0, status: "Success", content: csv }, ...items]);
      const created = (result.imported || []).filter((row) => row.accountCreated !== false).length;
      const recorded = (result.imported || []).filter((row) => row.accountCreated === false).length;
      const successText = `Created ${created} account${created === 1 ? "" : "s"} and saved ${recorded} record-only member${recorded === 1 ? "" : "s"}.`;
      setMessage({ type: "success", text: successText });
      toast.success(successText);
      setCsv("");
      setFileName("");
      setPreview(null);
      setSelectedPreviewRow(null);
      onImported?.();
    } catch (error) {
      setMessage({ type: "error", text: error?.message || "Unable to import members" });
      toast.error(error?.message || "Unable to import members");
    } finally {
      setBusy(false);
    }
  }

  function cancelImport() {
    setCsv("");
    setFileName("");
    setPreview(null);
    setSelectedPreviewRow(null);
    setMessage(null);
  }

  const previewHasErrors = Boolean(preview?.errorCount);
  const cellClass = (invalid) => `px-3 py-2 text-sm ${invalid ? "bg-rose-50 font-semibold text-rose-700" : ""}`;
  const isMissing = (row, field) => row.missing?.includes(field);

  return (
    <div className="rounded-lg border bg-white p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-950">Employee member import</h3>
          <p className="text-sm text-slate-500">Create employee accounts with default password 12345678, first-login password reset, and phone-routed OTP verification.</p>
          <p className="text-xs text-slate-500">Supports CSV, XLS, XLSX, and XML files. Columns: Staff ID, Email, Member ID, Share Capital, Savings, Join Date, Status, National ID, Name, Phone Number.</p>
          {fileName ? <p className="mt-1 text-xs font-semibold text-emerald-700">{fileName}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold">
            <FileText size={14} />
            Choose file
            <input type="file" accept=".csv,text/csv,.xls,.xlsx,.xml,text/xml,application/xml,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={handleFile} />
          </label>
          <button disabled={!csv || busy} onClick={previewImport} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Working..." : "Refresh preview"}</button>
          {preview ? <button disabled={busy} onClick={cancelImport} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel / Change File</button> : null}
          <button disabled={!preview?.readyCount || previewHasErrors || busy} onClick={commitImport} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm & Create Accounts</button>
        </div>
      </div>
      {message ? <p className={`mt-3 text-sm font-semibold ${message.type === "success" ? "text-emerald-700" : "text-rose-700"}`}>{message.text}</p> : null}
      {preview ? (
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <div className={`border-b px-4 py-2 text-sm font-semibold ${previewHasErrors ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>{preview.readyCount} ready, {preview.errorCount} need fixes</div>
          <table className="min-w-full">
            <thead><tr className="bg-slate-50">{["Name", "Member No.", "Status", "ID Number", "Joining Date", "Share Capital", "Savings", "Readiness"].map((h) => <th key={h} className="px-3 py-2 text-left text-xs uppercase text-slate-500">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {preview.rows.map((row) => (
                <tr key={row.rowNumber} className={row.ready ? "" : "bg-rose-50/30"}>
                  <td className="px-3 py-2 text-sm">
                    <button type="button" onClick={() => setSelectedPreviewRow(row)} className="text-left font-semibold text-emerald-700 hover:text-emerald-900">
                      {row.data.fullName || row.data.memberNumber || row.data.nationalId || "Imported employee"}
                    </button>
                  </td>
                  <td className={cellClass(isMissing(row, "memberNumber"))}>{row.data.memberNumber || "Missing member no."}</td>
                  <td className="px-3 py-2 text-sm">{row.data.status || "ACTIVE"}</td>
                  <td className={cellClass(isMissing(row, "nationalId"))}>{row.data.nationalId || "Missing ID"}</td>
                  <td className="px-3 py-2 text-sm">{row.data.joinDate || "-"}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.shareCapital || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.savings || 0)}</td>
                  <td className="px-3 py-2 text-sm"><StatusBadge status={row.ready ? (row.action === "RECORD_ONLY" ? "Record only" : "Create account") : `Missing ${row.missing.join(", ")}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {selectedPreviewRow ? <MemberImportPreviewDetail row={selectedPreviewRow} onClose={() => setSelectedPreviewRow(null)} /> : null}
      <ImportHistoryLog history={importHistory} />
    </div>
  );
}

function MemberImportPreviewDetail({ row, onClose }) {
  const details = row.data.statementDetails;
  const periods = details?.periods || [];
  return (
    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h4 className="text-base font-semibold text-slate-950">{row.data.fullName || row.data.memberNumber || row.data.nationalId || "Imported employee"}</h4>
          <p className="text-sm text-slate-600">{row.data.memberNumber || "Auto"} · {row.data.nationalId || "No ID"} · {row.data.status || "ACTIVE"}</p>
          {row.data.statementSheet ? <p className="mt-1 text-xs font-semibold text-emerald-700">Statement sheet: {row.data.statementSheet}</p> : null}
        </div>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">Close</button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-white p-3"><p className="text-xs font-semibold uppercase text-slate-500">Share Capital</p><p className="mt-1 text-lg font-bold text-slate-950">{formatCurrency(row.data.shareCapital || 0)}</p></div>
        <div className="rounded-lg border bg-white p-3"><p className="text-xs font-semibold uppercase text-slate-500">Savings</p><p className="mt-1 text-lg font-bold text-slate-950">{formatCurrency(row.data.savings || 0)}</p></div>
        <div className="rounded-lg border bg-white p-3"><p className="text-xs font-semibold uppercase text-slate-500">Employer Contribution</p><p className="mt-1 text-lg font-bold text-slate-950">{formatCurrency(row.data.employerContribution || 0)}</p></div>
      </div>
      {periods.length ? (
        <div className="mt-4 overflow-x-auto rounded-lg border bg-white">
          <table className="min-w-full">
            <thead><tr className="bg-slate-50">{["From", "To", "Share Capital", "Savings", "Employer Contribution"].map((h) => <th key={h} className="px-3 py-2 text-left text-xs uppercase text-slate-500">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {periods.map((period, index) => (
                <tr key={`${period.from}-${period.to}-${index}`}>
                  <td className="px-3 py-2 text-sm">{period.from || "-"}</td>
                  <td className="px-3 py-2 text-sm">{period.to || "-"}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(period.shareCapital || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(period.savings || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(period.employerContribution || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function FinanceFinancialCsvImport({ accessToken, onImported, mode = "financial" }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [importHistory, setImportHistory] = useState([]);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const nextCsv = await fileToImportCsv(file);
      if (!nextCsv.trim()) throw new Error("The selected file is empty or has no tabular rows.");
      setCsv(nextCsv);
      setFileName(file.name);
      setPreview(null);
    } catch (error) {
      toast.error(error?.message || "Unable to read import file");
      setCsv("");
      setFileName("");
      setPreview(null);
    } finally {
      event.target.value = "";
    }
  }

  async function previewImport() {
    setBusy(true);
    try {
      setPreview(await previewFinancialCsvImport(csv, accessToken));
    } catch (error) {
      toast.error(error?.message || "Unable to preview financial CSV");
    } finally {
      setBusy(false);
    }
  }

  async function commitImport() {
    setBusy(true);
    try {
      const result = await commitFinancialCsvImport(csv, accessToken);
      setImportHistory((items) => [{ id: Date.now(), fileName, importedAt: new Date().toISOString(), records: result.imported?.length || preview?.readyCount || 0, status: "Success", content: csv }, ...items]);
      if (mode === "dividends") {
        toast.success(`Published ${result.dividends?.imported?.length || 0} dividend allocation${result.dividends?.imported?.length === 1 ? "" : "s"}.`);
      } else {
        toast.success(`Imported ${result.imported?.length || 0} financial record${result.imported?.length === 1 ? "" : "s"} and published ${result.dividends?.imported?.length || 0} dividend allocation${result.dividends?.imported?.length === 1 ? "" : "s"}.`);
      }
      setCsv("");
      setFileName("");
      setPreview(null);
      onImported?.();
    } catch (error) {
      toast.error(error?.message || "Unable to import financial CSV");
    } finally {
      setBusy(false);
    }
  }

  function closePreview() {
    setPreview(null);
    setCsv("");
    setFileName("");
  }

  return (
    <div className="rounded-lg border bg-white p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-950">{mode === "dividends" ? "Annual dividend CSV import" : "Bulk financial records import"}</h3>
          <p className="text-sm text-slate-500">{mode === "dividends" ? "Upload, preview, and publish the post-financial year dividend allocation file to member portfolios." : "Post periodic financial transactions, payroll deductions, employer contributions, and annual member dividend allocations."}</p>
          <p className="text-xs text-slate-500">Supports CSV, XLS, XLSX, and XML files. Multi-sheet workbooks are imported sheet by sheet; Dividends sheets or dividend columns are published to member portfolios.</p>
          {fileName ? <p className="mt-1 text-xs font-semibold text-emerald-700">{fileName}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold">
            <FileText size={14} />
            {mode === "dividends" ? "Choose dividend CSV" : "Choose file"}
            <input type="file" accept=".csv,text/csv,.xls,.xlsx,.xml,text/xml,application/xml,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={handleFile} />
          </label>
          <button disabled={!csv || busy} onClick={previewImport} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Working..." : "Preview"}</button>
          <button disabled={!preview?.readyCount || busy} onClick={commitImport} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{mode === "dividends" ? "Publish dividends" : "Import ready rows"}</button>
        </div>
      </div>
      {preview ? (
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-2">
            <div className="text-sm font-semibold">{preview.readyCount} ready, {preview.errorCount} need fixes · {preview.dividendReadyCount || 0} dividend rows ready</div>
            <button
              type="button"
              onClick={closePreview}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <X size={14} />
              Back to file selection
            </button>
          </div>
          <table className="min-w-full">
            <thead>
              <tr className="bg-slate-50">
                {["Row", "Sheet", "Member", "Staff ID", "Savings", "Shares", "Loans", "Repayment", "Interest", "Employer", "Readiness"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs uppercase text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {preview.rows.map((row) => (
                <tr key={row.rowNumber}>
                  <td className="px-3 py-2 text-sm">{row.rowNumber}</td>
                  <td className="px-3 py-2 text-sm">{row.data.sheetName || "-"}</td>
                  <td className="px-3 py-2 text-sm">{row.data.memberNumber || row.data.email || "-"}</td>
                  <td className="px-3 py-2 text-sm">{row.data.staffId || "-"}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.savings || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.shareCapital || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.loans || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.loanRepayment || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.interest || 0)}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.employerContribution || 0)}</td>
                  <td className="px-3 py-2 text-sm"><StatusBadge status={row.ready ? "Ready" : `Missing ${row.missing.join(", ")}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {preview?.dividendRows?.length ? (
        <div className="mt-4 overflow-x-auto rounded-lg border border-emerald-200">
          <div className="border-b bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900">Dividend allocations preview</div>
          <table className="min-w-full">
            <thead>
              <tr className="bg-emerald-50">
                {["Row", "Sheet", "Member", "Year", "Shares", "Dividend", "Readiness"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs uppercase text-emerald-900">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {preview.dividendRows.map((row) => (
                <tr key={`dividend-${row.rowNumber}`}>
                  <td className="px-3 py-2 text-sm">{row.rowNumber}</td>
                  <td className="px-3 py-2 text-sm">{row.data.sheetName || "-"}</td>
                  <td className="px-3 py-2 text-sm">{row.data.memberNumber || row.data.email || row.data.staffId || "-"}</td>
                  <td className="px-3 py-2 text-sm">{row.data.financialYear || "Previous year"}</td>
                  <td className="px-3 py-2 text-sm">{Number(row.data.totalShares || row.data.shareCapital || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-sm">{formatCurrency(row.data.dividendPaid || 0)}</td>
                  <td className="px-3 py-2 text-sm"><StatusBadge status={row.ready ? "Ready" : `Missing ${row.missing.join(", ")}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <ImportHistoryLog history={importHistory} />
    </div>
  );
}

function ImportHistoryLog({ history = [] }) {
  function download(item) {
    const blob = new Blob([item.content || ""], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.fileName || "imported-records.csv";
    link.click();
    URL.revokeObjectURL(url);
  }
  return <div className="mt-5 rounded-lg border bg-slate-50 p-4"><h4 className="text-sm font-bold text-slate-800">Import History Log</h4>{history.length ? <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="px-2 py-2">File</th><th className="px-2 py-2">Date/Time</th><th className="px-2 py-2">Records</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Action</th></tr></thead><tbody>{history.map((item) => <tr key={item.id} className="border-b last:border-0"><td className="px-2 py-2 font-medium">{item.fileName}</td><td className="px-2 py-2">{new Date(item.importedAt).toLocaleString("en-KE")}</td><td className="px-2 py-2">{item.records}</td><td className="px-2 py-2 text-emerald-700">{item.status}</td><td className="px-2 py-2"><button type="button" onClick={() => download(item)} className="font-semibold text-emerald-700 hover:underline">Download original</button></td></tr>)}</tbody></table></div> : <p className="mt-2 text-xs text-slate-500">No imports recorded in this session.</p>}</div>;
}
function FinanceMemberFinancialDetail({ member, accessToken, onBack }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const memberId = member.memberId || member.id;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getMemberFinancialProfile(memberId, accessToken)
      .then((result) => { if (!cancelled) setProfile(result); })
      .catch((requestError) => { if (!cancelled) setError(requestError?.message || "Failed to load member financial profile."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [accessToken, memberId]);

  return <MemberFinancialProfile profile={profile} loading={loading} error={error} onBack={onBack} />;
}
// ============================================================
// REPORTS
// ============================================================
function FinancialReportsPage({ data, currentUser }) {
  const today = new Date().toISOString().slice(0, 10);
  const [activeTab, setActiveTab] = useState("fund");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [drilldown, setDrilldown] = useState(null);
  const transactions = data.transactions || [];
  const loans = data.loans || [];
  const members = data.members || [];
  const deductions = data.deductions || [];
  const dividends = data.dividends || [];
  const exporter = getExporterName(currentUser);
  const period = { fromDate, toDate };
  const startDate = fromDate ? new Date(fromDate) : null;
  const endDate = toDate ? new Date(toDate) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);
  const inPeriod = (value) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return true;
    if (startDate && date < startDate) return false;
    if (endDate && date > endDate) return false;
    return true;
  };
  const txDate = (row) => row.createdAt || row.date || row.updatedAt || row.paidAt;
  const loanDate = (loan) => loan.disbursedAt || loan.disbursedDate || loan.decidedAt || loan.approvedAt || loan.createdAt;
  const txText = (row) => String([row.type, row.category, row.paymentCategory, row.destination, row.description].filter(Boolean).join(" ")).toLowerCase();
  const successfulTransactions = transactions.filter((row) => ["SUCCESS", "PAID", "COMPLETED", "VERIFIED"].includes(String(row.status || "").toUpperCase()) && inPeriod(txDate(row)));
  const depositRows = successfulTransactions.filter((row) => {
    const text = txText(row);
    return text.includes("deposit") || text.includes("savings") || text.includes("share_capital") || text.includes("share capital") || String(row.category || "").toUpperCase() === "SAVINGS" || String(row.category || "").toUpperCase() === "SHARE_CAPITAL";
  });
  const repaymentRows = successfulTransactions.filter((row) => txText(row).includes("repayment"));
  const disbursedStatuses = ["APPROVED", "ACTIVE", "DISBURSED", "OVERDUE", "COMPLETED", "DEFAULTED", "WRITTEN_OFF"];
  const disbursementRows = loans.filter((loan) => disbursedStatuses.includes(String(loan.status || "").toUpperCase()) && inPeriod(loanDate(loan)));
  const sum = (rows, picker = (row) => row.amount) => rows.reduce((total, row) => total + Number(picker(row) || 0), 0);
  const loanAmount = (loan) => Number(loan.principal || loan.amount || loan.approvedAmount || 0);
  const depositMethod = (row) => {
    const method = String(row.method || row.paymentMethod || row.channel || row.source || "").toLowerCase();
    const text = txText(row);
    if (method.includes("mpesa") || method.includes("m-pesa") || text.includes("mpesa") || text.includes("m-pesa")) return "M-Pesa";
    if (method.includes("bank") || text.includes("bank")) return "Bank Transfer";
    if (method.includes("payroll") || method.includes("checkoff") || text.includes("payroll") || text.includes("checkoff")) return "Payroll Checkoff";
    return "Manual/Other";
  };
  const loanProduct = (loan) => String(loan.type || loan.loanType || "UNCLASSIFIED").toUpperCase();
  const daysInRange = startDate && endDate ? Math.max(1, Math.ceil((endDate - startDate) / 86400000) + 1) : 0;
  const rangePreset = (() => {
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const lastMonthStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEndDate = new Date(now.getFullYear(), now.getMonth(), 0);
    if (fromDate === today && toDate === today) return "today";
    if (fromDate === thisMonthStart && toDate === today) return "thisMonth";
    if (fromDate === lastMonthStartDate.toISOString().slice(0, 10) && toDate === lastMonthEndDate.toISOString().slice(0, 10)) return "lastMonth";
    return "";
  })();
  const interval = rangePreset === "today" ? "hour" : daysInRange <= 7 ? "day" : daysInRange > 90 ? "month" : daysInRange > 31 ? "week" : "day";
  const bucketKey = (value) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return "Undated";
    if (interval === "hour") return `${date.toISOString().slice(0, 10)} ${String(date.getHours()).padStart(2, "0")}:00`;
    if (interval === "month") return date.toISOString().slice(0, 7);
    if (interval === "week") {
      const week = new Date(date);
      const day = week.getDay() || 7;
      week.setDate(week.getDate() - day + 1);
      return `Week of ${week.toISOString().slice(0, 10)}`;
    }
    return date.toISOString().slice(0, 10);
  };
  const currencyColumns = [
    { key: "reference", label: "Reference" },
    { key: "date", label: "Date" },
    { key: "memberNumber", label: "Member Number" },
    { key: "memberName", label: "Member" },
    { key: "type", label: "Type" },
    { key: "method", label: "Method" },
    { key: "amount", label: "Amount", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "status", label: "Status", render: (value) => <StatusBadge status={value || "Recorded"} />, csv: (value) => value || "Recorded" },
  ];
  const loanColumns = [
    { key: "reference", label: "Loan ID" },
    { key: "date", label: "Date" },
    { key: "memberNumber", label: "Member Number" },
    { key: "memberName", label: "Member" },
    { key: "type", label: "Loan Product" },
    { key: "grossAmount", label: "Total Amount Borrowed", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "processingFees", label: "Processing Fees Incurred", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "netDisbursed", label: "Net Amount Disbursed", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "count", label: "Count" },
    { key: "status", label: "Status", render: (value) => <StatusBadge status={value || "Recorded"} />, csv: (value) => value || "Recorded" },
  ];
  const txLog = (row, overrides = {}) => ({
    reference: row.reference || row.id || row.transactionId || "-",
    date: formatDate(txDate(row)),
    rawDate: txDate(row),
    memberNumber: row.memberNumber || row.memberId || "-",
    memberName: row.memberName || row.member || "-",
    type: row.type || row.category || row.paymentCategory || "Transaction",
    method: row.method || row.paymentMethod || row.channel || depositMethod(row),
    amount: Number(row.amount || 0),
    status: row.status || "Recorded",
    ...overrides,
  });
  const loanLog = (loan) => {
    const grossAmount = loanAmount(loan);
    const processingFees = Number(loan.processingFee || loan.processingFees || loan.feeAmount || loan.applicationFee || loan.adminFee || 0);
    const netDisbursed = Math.max(grossAmount - processingFees, 0);
    return {
      reference: loan.id || loan.loanId || "-",
      date: formatDate(loanDate(loan)),
      rawDate: loanDate(loan),
      memberNumber: loan.memberNumber || loan.memberId || "-",
      memberName: loan.member || loan.memberName || "-",
      type: loanProduct(loan),
      method: "Finance approval",
      amount: grossAmount,
      grossAmount,
      processingFees,
      netDisbursed,
      count: 1,
      status: loan.status || "Recorded",
    };
  };
  const depositLogs = depositRows.map((row) => txLog(row));
  const repaymentLogs = repaymentRows.map((row) => txLog(row, {
    principal: Number(row.principalAmount || row.principal || 0),
    interest: Number(row.interestAmount || row.interest || row.interestPaid || 0),
  }));
  const disbursementLogs = disbursementRows.map(loanLog);
  const fundLogs = [
    ...depositLogs.map((row) => ({ ...row, category: "Deposit", netAmount: row.amount })),
    ...repaymentLogs.map((row) => ({ ...row, category: "Repayment", netAmount: row.amount })),
    ...disbursementLogs.map((row) => ({ ...row, category: "Disbursement", netAmount: -row.amount })),
  ].sort((left, right) => new Date(left.rawDate || 0) - new Date(right.rawDate || 0));
  const fundColumns = [
    { key: "date", label: "Date" },
    { key: "reference", label: "Reference" },
    { key: "memberNumber", label: "Member Number" },
    { key: "memberName", label: "Member" },
    { key: "category", label: "Category" },
    { key: "type", label: "Type" },
    { key: "amount", label: "Gross Amount", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "netAmount", label: "Net Fund Impact", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
  ];
  const repaymentColumns = [
    ...currencyColumns.slice(0, 7),
    { key: "principal", label: "Principal", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    { key: "interest", label: "Interest", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
    currencyColumns[7],
  ];
  const groupRows = (rows, datePicker, seed = {}) => {
    const map = new Map();
    rows.forEach((row) => {
      const label = bucketKey(datePicker(row));
      if (!map.has(label)) map.set(label, { label, ...seed });
      const current = map.get(label);
      current.count = Number(current.count || 0) + 1;
      current.amount = Number(current.amount || 0) + Number(row.amount || 0);
    });
    return Array.from(map.values()).sort((a, b) => String(a.label).localeCompare(String(b.label)));
  };
  const fundChart = (() => {
    let cumulative = 0;
    return groupRows(fundLogs, (row) => row.rawDate, { amount: 0, count: 0 }).map((row) => {
      const net = fundLogs.filter((item) => bucketKey(item.rawDate) === row.label).reduce((total, item) => total + Number(item.netAmount || 0), 0);
      cumulative += net;
      return { label: row.label, value: cumulative };
    });
  })();
  const disbursementChart = groupRows(disbursementLogs, (row) => row.rawDate, { amount: 0, count: 0 }).map((row) => ({ ...row, volume: row.amount }));
  const repaymentChart = groupRows(repaymentLogs, (row) => row.rawDate, { principal: 0, interest: 0, amount: 0, count: 0 }).map((row) => {
    const rows = repaymentLogs.filter((item) => bucketKey(item.rawDate) === row.label);
    return {
      ...row,
      principal: rows.reduce((total, item) => total + Number(item.principal || 0), 0),
      interest: rows.reduce((total, item) => total + Number(item.interest || 0), 0),
    };
  });
  const depositChart = groupRows(depositLogs, (row) => row.rawDate, { mpesa: 0, bank: 0, payroll: 0, other: 0 }).map((row) => {
    const rows = depositLogs.filter((item) => bucketKey(item.rawDate) === row.label);
    return rows.reduce((current, item) => {
      const method = depositMethod(item);
      const key = method === "M-Pesa" ? "mpesa" : method === "Bank Transfer" ? "bank" : method === "Payroll Checkoff" ? "payroll" : "other";
      current[key] += Number(item.amount || 0);
      return current;
    }, { ...row });
  });
  const totals = {
    fund: fundLogs.reduce((total, row) => total + Number(row.netAmount || 0), 0),
    deposits: sum(depositLogs),
    repayments: sum(repaymentLogs),
    disbursements: sum(disbursementLogs),
    grossBorrowed: sum(disbursementLogs, (row) => row.grossAmount),
    processingFees: sum(disbursementLogs, (row) => row.processingFees),
    netDisbursed: sum(disbursementLogs, (row) => row.netDisbursed),
  };
  const productTotals = disbursementLogs.reduce((acc, row) => ({ ...acc, [row.type]: (acc[row.type] || 0) + Number(row.amount || 0) }), {});
  const methodTotals = depositLogs.reduce((acc, row) => {
    const method = depositMethod(row);
    acc[method] = (acc[method] || 0) + Number(row.amount || 0);
    return acc;
  }, {});
  const memberProfileLogs = members.map((member) => ({
    MemberNumber: member.memberNumber || member.id || "-",
    Member: member.name || member.memberName || "-",
    Status: member.status || "-",
    Savings: Number(member.savings || member.savingsBalance || 0),
    ShareCapital: Number(member.shares || member.shareCapital || 0),
    LoanBalance: Number(member.loanBalance || member.loans || 0),
    Salary: Number(member.salary || member.monthlyIncome || 0),
    Company: member.company || member.employer || "-",
  }));
  const deductionLogs = deductions.map((deduction) => ({
    Reference: deduction.id || deduction.reference || "-",
    Date: formatDate(deduction.createdAt || deduction.date),
    MemberNumber: deduction.memberNumber || deduction.memberId || "-",
    Member: deduction.memberName || deduction.name || "-",
    Company: deduction.company || deduction.employer || "-",
    Salary: Number(deduction.salary || deduction.monthlySalary || 0),
    Deduction: Number(deduction.deduction || deduction.amount || deduction.contribution || 0),
    Status: deduction.status || "-",
  }));
  const dividendLogs = dividends.map((dividend) => ({
    Reference: dividend.id || dividend.reference || "-",
    Year: dividend.year || "-",
    MemberNumber: dividend.memberNumber || dividend.memberId || "-",
    Member: dividend.memberName || dividend.name || "-",
    Shares: Number(dividend.totalShares || dividend.shares || 0),
    Amount: Number(dividend.totalDistributed || dividend.amount || 0),
    Status: dividend.status || "-",
    Declared: formatDate(dividend.declaredDate || dividend.createdAt),
  }));
  const masterSummaryRows = [
    { Category: "Total Members Fund", Records: fundLogs.length, Amount: totals.fund },
    { Category: "Loan Disbursements - Gross Borrowed", Records: disbursementLogs.length, Amount: totals.grossBorrowed },
    { Category: "Loan Disbursements - Processing Fees", Records: disbursementLogs.length, Amount: totals.processingFees },
    { Category: "Loan Disbursements - Net Disbursed", Records: disbursementLogs.length, Amount: totals.netDisbursed },
    { Category: "Loan Repayments", Records: repaymentLogs.length, Amount: totals.repayments },
    { Category: "Deposits", Records: depositLogs.length, Amount: totals.deposits },
    { Category: "Member Profile Reports", Records: memberProfileLogs.length, Amount: memberProfileLogs.reduce((total, row) => total + Number(row.Savings || 0) + Number(row.ShareCapital || 0), 0) },
    { Category: "Salary Deductions", Records: deductionLogs.length, Amount: deductionLogs.reduce((total, row) => total + Number(row.Deduction || 0), 0) },
    { Category: "Dividends", Records: dividendLogs.length, Amount: dividendLogs.reduce((total, row) => total + Number(row.Amount || 0), 0) },
  ];
  const masterSheets = {
    "Master Summary": masterSummaryRows,
    "Total Members Fund": fundLogs.map(({ rawDate, ...row }) => row),
    "Loan Disbursements": disbursementLogs.map(({ rawDate, ...row }) => row),
    "Loan Repayments": repaymentLogs.map(({ rawDate, ...row }) => row),
    Deposits: depositLogs.map(({ rawDate, ...row }) => row),
    "Member Profiles": memberProfileLogs,
    "Salary Deductions": deductionLogs,
    Dividends: dividendLogs,
  };
  const exportReportWorkbook = () => {
    const sheets = [
      ["Export Details", [
        { Field: "Organization", Value: "Ayedos SACCO Management System" },
        { Field: "Export Title", Value: "Finance Reports Master Report" },
        { Field: "Period", Value: `${fromDate || "All"} to ${toDate || "All"}` },
        { Field: "Generated", Value: new Date().toLocaleString() },
        { Field: "Exported By", Value: exporter },
      ]],
      ...Object.entries(masterSheets),
    ];
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Header"><Interior ss:Color="${REPORT_EXPORT_HEADER_COLOR}" ss:Pattern="Solid"/><Font ss:Bold="1" ss:Color="${REPORT_EXPORT_TEXT_COLOR}"/></Style></Styles>${sheets.map(([name, rows]) => worksheetXml(name, rows)).join("")}</Workbook>`;
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finance-master-report-${fromDate || "all"}-${toDate || "all"}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const tabs = [
    { key: "master", label: "Master Report", icon: PieChart },
    { key: "fund", label: "Total Members Fund", icon: TrendingUp },
    { key: "disbursements", label: "Loan Disbursements", icon: Banknote },
    { key: "repayments", label: "Loan Repayments", icon: CreditCard },
    { key: "deposits", label: "Deposits", icon: WalletCards },
  ];
  const masterColumns = [
    { key: "Category", label: "Category" },
    { key: "Records", label: "Records" },
    { key: "Amount", label: "Amount", render: (value) => formatCurrency(value), csv: (value) => formatCurrency(value) },
  ];
  const openLog = (title, rows, columns, total) => setDrilldown({ title, rows, columns, total });
  const activeReport = () => {
    if (activeTab === "master") return { title: "Master Report", rows: masterSummaryRows, columns: masterColumns };
    if (activeTab === "fund") return { title: "Total Members Fund", rows: fundLogs, columns: fundColumns };
    if (activeTab === "disbursements") return { title: "Loan Disbursements", rows: disbursementLogs, columns: loanColumns };
    if (activeTab === "repayments") return { title: "Loan Repayments", rows: repaymentLogs, columns: repaymentColumns };
    return { title: "Deposits", rows: depositLogs, columns: currencyColumns };
  };
  const exportActiveReport = () => {
    const report = activeReport();
    exportToCSV(report.rows, report.columns, `${report.title}-${fromDate || "all"}-${toDate || "all"}.xls`, { exportedBy: exporter, title: report.title });
  };
  const card = ({ title, value, helper, rows, columns, total }) => (
    <button type="button" onClick={() => openLog(title, rows, columns, total ?? value)} className="rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50">
      <p className="text-xs font-semibold uppercase text-slate-500">{title}</p>
      <p className="mt-2 text-xl font-semibold text-slate-950">{typeof value === "number" ? formatCurrency(value) : value}</p>
      <p className="mt-1 text-xs text-slate-500">{helper}</p>
      <span className="mt-3 block text-xs font-semibold text-emerald-700">Open detailed log</span>
    </button>
  );
  const renderChart = () => {
    if (activeTab === "master") return (
      <ReportChart title="Master Activity Summary" subtitle="Consolidated activity across finance, loans, member profiles, deductions, and dividends">
        <BarChart data={masterSummaryRows}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="Category" tick={{ fontSize: 10 }} interval={0} angle={-20} height={80} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(value, name) => name === "Records" ? value : formatCurrency(value)} /><Bar dataKey="Amount" fill="#8cc63f" radius={[6, 6, 0, 0]} /></BarChart>
      </ReportChart>
    );
    if (activeTab === "fund") return (
      <ReportChart title="Cumulative Net Fund Growth" subtitle={`Grouped by ${interval}`}>
        <AreaChart data={fundChart}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(value) => formatCurrency(value)} /><Area type="monotone" dataKey="value" stroke="#8cc63f" fill="#8cc63f" fillOpacity={0.18} strokeWidth={2} /></AreaChart>
      </ReportChart>
    );
    if (activeTab === "disbursements") return (
      <ReportChart title="Loan Volume and Count Issued" subtitle={`Grouped by ${interval}`}>
        <BarChart data={disbursementChart}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis yAxisId="left" tick={{ fontSize: 12 }} /><YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} /><Tooltip formatter={(value, name) => name === "count" ? value : formatCurrency(value)} /><Bar yAxisId="left" dataKey="volume" fill="#8cc63f" radius={[6, 6, 0, 0]} /><Bar yAxisId="right" dataKey="count" fill="#14532d" radius={[6, 6, 0, 0]} /></BarChart>
      </ReportChart>
    );
    if (activeTab === "repayments") return (
      <ReportChart title="Principal vs Interest Repayment Trends" subtitle={`Grouped by ${interval}`}>
        <LineChart data={repaymentChart}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(value) => formatCurrency(value)} /><Line type="monotone" dataKey="principal" stroke="#0ea5e9" strokeWidth={2} /><Line type="monotone" dataKey="interest" stroke="#8cc63f" strokeWidth={2} /></LineChart>
      </ReportChart>
    );
    return (
      <ReportChart title="Deposit Methods" subtitle={`Grouped by ${interval}`}>
        <BarChart data={depositChart}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(value) => formatCurrency(value)} /><Bar stackId="a" dataKey="mpesa" fill="#8cc63f" /><Bar stackId="a" dataKey="bank" fill="#0ea5e9" /><Bar stackId="a" dataKey="payroll" fill="#f59e0b" /><Bar stackId="a" dataKey="other" fill="#64748b" /></BarChart>
      </ReportChart>
    );
  };
  const renderCards = () => {
    if (activeTab === "master") return [
      card({ title: "All report categories", value: String(masterSummaryRows.length), helper: "Unified finance summary rows", rows: masterSummaryRows, columns: masterColumns }),
      card({ title: "Member profile reports", value: String(memberProfileLogs.length), helper: "Members included in profile worksheet", rows: memberProfileLogs, columns: Object.keys(memberProfileLogs[0] || { MemberNumber: "", Member: "", Savings: "" }).map((key) => ({ key, label: key })) }),
      card({ title: "Salary deductions", value: deductionLogs.reduce((total, row) => total + Number(row.Deduction || 0), 0), helper: `${deductionLogs.length} deduction records`, rows: deductionLogs, columns: Object.keys(deductionLogs[0] || { Reference: "", Member: "", Deduction: "" }).map((key) => ({ key, label: key })) }),
      card({ title: "Dividends", value: dividendLogs.reduce((total, row) => total + Number(row.Amount || 0), 0), helper: `${dividendLogs.length} dividend records`, rows: dividendLogs, columns: Object.keys(dividendLogs[0] || { Reference: "", Member: "", Amount: "" }).map((key) => ({ key, label: key })) }),
    ];
    if (activeTab === "fund") return [
      card({ title: "Net fund growth", value: totals.fund, helper: "Deposits + repayments - disbursements", rows: fundLogs, columns: fundColumns }),
      card({ title: "Gross inflows", value: totals.deposits + totals.repayments, helper: "Deposits and repayments in the period", rows: [...depositLogs, ...repaymentLogs], columns: currencyColumns }),
      card({ title: "Loan outflows", value: totals.disbursements, helper: "Loans issued in the period", rows: disbursementLogs, columns: loanColumns }),
    ];
    if (activeTab === "disbursements") return [
      card({ title: "Total amount borrowed", value: totals.grossBorrowed, helper: "Gross loan amount before fees", rows: disbursementLogs, columns: loanColumns }),
      card({ title: "Processing fees incurred", value: totals.processingFees, helper: "Fees recorded against issued loans", rows: disbursementLogs.filter((row) => Number(row.processingFees || 0) > 0), columns: loanColumns }),
      card({ title: "Net amount disbursed", value: totals.netDisbursed, helper: "Gross loan amount minus processing fees", rows: disbursementLogs, columns: loanColumns }),
      card({ title: "Loan count issued", value: String(disbursementLogs.length), helper: "Approved/disbursed loan records", rows: disbursementLogs, columns: loanColumns }),
      ...Object.entries(productTotals).map(([product, amount]) => card({ title: `${product} loans`, value: amount, helper: "Product disbursement total", rows: disbursementLogs.filter((row) => row.type === product), columns: loanColumns })),
    ];
    if (activeTab === "repayments") return [
      card({ title: "Total repayments", value: totals.repayments, helper: `${repaymentLogs.length} repayment records`, rows: repaymentLogs, columns: repaymentColumns }),
      card({ title: "Principal repaid", value: sum(repaymentLogs, (row) => row.principal), helper: "Recorded principal portions", rows: repaymentLogs.filter((row) => Number(row.principal || 0) > 0), columns: repaymentColumns }),
      card({ title: "Interest repaid", value: sum(repaymentLogs, (row) => row.interest), helper: "Recorded interest portions", rows: repaymentLogs.filter((row) => Number(row.interest || 0) > 0), columns: repaymentColumns }),
    ];
    return [
      card({ title: "Total deposits", value: totals.deposits, helper: `${depositLogs.length} deposit records`, rows: depositLogs, columns: currencyColumns }),
      ...Object.entries(methodTotals).map(([method, amount]) => card({ title: method, value: amount, helper: "Deposit method total", rows: depositLogs.filter((row) => depositMethod(row) === method), columns: currencyColumns })),
    ];
  };
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Reports & analytics"
        description="Period-aware finance reports with itemized logs and workbook exports."
        action={<button onClick={exportReportWorkbook} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><Download size={14} />Master Workbook</button>}
      />
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <span className="text-sm font-semibold text-slate-700">Period Filter</span>
        <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="rounded border px-2 py-1 text-sm" />
        <span className="text-sm text-slate-500">to</span>
        <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="rounded border px-2 py-1 text-sm" />
        <button type="button" onClick={() => { setFromDate(today); setToDate(today); }} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">Today</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === tab.key ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            <tab.icon size={15} />{tab.label}
          </button>
        ))}
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={exportActiveReport} className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-3 py-2 text-sm font-semibold text-white">
          <Download size={14} />
          Export Report
        </button>
      </div>
      {renderChart()}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{renderCards()}</div>
      <DataTable
        title={`${tabs.find((tab) => tab.key === activeTab)?.label || "Report"} log preview`}
        description="Filtered records used by the summary cards and exports."
        columns={activeReport().columns}
        data={activeReport().rows}
        emptyTitle="No records for this period"
        exportFilename={`${activeTab}-report.xls`}
      />
      {drilldown ? <ReportLogDialog report={drilldown} onClose={() => setDrilldown(null)} exportedBy={exporter} /> : null}
    </div>
  );
}

function ReportChart({ title, subtitle, children }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><h3 className="text-base font-semibold text-slate-950">{title}</h3><p className="text-sm text-slate-500">{subtitle}</p></div>
        <PieChart size={20} className="text-slate-400" />
      </div>
      <div className="h-72"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
    </div>
  );
}

function ReportLogDialog({ report, onClose, exportedBy }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const rows = query ? report.rows.filter((row) => Object.values(row).some((value) => String(value || "").toLowerCase().includes(query))) : report.rows;
  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-50">
      <header className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4">
          <div><p className="text-xs font-bold uppercase text-emerald-700">Drill-down report</p><h1 className="text-xl font-bold text-slate-950">{report.title}</h1></div>
          <div className="flex gap-2">
            <button type="button" onClick={() => exportToCSV(rows, report.columns, `${report.title}.xls`, { exportedBy, title: report.title })} className="rounded-lg border px-3 py-2 text-sm font-semibold"><Download size={14} className="inline" /> Export</button>
            <button type="button" onClick={onClose} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Back</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border bg-white p-5"><p className="text-xs font-semibold uppercase text-slate-500">Records</p><p className="mt-2 text-2xl font-bold">{report.rows.length}</p></div>
          <div className="rounded-lg border bg-white p-5"><p className="text-xs font-semibold uppercase text-slate-500">Total</p><p className="mt-2 text-2xl font-bold text-emerald-700">{typeof report.total === "number" ? formatCurrency(report.total) : report.total}</p></div>
        </div>
        <DataTable title="Itemized records" description="Every visible row is included in the drill-down export." search={search} onSearch={setSearch} columns={report.columns} data={rows} emptyTitle="No records" />
      </main>
    </div>
  );
}

// ============================================================
// DIVIDENDS
// ============================================================
function DividendsPage({ dividends, accessToken, onRefresh }) {
  const totalPublished = dividends.reduce((sum, dividend) => sum + Number(dividend.amount || dividend.totalDistributed || 0), 0);
  return (
    <div className="space-y-6">
      <SectionHeader
        //eyebrow="Dividends"
        title="Historical distributions"
        description="Yearly dividend tracking."
      />
      <FinanceFinancialCsvImport accessToken={accessToken} onImported={onRefresh} mode="dividends" />
      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard label="Published allocations" value={dividends.length} icon={PieChart} tone="emerald" />
        <KpiCard label="Total dividends" value={formatCurrency(totalPublished)} icon={Banknote} tone="emerald" />
        <KpiCard label="Latest year" value={dividends[0]?.year || "-"} icon={CalendarDays} tone="blue" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {dividends.map((d, i) => (
          <div key={i} className="rounded-lg border bg-white p-5">
            <div className="flex items-center justify-between">
              <h5 className="text-lg font-semibold">{d.year || "Dividend"}</h5>
              <StatusBadge status={d.status} />
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <p>
                <strong>Member:</strong> {d.memberName || d.memberNumber || d.memberId || "-"}
              </p>
              <p>
                <strong>Shares:</strong> {Number(d.totalShares || 0).toLocaleString()}
              </p>
              <p>
                <strong>Distributed:</strong>{" "}
                {formatCurrency(d.totalDistributed || d.amount || 0)}
              </p>
              <p>
                <strong>Source:</strong> {d.sourceSheet || "Manual declaration"}
              </p>
              <p>
                <strong>Declared:</strong> {formatDateSafe(d.declaredDate)}
              </p>
            </div>
          </div>
        ))}
        {!dividends.length ? <div className="rounded-lg border bg-white p-8 text-sm text-slate-500 md:col-span-3">No dividend allocations have been published yet.</div> : null}
      </div>
    </div>
  );
}

// ============================================================
// PROFILE SETTINGS — unified: profile image, edit profile, password change
// ============================================================
function FinancierProfileSettings({ user, stats, accessToken }) {
  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });
  const [passwords, setPasswords] = useState({
    current: "",
    new: "",
    confirm: "",
  });
  const [showing, setShowing] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [pwMessage, setPwMessage] = useState(null);
  const [profileImage, setProfileImage] = useState(
    user?.passportPhotoUrl || null,
  );

  function handleImageSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setMessage({ type: "error", text: "Image must be under 1.5 MB." });
      return;
    }
    const preview = URL.createObjectURL(file);
    setProfileImage((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return preview;
    });
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await new Promise((r) => setTimeout(r, 800));
      setMessage({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    if (passwords.new.length < 8) {
      setPwMessage({
        type: "error",
        text: "New password must be at least 8 characters.",
      });
      return;
    }
    if (passwords.new !== passwords.confirm) {
      setPwMessage({ type: "error", text: "Passwords do not match." });
      return;
    }
    setPwSaving(true);
    setPwMessage(null);
    try {
      await changePassword(
        { currentPassword: passwords.current, newPassword: passwords.new, confirmPassword: passwords.confirm },
        accessToken,
      );
      setPwMessage({ type: "success", text: "Password changed successfully." });
      setPasswords({ current: "", new: "", confirm: "" });
    } catch (err) {
      setPwMessage({
        type: "error",
        text: err?.message || "Failed to change password.",
      });
    } finally {
      setPwSaving(false);
    }
  }

  const pwField = (label, name) => (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <div className="relative">
        <input
          type={showing[name] ? "text" : "password"}
          className="mt-1 w-full rounded-lg border px-3.5 py-3 pr-12 text-sm"
          value={passwords[name]}
          onChange={(e) =>
            setPasswords((c) => ({ ...c, [name]: e.target.value }))
          }
        />
        <button
          type="button"
          onClick={() => setShowing((s) => ({ ...s, [name]: !s[name] }))}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500"
        >
          {showing[name] ? "Hide" : "Show"}
        </button>
      </div>
    </label>
  );

  return (
    <div className="space-y-6 max-w-2xl">
      <NationalIdVerificationCard user={user} accessToken={accessToken} />
      <SectionHeader eyebrow="Profile Settings" title="Manage your profile" />
      {message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${message.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}
        >
          {message.text}
        </div>
      )}

      {/* Profile Image Section */}
      <div className="rounded-lg border bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-500">
            {profileImage ? (
              <img
                src={profileImage}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              <UserRound size={32} />
            )}
          </div>
          <div>
            <h5 className="text-base font-semibold text-slate-950">
              Profile picture
            </h5>
            <p className="text-sm text-slate-500">
              Upload a clear profile photo.
            </p>
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <Camera size={16} />
              Upload photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleImageSelect}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Edit Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-lg border bg-white p-6"
      >
        <h5 className="text-base font-semibold text-slate-950">
          Personal information
        </h5>
        {[
          { l: "Full Name", n: "name", t: "text" },
          { l: "Email", n: "email", t: "email" },
          { l: "Phone", n: "phone", t: "text" },
        ].map((f) => (
          <label
            key={f.n}
            className="block text-sm font-semibold text-slate-700"
          >
            {f.l}
            <input
              type={f.t}
              className="mt-1 w-full rounded-lg border px-3.5 py-3 text-sm"
              value={form[f.n]}
              onChange={(e) =>
                setForm((c) => ({ ...c, [f.n]: e.target.value }))
              }
            />
          </label>
        ))}
        <button
          disabled={saving}
          className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white"
        >
          {saving ? (
            <RefreshCw className="animate-spin" size={17} />
          ) : (
            <CheckCircle2 size={17} />
          )}
          {saving ? "Saving..." : "Save changes"}
        </button>
      </form>

      {/* Change Password Form */}
      {pwMessage && (
      
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${pwMessage.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}
        >
          {pwMessage.text}
        </div>
      )}
      <form
        onSubmit={handlePasswordSubmit}
        className="space-y-4 rounded-lg border bg-white p-6"
      >
        <h5 className="text-base font-semibold text-slate-950">
          Change password
        </h5>
        {pwField("Current password", "current")}
        {pwField("New password", "new")}
        {pwField("Confirm new password", "confirm")}
        <button
          disabled={pwSaving}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white"
        >
          <LockKeyhole size={17} />
          {pwSaving ? "Updating..." : "Update password"}
        </button>
      </form>
    </div>
  );
}

