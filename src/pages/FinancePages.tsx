import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ArrowUpDown, BarChart3, Check,
  Download, FileText, HandCoins, LogOut, Pencil, Plus, Search, Settings, Shield,
  Trash2, TrendingDown, TrendingUp, Wallet, X, Eye,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import {
  addRepayment, balanceForWallet, createBorrowLend, createSavingsGoal, deleteBorrowLendRecord, deleteSavingsGoal,
  deleteTransaction, formatRupees, getMonthKey, moveSavings, parseAmountToPaise, saveBudget,
  saveTransaction, sumTransactions, transferBetweenWallets, updateSavingsGoal,
  updateSettings, clearFinancialData,
} from '../services/financeService';
import { createBackup, downloadBlob, downloadJson, restoreBackup } from '../services/backupService';
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, type BorrowLendRecord, type SavingsGoalRecord,
  type TransactionRecord, type TransactionType, type WalletId,
} from '../types';
import { Button, Card, EmptyState, Input, Modal, Notice, PageHeading, Select, TextArea } from '../components/common';

type PageKey = 'dashboard' | 'transactions' | 'add-transaction' | 'wallets' | 'budget' | 'savings' | 'borrow-lend' | 'reports' | 'settings';
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateToday = () => localDateKey(new Date());
const timeNow = () => `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
const walletText = (wallet: WalletId) => wallet === 'cash' ? 'Cash' : 'Google Pay';
const dateText = (date: string) => new Intl.DateTimeFormat(
  localStorage.getItem('moneta-date-format') === 'MM/DD/YYYY' ? 'en-US' : 'en-IN',
  { day: 'numeric', month: 'short', year: 'numeric' },
).format(new Date(`${date}T00:00:00`));

export function FinancePages({ page }: { page: PageKey }) {
  const { data } = useFinance();
  if (!data) return <div className="page-loading">Loading your financial records…</div>;
  const content = (() => {
    switch (page) {
      case 'dashboard': return <DashboardPage />;
      case 'transactions': return <TransactionsPage />;
      case 'add-transaction': return <AddTransactionPage />;
      case 'wallets': return <WalletsPage />;
      case 'budget': return <BudgetPage />;
      case 'savings': return <SavingsPage />;
      case 'borrow-lend': return <BorrowLendPage />;
      case 'reports': return <ReportsPage />;
      case 'settings': return <SettingsPage />;
    }
  })();
  return <motion.div key={page} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>{content}</motion.div>;
}

function Metric({ label, value, note, icon: Icon, tone = 'default' }: {
  label: string; value: string; note: string; icon: typeof Wallet; tone?: 'default' | 'lime' | 'red';
}) {
  return <Card className={`metric-card metric-${tone}`}><div className="metric-top"><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><small>{note}</small></Card>;
}

function TransactionRows({ rows, onEdit, onDelete, onView }: {
  rows: TransactionRecord[];
  onEdit?: (row: TransactionRecord) => void;
  onDelete?: (row: TransactionRecord) => void;
  onView?: (row: TransactionRecord) => void;
}) {
  if (!rows.length) return <EmptyState title="No transactions yet" description="Once you add income or an expense, it will appear here." action={<Link className="button button-primary" to="/add-transaction">Add your first transaction</Link>} />;
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr><th>Transaction</th><th>Category</th><th>Date</th><th>Wallet</th><th className="align-right">Amount</th>{(onEdit || onDelete || onView) && <th />}</tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.id}>
            <td><div className="transaction-title"><span className={`transaction-icon ${row.type}`}><span>{row.type === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span></span><div><strong>{row.title}</strong><small>{row.time}</small></div></div></td>
            <td><span className="category-chip">{row.category}</span></td>
            <td>{dateText(row.date)}</td><td>{walletText(row.walletId)}</td>
            <td className={`align-right amount-${row.type}`}>{row.type === 'income' ? '+' : '−'}{formatRupees(row.amountPaise)}</td>
            {(onEdit || onDelete || onView) && <td className="row-actions">{onView && <button className="icon-button" aria-label="View transaction" onClick={() => onView(row)}><Eye size={15} /></button>}{onEdit && <button className="icon-button" aria-label="Edit transaction" onClick={() => onEdit(row)}><Pencil size={15} /></button>}{onDelete && <button className="icon-button danger-icon" aria-label="Delete transaction" onClick={() => onDelete(row)}><Trash2 size={15} /></button>}</td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Pagination({ totalItems, page, pageSize, onPageChange }: {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  if (totalItems <= pageSize) return null;

  const pageCount = Math.ceil(totalItems / pageSize);
  return (
    <div className="pagination">
      <span aria-live="polite">Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, totalItems)} of {totalItems}</span>
      <div>
        <Button variant="secondary" disabled={page === 0} onClick={() => onPageChange(page - 1)}>Previous</Button>
        <span className="pagination-page">Page {page + 1} of {pageCount}</span>
        <Button variant="secondary" disabled={page + 1 >= pageCount} onClick={() => onPageChange(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

function DashboardPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [month, setMonth] = useState(getMonthKey());
  const [recentPage, setRecentPage] = useState(0);
  const recentPageSize = 5;
  const recentRows = snapshot.transactions.slice(recentPage * recentPageSize, (recentPage + 1) * recentPageSize);
  const monthTransactions = snapshot.transactions.filter((item) => item.date.startsWith(month));
  const expenses = sumTransactions(monthTransactions, 'expense');
  const income = sumTransactions(monthTransactions, 'income');
  const monthlyBudget = snapshot.budgets.find((budget) => budget.month === month);
  const totalBalance = snapshot.wallets.reduce((sum, wallet) => sum + wallet.balancePaise, 0);
  const savings = snapshot.savingsMovements.reduce((sum, movement) => sum + (movement.type === 'allocate' ? movement.amountPaise : -movement.amountPaise), 0);
  const expensesByCategory = Object.entries(monthTransactions.filter((item) => item.type === 'expense').reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + item.amountPaise;
    return acc;
  }, {})).map(([name, value]) => ({ name, value: value / 100 })).sort((a, b) => b.value - a.value).slice(0, 6);
  const dailyData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = localDateKey(date);
    const total = snapshot.transactions.filter((item) => item.type === 'expense' && item.date === key).reduce((sum, item) => sum + item.amountPaise, 0);
    return { day: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date), amount: total / 100 };
  });
  const colors = ['#c6f432', '#8cae27', '#60791f', '#405117', '#28340d', '#a8c94b'];

  return (
    <div className="page-stack">
      <PageHeading title="Your money, under control." description="A clear picture of your finances, all in one place."
        action={<label className="month-picker"><span>Period</span><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>} />
      <div className="metrics-grid">
        <Metric label="Available balance" value={formatRupees(totalBalance)} note="Across Cash & Google Pay" icon={Wallet} tone="lime" />
        <Metric label="Money received" value={formatRupees(sumTransactions(snapshot.transactions, 'income'))} note="All-time income" icon={TrendingUp} />
        <Metric label="Money spent" value={formatRupees(sumTransactions(snapshot.transactions, 'expense'))} note="All-time expenses" icon={TrendingDown} tone="red" />
        <Metric label="Intentional savings" value={formatRupees(savings)} note="Allocated to your goals" icon={ArrowUpDown} />
      </div>
      <div className="wallet-mini-grid">
        <Card className="wallet-mini"><div className="wallet-mini-icon cash-icon"><Wallet size={17} /></div><span>Cash balance</span><strong>{formatRupees(balanceForWallet(snapshot.wallets, 'cash'))}</strong><small>Physical wallet</small></Card>
        <Card className="wallet-mini"><div className="wallet-mini-icon upi-icon">G</div><span>Google Pay balance</span><strong>{formatRupees(balanceForWallet(snapshot.wallets, 'upi'))}</strong><small>Digital wallet</small></Card>
        <Card className="wallet-mini"><div className="wallet-mini-icon budget-icon"><BarChart3 size={17} /></div><span>{new Intl.DateTimeFormat('en-IN', { month: 'long' }).format(new Date(`${month}-01`))} spending</span><strong>{formatRupees(expenses)}</strong><small>{monthlyBudget ? `${formatRupees(Math.max(0, monthlyBudget.limitPaise - expenses))} budget remaining` : 'Set your monthly budget'}</small></Card>
      </div>
      <div className="dashboard-charts">
        <Card className="chart-card"><div className="card-heading"><div><h3>Spending this week</h3><p>Your last seven days at a glance</p></div><Link to="/reports" className="subtle-link">View reports <span>→</span></Link></div>
          <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={dailyData} margin={{ top: 12, right: 12, bottom: 0, left: -18 }}><CartesianGrid stroke="#29292b" vertical={false} /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 10 }} /><Tooltip cursor={{ fill: '#202022' }} contentStyle={{ background: '#18181a', border: '1px solid #333', borderRadius: 10 }} formatter={(value) => [formatRupees(Number(value) * 100), 'Spent']} /><Bar dataKey="amount" fill="#c6f432" radius={[5, 5, 0, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card className="chart-card category-chart-card"><div className="card-heading"><div><h3>Where it goes</h3><p>{monthTransactions.filter((item) => item.type === 'expense').length ? 'Expense categories this month' : 'No expenses recorded this month'}</p></div><Link to="/transactions" className="subtle-link">Details <span>→</span></Link></div>
          {expensesByCategory.length ? <div className="category-chart"><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={expensesByCategory} dataKey="value" nameKey="name" innerRadius={45} outerRadius={67} paddingAngle={3} stroke="none">{expensesByCategory.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}</Pie><Tooltip contentStyle={{ background: '#18181a', border: '1px solid #333', borderRadius: 10 }} formatter={(value) => formatRupees(Number(value) * 100)} /></PieChart></ResponsiveContainer><span className="donut-center">{formatRupees(expenses)}<small>spent</small></span></div><div className="legend-list">{expensesByCategory.map((entry, index) => <div key={entry.name}><span className="legend-key" style={{ backgroundColor: colors[index % colors.length] }} /><span className="legend-name">{entry.name}</span><strong>{formatRupees(entry.value * 100)}</strong></div>)}</div></div> : <div className="chart-empty">Add an expense to see your breakdown.</div>}
        </Card>
      </div>
      <Card className="recent-card">
        <div className="card-heading"><div><h3>Recent activity</h3><p>Your latest income and expenses</p></div><Link to="/transactions" className="subtle-link">All transactions <span>→</span></Link></div>
        <TransactionRows rows={recentRows} />
        <Pagination totalItems={snapshot.transactions.length} page={recentPage} pageSize={recentPageSize} onPageChange={setRecentPage} />
      </Card>
      <div className="dashboard-quick"><Link to="/add-transaction?type=expense" className="quick-action"><span className="quick-icon"><ArrowUpRight size={19} /></span><span><strong>Add an expense</strong><small>Record where money went</small></span><span className="quick-arrow">↗</span></Link><Link to="/add-transaction?type=income" className="quick-action"><span className="quick-icon income-quick"><ArrowDownLeft size={19} /></span><span><strong>Log income</strong><small>Record money received</small></span><span className="quick-arrow">↗</span></Link></div>
      <div className="month-summary"><span>Income this month <strong>{formatRupees(income)}</strong></span><span>Expenses this month <strong>{formatRupees(expenses)}</strong></span><span>Net flow <strong className={income >= expenses ? 'amount-income' : 'amount-expense'}>{formatRupees(income - expenses)}</strong></span></div>
    </div>
  );
}

function TransactionsPage() {
  const { data } = useFinance();
  const navigate = useNavigate();
  const snapshot = data!;
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [wallet, setWallet] = useState('all');
  const [sort, setSort] = useState<'date' | 'amount'>('date');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const filtered = useMemo(() => snapshot.transactions.filter((item) => {
    const matchesTab = tab === 'all' || (tab === 'income' && item.type === 'income') || (tab === 'expenses' && item.type === 'expense') || (tab === 'cash' && item.walletId === 'cash') || (tab === 'upi' && item.walletId === 'upi');
    const matchesQuery = `${item.title} ${item.category} ${item.description}`.toLowerCase().includes(query.toLowerCase());
    return matchesTab && matchesQuery && (category === 'all' || item.category === category) && (wallet === 'all' || item.walletId === wallet) && (!fromDate || item.date >= fromDate) && (!toDate || item.date <= toDate);
  }).sort((a, b) => sort === 'date' ? `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`) : b.amountPaise - a.amountPaise), [snapshot.transactions, tab, query, category, wallet, sort, fromDate, toDate]);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<TransactionRecord | null>(null);

  const remove = async (item: TransactionRecord) => {
    if (!window.confirm(`Delete “${item.title}”? Its wallet balance will be recalculated.`)) return;
    setError('');
    try { await deleteTransaction(item.id); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to delete transaction.'); }
  };
  const edit = (item: TransactionRecord) => navigate(`/add-transaction?id=${encodeURIComponent(item.id)}`);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visiblePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize);
  const tabs = [['all', 'All'], ['income', 'Income'], ['expenses', 'Expenses'], ['cash', 'Cash'], ['upi', 'Google Pay']];
  return (
    <div className="page-stack">
      <PageHeading title="Transactions" description={`${filtered.length} ${filtered.length === 1 ? 'record' : 'records'} in your local history.`} action={<Link className="button button-primary" to="/add-transaction"><Plus size={17} /> Add transaction</Link>} />
      {error && <Notice>{error}</Notice>}
      <Card className="transactions-panel">
        <div className="filter-toolbar">
          <div className="tabs">{tabs.map(([key, label]) => <button key={key} className={tab === key ? 'tab-active' : ''} onClick={() => { setTab(key); setPage(0); }}>{label}</button>)}</div>
            <div className="filter-row">
            <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search transactions" /></label>
            <Input className="date-filter" aria-label="Filter from date" label="From" type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(0); }} />
            <Input className="date-filter" aria-label="Filter to date" label="To" type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(0); }} />
            <select className="compact-select" value={category} onChange={(event) => { setCategory(event.target.value); setPage(0); }}><option value="all">All categories</option>{[...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES])].map((item) => <option key={item}>{item}</option>)}</select>
            <select className="compact-select" value={wallet} onChange={(event) => { setWallet(event.target.value); setPage(0); }}><option value="all">All wallets</option><option value="cash">Cash</option><option value="upi">Google Pay</option></select>
            <button className="sort-button" onClick={() => { setSort(sort === 'date' ? 'amount' : 'date'); setPage(0); }}><ArrowUpDown size={15} /> Sort: {sort === 'date' ? 'Date' : 'Amount'}</button>
          </div>
        </div>
        <TransactionRows rows={visible} onEdit={edit} onDelete={remove} onView={setDetail} />
        <Pagination totalItems={filtered.length} page={visiblePage} pageSize={pageSize} onPageChange={setPage} />
      </Card>
      {detail && <Modal title={detail.title} onClose={() => setDetail(null)}><div className="transaction-detail"><span className={`detail-amount amount-${detail.type}`}>{detail.type === 'income' ? '+' : '−'}{formatRupees(detail.amountPaise)}</span><div><span>Type</span><strong>{detail.type === 'income' ? 'Income' : 'Expense'}</strong></div><div><span>Category</span><strong>{detail.category}</strong></div><div><span>Wallet</span><strong>{walletText(detail.walletId)}</strong></div><div><span>Date & time</span><strong>{dateText(detail.date)} · {detail.time}</strong></div><div><span>Description</span><strong>{detail.description || '—'}</strong></div></div></Modal>}
    </div>
  );
}

function AddTransactionPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const editId = params.get('id');
  const existing = snapshot.transactions.find((item) => item.id === editId);
  const [type, setType] = useState<TransactionType>(existing?.type ?? (params.get('type') === 'income' ? 'income' : 'expense'));
  const [amount, setAmount] = useState(existing ? String(existing.amountPaise / 100) : '');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [walletId, setWalletId] = useState<WalletId>(existing?.walletId ?? 'cash');
  const [date, setDate] = useState(existing?.date ?? dateToday());
  const [time, setTime] = useState(existing?.time ?? timeNow());
  const [description, setDescription] = useState(existing?.description ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (existing) {
      setType(existing.type); setAmount(String(existing.amountPaise / 100)); setTitle(existing.title);
      setCategory(existing.category); setWalletId(existing.walletId); setDate(existing.date);
      setTime(existing.time); setDescription(existing.description);
    }
  }, [existing]);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const amountPaise = parseAmountToPaise(amount);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) { setError('Enter an amount greater than ₹0.'); return; }
    if (!title.trim()) { setError('Enter a transaction title.'); return; }
    setBusy(true);
    try {
      await saveTransaction({ type, amountPaise, title, category: category || categories[0], walletId, date, time, description }, editId ?? undefined);
      navigate(editId ? '/transactions' : '/dashboard');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save this transaction.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="page-stack">
      <PageHeading title={editId ? 'Edit transaction' : 'Add transaction'} description={editId ? 'Update your record. Wallet balances are adjusted automatically.' : 'Capture every rupee, quickly and accurately.'} />
      {editId && !existing ? <Notice>This transaction could not be found. It may have already been deleted.</Notice> : (
        <div className="transaction-form-layout">
          <Card className="form-card">
            <div className="type-switch"><button className={type === 'expense' ? 'type-active expense-active' : ''} onClick={() => { setType('expense'); setCategory(''); }}>Expense</button><button className={type === 'income' ? 'type-active income-active' : ''} onClick={() => { setType('income'); setCategory(''); }}>Income</button></div>
            {error && <Notice>{error}</Notice>}
            <form className="form-stack" onSubmit={(event) => void submit(event)}>
              <Input label="Amount (₹)" type="number" step="0.01" min="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus required />
              <Input label="Transaction title" placeholder={type === 'income' ? 'Money received from Papa' : 'Breakfast'} value={title} onChange={(event) => setTitle(event.target.value)} required />
              <div className="form-grid-two">
                <Select label="Category" value={category || categories[0]} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</Select>
                <Select label="Payment method" value={walletId} onChange={(event) => setWalletId(event.target.value as WalletId)}><option value="cash">Cash</option><option value="upi">Google Pay / UPI</option></Select>
                <Input label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
                <Input label="Time" type="time" value={time} onChange={(event) => setTime(event.target.value)} required />
              </div>
              <TextArea label="Description (optional)" placeholder="Add a note…" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
              <div className="form-actions"><Button type="submit" disabled={busy || (editId !== null && !existing)}>{busy ? 'Saving…' : editId ? 'Save changes' : `Save ${type}`} <Check size={17} /></Button><Link to="/transactions" className="button button-ghost">Cancel</Link></div>
            </form>
          </Card>
          <div className="form-side-note"><Card><div className="side-note-mark">{type === 'income' ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}</div><h3>{type === 'income' ? 'Money in' : 'Money out'}</h3><p>{type === 'income' ? 'Income adds to the selected wallet. Choose where the money landed.' : 'Expenses are deducted only from the wallet you select.'}</p><div className="side-note-balance"><span>{walletText(walletId)} available</span><strong>{formatRupees(balanceForWallet(snapshot.wallets, walletId))}</strong></div></Card><p className="microcopy">Stored locally in your browser. No bank or server connection is used.</p></div>
        </div>
      )}
    </div>
  );
}

function WalletsPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState<WalletId>('cash');
  const [to, setTo] = useState<WalletId>('upi');
  const [date, setDate] = useState(dateToday());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const cashTransactions = snapshot.transactions.filter((item) => item.walletId === 'cash');
  const upiTransactions = snapshot.transactions.filter((item) => item.walletId === 'upi');
  const totalCashIn = sumTransactions(cashTransactions.filter((item) => item.type === 'income'));
  const totalCashOut = sumTransactions(cashTransactions.filter((item) => item.type === 'expense'));
  const totalUpiIn = sumTransactions(upiTransactions.filter((item) => item.type === 'income'));
  const totalUpiOut = sumTransactions(upiTransactions.filter((item) => item.type === 'expense'));

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    try {
      await transferBetweenWallets({ fromWallet: from, toWallet: to, amountPaise: parseAmountToPaise(amount), date, note });
      setAmount(''); setNote('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Transfer failed.'); }
  };

  return (
    <div className="page-stack">
      <PageHeading title="Your wallets" description="Cash and Google Pay, tracked separately." />
      <div className="wallet-cards">
        <WalletCard title="Cash wallet" balance={balanceForWallet(snapshot.wallets, 'cash')} received={totalCashIn} spent={totalCashOut} kind="cash" />
        <WalletCard title="Google Pay" balance={balanceForWallet(snapshot.wallets, 'upi')} received={totalUpiIn} spent={totalUpiOut} kind="upi" />
      </div>
      <div className="wallets-lower">
        <Card className="transfer-card"><div className="card-heading"><div><h3>Move money</h3><p>Transfers change wallet balances, not income or expenses.</p></div><ArrowLeftRight size={18} /></div>
          {error && <Notice>{error}</Notice>}
          <form onSubmit={(event) => void submit(event)} className="form-stack">
            <div className="form-grid-two"><Select label="From" value={from} onChange={(event) => setFrom(event.target.value as WalletId)}><option value="cash">Cash</option><option value="upi">Google Pay</option></Select><Select label="To" value={to} onChange={(event) => setTo(event.target.value as WalletId)}><option value="upi">Google Pay</option><option value="cash">Cash</option></Select></div>
            <Input label="Amount (₹)" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required />
            <Input label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
            <Input label="Note (optional)" placeholder="e.g. ATM cash deposit" value={note} onChange={(event) => setNote(event.target.value)} />
            <Button type="submit"><ArrowLeftRight size={16} /> Transfer funds</Button>
          </form>
        </Card>
        <Card className="wallet-history"><div className="card-heading"><div><h3>Wallet activity</h3><p>Recent transfers and movements</p></div></div>
          {snapshot.transfers.length ? <div className="transfer-list">{snapshot.transfers.slice(0, 10).map((transfer) => <div className="transfer-row" key={transfer.id}><span className="transfer-icon"><ArrowLeftRight size={16} /></span><div><strong>{walletText(transfer.fromWallet)} → {walletText(transfer.toWallet)}</strong><small>{dateText(transfer.date)}{transfer.note ? ` · ${transfer.note}` : ''}</small></div><strong>{formatRupees(transfer.amountPaise)}</strong></div>)}</div> : <EmptyState title="No transfers yet" description="Move money between Cash and Google Pay when needed." />}
        </Card>
      </div>
      <Card className="recent-card"><div className="card-heading"><div><h3>Cash activity</h3><p>Transactions paid in cash</p></div></div><TransactionRows rows={cashTransactions.slice(0, 6)} /></Card>
      <Card className="recent-card"><div className="card-heading"><div><h3>Google Pay activity</h3><p>Transactions through UPI</p></div></div><TransactionRows rows={upiTransactions.slice(0, 6)} /></Card>
    </div>
  );
}

function WalletCard({ title, balance, received, spent, kind }: { title: string; balance: number; received: number; spent: number; kind: 'cash' | 'upi' }) {
  return <Card className={`wallet-large-card ${kind}-wallet`}><div className="wallet-large-top"><span className="wallet-large-icon">{kind === 'cash' ? <Wallet size={21} /> : 'G'}</span><span className="wallet-status">ACTIVE</span></div><span className="wallet-large-label">{title} balance</span><strong className="wallet-large-balance">{formatRupees(balance)}</strong><div className="wallet-stats"><div><span>Total received</span><strong>{formatRupees(received)}</strong></div><div><span>Total spent</span><strong>{formatRupees(spent)}</strong></div></div></Card>;
}

function BudgetPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [month, setMonth] = useState(getMonthKey());
  const existing = snapshot.budgets.find((budget) => budget.month === month);
  const [limit, setLimit] = useState(existing ? String(existing.limitPaise / 100) : '3000');
  const [categoryName, setCategoryName] = useState(EXPENSE_CATEGORIES[0]);
  const [categoryLimit, setCategoryLimit] = useState('');
  const [error, setError] = useState('');
  const monthExpenses = snapshot.transactions.filter((item) => item.type === 'expense' && item.date.startsWith(month));
  const spent = sumTransactions(monthExpenses);
  const limitPaise = Math.max(0, parseAmountToPaise(limit) || 0);
  const percent = limitPaise ? Math.min(100, Math.round((spent / limitPaise) * 100)) : 0;
  const daysInMonth = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const isCurrentMonth = month === getMonthKey();
  const elapsedDays = isCurrentMonth ? new Date().getDate() : daysInMonth;
  const dailyAverage = monthExpenses.length ? Math.round(spent / Math.max(1, elapsedDays)) : 0;
  const categoryRows = Object.entries(monthExpenses.reduce<Record<string, number>>((acc, item) => { acc[item.category] = (acc[item.category] ?? 0) + item.amountPaise; return acc; }, {}));

  useEffect(() => {
    const value = snapshot.budgets.find((budget) => budget.month === month);
    setLimit(value ? String(value.limitPaise / 100) : '3000');
  }, [month, snapshot.budgets]);

  useEffect(() => {
    const savedLimit = existing?.categoryLimits[categoryName];
    setCategoryLimit(savedLimit ? String(savedLimit / 100) : '');
  }, [categoryName, existing]);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    try {
      const currentLimits = existing?.categoryLimits ?? {};
      const nextLimits = { ...currentLimits };
      if (categoryLimit.trim()) nextLimits[categoryName] = parseAmountToPaise(categoryLimit);
      else delete nextLimits[categoryName];
      await saveBudget(month, parseAmountToPaise(limit), nextLimits);
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Budget could not be saved.'); }
  };

  return (
    <div className="page-stack">
      <PageHeading title="Budget planner" description="Set a flexible monthly guide and keep an eye on spending." action={<label className="month-picker"><span>Month</span><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>} />
      {error && <Notice>{error}</Notice>}
      <div className="budget-layout">
        <Card className="budget-main-card"><div className="budget-overview"><div><span className="eyebrow">MONTHLY SPENDING</span><strong>{formatRupees(spent)}</strong><span>of {formatRupees(limitPaise)} budget</span></div><div className="progress-ring" style={{ '--progress': `${percent}%` } as React.CSSProperties}><span>{percent}%</span></div></div>
          <div className="progress-track"><span className={percent > 100 ? 'progress-over' : ''} style={{ width: `${percent}%` }} /></div>
          <div className={`budget-message ${percent >= 100 ? 'budget-warning' : percent >= 80 ? 'budget-caution' : ''}`}>{percent >= 100 ? 'You’ve reached your monthly spending limit.' : percent >= 80 ? 'You’re approaching your monthly budget.' : `${formatRupees(Math.max(0, limitPaise - spent))} remaining in your budget.`}</div>
          <div className="budget-stats"><div><span>Spent to date</span><strong>{formatRupees(spent)}</strong></div><div><span>Daily average</span><strong>{formatRupees(dailyAverage)}</strong></div><div><span>Transactions</span><strong>{monthExpenses.length}</strong></div></div>
        </Card>
        <Card className="budget-form-card"><div className="card-heading"><div><h3>Set your budget</h3><p>A suggested starting point is ₹3,000.</p></div></div>
          <form className="form-stack" onSubmit={(event) => void submit(event)}><Input label="Monthly spending limit (₹)" type="number" min="0" step="0.01" inputMode="decimal" value={limit} onChange={(event) => setLimit(event.target.value)} required /><div className="form-divider" /><h4>Category limit (optional)</h4><Select label="Expense category" value={categoryName} onChange={(event) => setCategoryName(event.target.value)}>{EXPENSE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}</Select><Input label="Category limit (₹)" type="number" min="0" step="0.01" placeholder={existing?.categoryLimits[categoryName] ? String(existing.categoryLimits[categoryName] / 100) : 'Leave blank to remove'} value={categoryLimit} onChange={(event) => setCategoryLimit(event.target.value)} /><Button type="submit">Save budget</Button></form>
        </Card>
      </div>
      <Card className="category-budget-card"><div className="card-heading"><div><h3>Category spending</h3><p>Actual expenses recorded in {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01`))}</p></div></div>
        {categoryRows.length ? <div className="category-budget-list">{categoryRows.sort((a, b) => b[1] - a[1]).map(([name, value]) => { const cap = existing?.categoryLimits[name] ?? 0; const ratio = cap ? Math.min(100, Math.round(value / cap * 100)) : 0; return <div className="category-budget-row" key={name}><div><strong>{name}</strong><span>{formatRupees(value)}{cap ? ` / ${formatRupees(cap)}` : ''}</span></div><div className="progress-track"><span style={{ width: `${cap ? ratio : Math.min(100, Math.round(value / Math.max(1, limitPaise) * 100))}%` }} /></div>{cap && ratio >= 80 && <small className="warning-text">{ratio >= 100 ? 'Limit reached' : 'Near category limit'}</small>}</div>; })}</div> : <EmptyState title="Nothing to budget yet" description="Your category totals will appear after you record expenses." />}
      </Card>
    </div>
  );
}

function SavingsPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<SavingsGoalRecord | null>(null);
  const [movementGoal, setMovementGoal] = useState<SavingsGoalRecord | null>(null);
  const [movementType, setMovementType] = useState<'allocate' | 'withdraw'>('allocate');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementWallet, setMovementWallet] = useState<WalletId>('cash');
  const [movementDate, setMovementDate] = useState(dateToday());
  const [busy, setBusy] = useState(false);

  const goalTotal = (goalId: string) => snapshot.savingsMovements
    .filter((movement) => movement.goalId === goalId)
    .reduce((sum, movement) => sum + (movement.type === 'allocate' ? movement.amountPaise : -movement.amountPaise), 0);
  const totalSaved = snapshot.goals.reduce((sum, goal) => sum + goalTotal(goal.id), 0);

  const resetGoal = () => { setName(''); setTarget(''); setTargetDate(''); setDescription(''); setEditing(null); };
  const submitGoal = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    try {
      const input = { name, targetPaise: parseAmountToPaise(target), targetDate, description };
      if (editing) await updateSavingsGoal({ ...editing, ...input });
      else await createSavingsGoal(input);
      resetGoal();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Goal could not be saved.'); }
  };
  const submitMovement = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      if (!movementGoal) return;
      await moveSavings({ goalId: movementGoal.id, type: movementType, amountPaise: parseAmountToPaise(movementAmount), walletId: movementWallet, date: movementDate });
      setMovementAmount(''); setMovementGoal(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Savings movement could not be saved.'); }
    finally { setBusy(false); }
  };
  const removeGoal = async (goal: SavingsGoalRecord) => {
    if (!window.confirm(`Delete “${goal.name}”? Its remaining savings will be returned to the original wallet(s).`)) return;
    try { await deleteSavingsGoal(goal.id); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Goal could not be deleted.'); }
  };

  return (
    <div className="page-stack">
      <PageHeading title="Savings goals" description="Savings only count when you choose to set money aside." />
      {error && <Notice>{error}</Notice>}
      <div className="savings-summary"><Card className="savings-total"><span>TOTAL SAVED INTENTIONALLY</span><strong>{formatRupees(totalSaved)}</strong><small>Across {snapshot.goals.length} active {snapshot.goals.length === 1 ? 'goal' : 'goals'}</small><div className="savings-decoration">✳</div></Card><Card className="savings-note"><div className="savings-note-icon"><HandCoins size={19} /></div><div><h3>Saving is a choice</h3><p>Unspent money stays in your wallet. Allocate money to a goal to count it as savings. Withdrawals return funds to your chosen wallet.</p></div></Card></div>
      <div className="savings-content">
        <Card className="goal-form-card"><div className="card-heading"><div><h3>{editing ? 'Edit goal' : 'Create a goal'}</h3><p>Give your money something to work toward.</p></div>{editing && <button className="icon-button" onClick={resetGoal} aria-label="Cancel editing"><X size={17} /></button>}</div>
          <form className="form-stack" onSubmit={(event) => void submitGoal(event)}><Input label="Goal name" placeholder="e.g. Emergency fund" value={name} onChange={(event) => setName(event.target.value)} required /><Input label="Target amount (₹)" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={target} onChange={(event) => setTarget(event.target.value)} required /><Input label="Target date (optional)" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /><TextArea label="Description (optional)" rows={2} placeholder="What are you saving for?" value={description} onChange={(event) => setDescription(event.target.value)} /><Button type="submit">{editing ? 'Update goal' : 'Create savings goal'}</Button></form>
        </Card>
        <div className="goal-list">
          {snapshot.goals.length ? snapshot.goals.map((goal) => {
            const saved = goalTotal(goal.id);
            const progress = Math.min(100, Math.round(saved / goal.targetPaise * 100));
            const history = snapshot.savingsMovements.filter((movement) => movement.goalId === goal.id).slice(0, 5);
            return <Card className="goal-card" key={goal.id}><div className="goal-card-top"><div className="goal-badge"><PiggyIcon /></div><div className="goal-actions"><button className="icon-button" aria-label="Edit savings goal" onClick={() => { setEditing(goal); setName(goal.name); setTarget(String(goal.targetPaise / 100)); setTargetDate(goal.targetDate); setDescription(goal.description); }}><Pencil size={15} /></button><button className="icon-button danger-icon" aria-label="Delete savings goal" onClick={() => void removeGoal(goal)}><Trash2 size={15} /></button></div></div><div className="goal-name-row"><div><h3>{goal.name}</h3>{goal.targetDate && <span>Target {dateText(goal.targetDate)}</span>}</div><span className="goal-progress-number">{progress}%</span></div><div className="goal-amounts"><strong>{formatRupees(saved)}</strong><span>of {formatRupees(goal.targetPaise)}</span></div><div className="progress-track"><span style={{ width: `${progress}%` }} /></div>{goal.description && <p className="goal-description">{goal.description}</p>}<div className="goal-buttons"><Button onClick={() => { setMovementGoal(goal); setMovementType('allocate'); }}><Plus size={16} /> Add savings</Button><Button variant="secondary" onClick={() => { setMovementGoal(goal); setMovementType('withdraw'); }}>Withdraw</Button></div>{history.length > 0 && <div className="goal-history">{history.map((movement) => <div key={movement.id}><span>{movement.type === 'allocate' ? 'Added' : 'Withdrawn'} · {dateText(movement.date)}</span><strong className={movement.type === 'allocate' ? 'amount-income' : 'amount-expense'}>{movement.type === 'allocate' ? '+' : '−'}{formatRupees(movement.amountPaise)}</strong></div>)}</div>}</Card>;
          }) : <Card><EmptyState title="Give a goal a name" description="Create an emergency fund, plan a purchase, or start a personal savings goal." /></Card>}
        </div>
      </div>
      {movementGoal && <Modal title={movementType === 'allocate' ? `Add to ${movementGoal.name}` : `Withdraw from ${movementGoal.name}`} onClose={() => setMovementGoal(null)}>
        {error && <Notice>{error}</Notice>}
        <p className="modal-description">{movementType === 'allocate' ? 'Money is moved from a wallet into this goal. It is not recorded as an expense.' : `Available in this goal: ${formatRupees(goalTotal(movementGoal.id))}.`}</p>
        <form className="form-stack" onSubmit={(event) => void submitMovement(event)}><Input label="Amount (₹)" type="number" min="0.01" step="0.01" inputMode="decimal" value={movementAmount} onChange={(event) => setMovementAmount(event.target.value)} required /><Select label={movementType === 'allocate' ? 'Take from wallet' : 'Return to wallet'} value={movementWallet} onChange={(event) => setMovementWallet(event.target.value as WalletId)}><option value="cash">Cash · {formatRupees(balanceForWallet(snapshot.wallets, 'cash'))}</option><option value="upi">Google Pay · {formatRupees(balanceForWallet(snapshot.wallets, 'upi'))}</option></Select><Input label="Date" type="date" value={movementDate} onChange={(event) => setMovementDate(event.target.value)} required /><Button type="submit" disabled={busy}>{busy ? 'Saving…' : movementType === 'allocate' ? 'Allocate savings' : 'Withdraw savings'}</Button></form>
      </Modal>}
    </div>
  );
}

function PiggyIcon() { return <span className="piggy-emoji">✳</span>; }

function BorrowLendPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('lent');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState<WalletId>('cash');
  const [date, setDate] = useState(dateToday());
  const [purpose, setPurpose] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [repayRecord, setRepayRecord] = useState<BorrowLendRecord | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayWallet, setRepayWallet] = useState<WalletId>('cash');
  const [repayDate, setRepayDate] = useState(dateToday());
  const [busy, setBusy] = useState(false);
  const lent = snapshot.borrowLend.filter((record) => record.direction === 'lent');
  const borrowed = snapshot.borrowLend.filter((record) => record.direction === 'borrowed');
  const pendingLent = lent.reduce((sum, record) => sum + record.pendingPaise, 0);
  const pendingBorrowed = borrowed.reduce((sum, record) => sum + record.pendingPaise, 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    try {
      await createBorrowLend({ direction, person, amountPaise: parseAmountToPaise(amount), walletId, date, purpose, description });
      setPerson(''); setAmount(''); setPurpose(''); setDescription('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Record could not be saved.'); }
  };
  const submitRepayment = async (event: FormEvent) => {
    event.preventDefault(); if (!repayRecord) return; setBusy(true); setError('');
    try {
      await addRepayment({ recordId: repayRecord.id, amountPaise: parseAmountToPaise(repayAmount), walletId: repayWallet, date: repayDate });
      setRepayRecord(null); setRepayAmount('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Repayment could not be recorded.'); }
    finally { setBusy(false); }
  };
  const removeRecord = async (record: BorrowLendRecord) => {
    if (!window.confirm(`Delete the ${record.direction === 'lent' ? 'lending' : 'borrowing'} record for ${record.person}? Its repayment history will also be deleted and wallet balances adjusted.`)) return;
    setError('');
    try { await deleteBorrowLendRecord(record.id); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to delete borrow/lend record.'); }
  };

  return (
    <div className="page-stack">
      <PageHeading title="Borrow & lend" description="Keep personal loans separate from your regular income and expenses." />
      {error && <Notice>{error}</Notice>}
      <div className="metrics-grid metrics-two"><Metric label="Money owed to you" value={formatRupees(pendingLent)} note="Outstanding lent balance" icon={ArrowDownLeft} tone="lime" /><Metric label="Money you owe" value={formatRupees(pendingBorrowed)} note="Outstanding borrowed balance" icon={ArrowUpRight} /></div>
      <div className="debt-layout">
        <Card className="debt-form-card"><div className="type-switch"><button className={direction === 'lent' ? 'type-active income-active' : ''} onClick={() => setDirection('lent')}>I lent money</button><button className={direction === 'borrowed' ? 'type-active expense-active' : ''} onClick={() => setDirection('borrowed')}>I borrowed money</button></div><div className="card-heading"><div><h3>{direction === 'lent' ? 'Record money given' : 'Record money received'}</h3><p>{direction === 'lent' ? 'This amount leaves your wallet and is tracked as receivable.' : 'Track the amount you owe without adding it to your wallet balance.'}</p></div></div>
          <form className="form-stack" onSubmit={(event) => void submit(event)}><Input label="Person name" placeholder="Who was involved?" value={person} onChange={(event) => setPerson(event.target.value)} required /><Input label="Amount (₹)" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required /><div className="form-grid-two"><Select label="Wallet" value={walletId} onChange={(event) => setWalletId(event.target.value as WalletId)}><option value="cash">Cash</option><option value="upi">Google Pay</option></Select><Input label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></div><Input label="Purpose" placeholder="e.g. Shared dinner" value={purpose} onChange={(event) => setPurpose(event.target.value)} /><TextArea label="Description (optional)" rows={2} placeholder="Add details" value={description} onChange={(event) => setDescription(event.target.value)} /><Button type="submit">Save {direction === 'lent' ? 'money given' : 'money borrowed'}</Button></form>
        </Card>
        <div className="debt-lists"><DebtList title="Money given" caption="People who owe you" records={lent} onRepay={(record) => { setRepayRecord(record); setRepayAmount(String(record.pendingPaise / 100)); }} onDelete={(record) => void removeRecord(record)} /><DebtList title="Money borrowed" caption="People you need to repay" records={borrowed} onRepay={(record) => { setRepayRecord(record); setRepayAmount(String(record.pendingPaise / 100)); }} onDelete={(record) => void removeRecord(record)} /></div>
      </div>
      {repayRecord && <Modal title={repayRecord.direction === 'lent' ? `Record repayment from ${repayRecord.person}` : `Repay ${repayRecord.person}`} onClose={() => setRepayRecord(null)}>
        <p className="modal-description">Pending amount: <strong>{formatRupees(repayRecord.pendingPaise)}</strong>. Each repayment is saved in its own history.</p>
        <form className="form-stack" onSubmit={(event) => void submitRepayment(event)}><Input label="Repayment amount (₹)" type="number" min="0.01" max={repayRecord.pendingPaise / 100} step="0.01" inputMode="decimal" value={repayAmount} onChange={(event) => setRepayAmount(event.target.value)} required /><Select label="Wallet" value={repayWallet} onChange={(event) => setRepayWallet(event.target.value as WalletId)}><option value="cash">Cash</option><option value="upi">Google Pay</option></Select><Input label="Date" type="date" value={repayDate} onChange={(event) => setRepayDate(event.target.value)} required /><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save repayment'}</Button></form>
      </Modal>}
    </div>
  );
}

function DebtList({ title, caption, records, onRepay, onDelete }: { title: string; caption: string; records: BorrowLendRecord[]; onRepay: (record: BorrowLendRecord) => void; onDelete: (record: BorrowLendRecord) => void }) {
  const { data } = useFinance();
  const repayments = data!.repayments;
  return <Card className="debt-list-card"><div className="card-heading"><div><h3>{title}</h3><p>{caption}</p></div><HandCoins size={18} /></div>
    {records.length ? <div className="debt-record-list">{records.map((record) => {
      const recordRepayments = repayments.filter((repayment) => repayment.recordId === record.id);
      const status = record.pendingPaise === 0 ? 'Fully paid' : record.pendingPaise === record.amountPaise ? 'Pending' : 'Partially paid';
      const statusClass = record.pendingPaise === 0 ? 'status-paid' : record.pendingPaise === record.amountPaise ? 'status-pending' : 'status-partial';
      return <div className="debt-record" key={record.id}><div className="debt-person"><div className="avatar debt-avatar">{record.person.slice(0, 1).toUpperCase()}</div><div><strong>{record.person}</strong><small>{record.purpose || 'Personal loan'} · {dateText(record.date)}</small></div><span className={`status-pill ${statusClass}`}>{status}</span><button className="icon-button danger-icon debt-delete-button" aria-label={`Delete ${record.direction} record for ${record.person}`} title="Delete record" onClick={() => onDelete(record)}><Trash2 size={15} /></button></div><div className="debt-amounts"><span>Original <strong>{formatRupees(record.amountPaise)}</strong></span><span>Pending <strong>{formatRupees(record.pendingPaise)}</strong></span></div>{record.pendingPaise > 0 && <Button variant="secondary" className="repay-button" onClick={() => onRepay(record)}>Record repayment</Button>}{recordRepayments.length > 0 && <details className="repayment-details"><summary>{recordRepayments.length} repayment{recordRepayments.length > 1 ? 's' : ''}</summary>{recordRepayments.map((repayment) => <div key={repayment.id}><span>{dateText(repayment.date)}</span><strong>{formatRupees(repayment.amountPaise)}</strong></div>)}</details>}</div>;
    })}</div> : <EmptyState title={`No ${title.toLowerCase()} records`} description="Add a record to keep track of the amount and its repayments." />}
  </Card>;
}

function ReportsPage() {
  const { data } = useFinance();
  const snapshot = data!;
  const [fromDate, setFromDate] = useState(`${getMonthKey()}-01`);
  const [toDate, setToDate] = useState(dateToday());
  const filtered = snapshot.transactions.filter((item) => item.date >= fromDate && item.date <= toDate);
  const expenses = filtered.filter((item) => item.type === 'expense');
  const incomes = filtered.filter((item) => item.type === 'income');
  const expenseTotal = sumTransactions(expenses);
  const incomeTotal = sumTransactions(incomes);
  const byCategory = Object.entries(expenses.reduce<Record<string, number>>((acc, item) => { acc[item.category] = (acc[item.category] ?? 0) + item.amountPaise; return acc; }, {}))
    .map(([name, value]) => ({ name, amount: value / 100 })).sort((a, b) => b.amount - a.amount);
  const cashSpend = sumTransactions(expenses.filter((item) => item.walletId === 'cash'));
  const upiSpend = sumTransactions(expenses.filter((item) => item.walletId === 'upi'));
  const daysCount = Math.max(1, Math.floor((new Date(`${toDate}T00:00:00`).getTime() - new Date(`${fromDate}T00:00:00`).getTime()) / 86_400_000) + 1);
  const fatherIncome = sumTransactions(incomes.filter((item) => item.category === 'Father'));
  const saved = snapshot.savingsMovements.reduce((sum, item) => sum + (item.type === 'allocate' ? item.amountPaise : -item.amountPaise), 0);
  const categoryColors = ['#c6f432', '#8cae27', '#60791f', '#405117', '#28340d', '#a8c94b', '#d2e89a'];
  const setPeriod = (period: 'today' | 'week' | 'month') => {
    const today = new Date();
    const end = localDateKey(today);
    if (period === 'today') setFromDate(end);
    else if (period === 'week') {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      setFromDate(localDateKey(start));
    } else {
      setFromDate(`${getMonthKey(today)}-01`);
    }
    setToDate(end);
  };

  const exportCsv = () => {
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const lines = [
      ['Date', 'Time', 'Type', 'Title', 'Category', 'Wallet', 'Amount (INR)', 'Description'],
      ...filtered.map((item) => [item.date, item.time, item.type, item.title, item.category, walletText(item.walletId), (item.amountPaise / 100).toFixed(2), item.description]),
    ];
    const csv = lines.map((row) => row.map((field) => escape(String(field))).join(',')).join('\r\n');
    downloadBlob(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), `moneta-report-${fromDate}-to-${toDate}.csv`);
  };
  const exportPdf = () => window.print();

  return (
    <div className="page-stack report-page">
      <PageHeading title="Reports & analytics" description="Patterns and totals built from your saved records."
        action={<div className="report-actions"><Button variant="secondary" onClick={exportCsv}><Download size={16} /> Export CSV</Button><Button onClick={exportPdf}><FileText size={16} /> Print / PDF</Button></div>} />
      <Card className="report-filter"><div className="report-filter-label"><span className="eyebrow">REPORT PERIOD</span><small>Choose the dates to include in transaction reports.</small></div><div className="report-quick-periods"><button onClick={() => setPeriod('today')}>Today</button><button onClick={() => setPeriod('week')}>7 days</button><button onClick={() => setPeriod('month')}>This month</button></div><Input label="From" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /><Input label="To" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></Card>
      <div className="metrics-grid metrics-four"><Metric label="Income" value={formatRupees(incomeTotal)} note="Selected date range" icon={TrendingUp} tone="lime" /><Metric label="Expenses" value={formatRupees(expenseTotal)} note="Selected date range" icon={TrendingDown} tone="red" /><Metric label="Average daily spend" value={formatRupees(Math.round(expenseTotal / daysCount))} note={`${daysCount} calendar days`} icon={BarChart3} /><Metric label="Received from Father" value={formatRupees(fatherIncome)} note="Selected date range" icon={ArrowDownLeft} /></div>
      <div className="reports-grid">
        <Card className="chart-card report-chart"><div className="card-heading"><div><h3>Category-wise spending</h3><p>Expenses in the selected period</p></div></div>
          {byCategory.length ? <div className="report-category-layout"><div className="report-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byCategory} dataKey="amount" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3} stroke="none">{byCategory.map((_, index) => <Cell key={index} fill={categoryColors[index % categoryColors.length]} />)}</Pie><Tooltip formatter={(value) => formatRupees(Number(value) * 100)} contentStyle={{ background: '#18181a', border: '1px solid #333', borderRadius: 10 }} /></PieChart></ResponsiveContainer><span className="donut-center">{formatRupees(expenseTotal)}<small>spent</small></span></div><div className="legend-list">{byCategory.map((item, index) => <div key={item.name}><span className="legend-key" style={{ backgroundColor: categoryColors[index % categoryColors.length] }} /><span className="legend-name">{item.name}</span><strong>{formatRupees(item.amount * 100)}</strong></div>)}</div></div> : <EmptyState title="No expenses in this period" description="Try a different date range or add a transaction." />}
        </Card>
        <Card className="chart-card report-chart"><div className="card-heading"><div><h3>Cash vs Google Pay</h3><p>Spending by payment wallet</p></div></div><div className="cash-upi-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: 'Cash', amount: cashSpend / 100 }, { name: 'Google Pay', amount: upiSpend / 100 }]} margin={{ top: 12, right: 12, bottom: 0, left: -12 }}><CartesianGrid stroke="#29292b" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 10 }} /><Tooltip formatter={(value) => [formatRupees(Number(value) * 100), 'Spent']} contentStyle={{ background: '#18181a', border: '1px solid #333', borderRadius: 10 }} /><Bar dataKey="amount" fill="#c6f432" radius={[6, 6, 0, 0]} maxBarSize={54} /></BarChart></ResponsiveContainer></div><div className="wallet-report-totals"><span>Cash <strong>{formatRupees(cashSpend)}</strong></span><span>Google Pay <strong>{formatRupees(upiSpend)}</strong></span></div></Card>
        <Card className="chart-card report-chart report-flow"><div className="card-heading"><div><h3>Income vs expenses</h3><p>Selected date range totals</p></div></div><div className="flow-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: 'Selected period', Income: incomeTotal / 100, Expenses: expenseTotal / 100 }]} margin={{ top: 12, right: 12, bottom: 0, left: -10 }}><CartesianGrid stroke="#29292b" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: '#85858a', fontSize: 10 }} /><Tooltip formatter={(value) => formatRupees(Number(value) * 100)} contentStyle={{ background: '#18181a', border: '1px solid #333', borderRadius: 10 }} /><Bar dataKey="Income" fill="#c6f432" radius={[5, 5, 0, 0]} /><Bar dataKey="Expenses" fill="#e38b72" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="chart-legend"><span><i className="legend-key" style={{ background: '#c6f432' }} /> Income</span><span><i className="legend-key" style={{ background: '#e38b72' }} /> Expenses</span></div></Card>
        <Card className="savings-report-card"><div className="card-heading"><div><h3>Savings overview</h3><p>Intentional allocations only</p></div><PiggyIcon /></div><strong>{formatRupees(saved)}</strong><small>allocated to {snapshot.goals.length} {snapshot.goals.length === 1 ? 'goal' : 'goals'}</small><div className="report-goals">{snapshot.goals.slice(0, 4).map((goal) => { const goalSaved = snapshot.savingsMovements.filter((item) => item.goalId === goal.id).reduce((sum, item) => sum + (item.type === 'allocate' ? item.amountPaise : -item.amountPaise), 0); return <div key={goal.id}><span>{goal.name}</span><strong>{Math.min(100, Math.round(goalSaved / goal.targetPaise * 100))}%</strong></div>; })}</div></Card>
      </div>
      <Card className="recent-card report-transactions"><div className="card-heading"><div><h3>Report transactions</h3><p>{filtered.length} records · {fromDate} to {toDate}</p></div></div><TransactionRows rows={filtered.slice(0, 12)} /></Card>
      <p className="report-footnote">All report totals are generated from your local IndexedDB records. Print / PDF opens your browser’s print dialog; select “Save as PDF”.</p>
    </div>
  );
}

function SettingsPage() {
  const { user, logout, refreshUser, updateProfile, updatePassword, storagePersistence } = useAuth();
  const { data } = useFinance();
  const navigate = useNavigate();
  const snapshot = data!;
  const [name, setName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [lastBackup, setLastBackup] = useState(localStorage.getItem('moneta-last-backup') ?? '');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(user?.fullName ?? '');
    setEmail(user?.email ?? '');
  }, [user]);

  const saveUserProfile = async (event: FormEvent) => {
    event.preventDefault(); setNotice(''); setError('');
    try {
      const result = await updateProfile({ fullName: name, email });
      await refreshUser();
      setNotice(result.emailVerificationSent
        ? 'Name updated. Confirm the email verification link before the new email becomes active.'
        : 'Profile updated.');
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Profile could not be updated.'); }
  };
  const savePassword = async (event: FormEvent) => {
    event.preventDefault(); setNotice(''); setError('');
    if (newPassword !== confirmPassword) { setError('New passwords do not match.'); return; }
    try {
      await updatePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setNotice('Password changed successfully.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Password could not be changed.'); }
  };
  const downloadBackup = async () => {
    setNotice(''); setError('');
    try {
      const backup = await createBackup();
      downloadJson(backup, `moneta-backup-${dateToday()}.json`);
      const timestamp = new Date().toISOString();
      localStorage.setItem('moneta-last-backup', timestamp);
      setLastBackup(timestamp);
      setNotice('Your financial backup has been downloaded. Store it somewhere safe.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Backup could not be created.'); }
  };
  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(''); setNotice('');
    try {
      const backup = JSON.parse(await file.text()) as unknown;
      if (!window.confirm('Restoring this backup will replace all current financial records. Continue?')) return;
      await restoreBackup(backup);
      setNotice('Backup restored successfully.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This backup could not be restored.'); }
    finally { event.target.value = ''; }
  };
  const clearData = async () => {
    const confirmed = window.prompt('This permanently deletes all financial records from this browser. Type DELETE to confirm.');
    if (confirmed !== 'DELETE') return;
    try {
      await clearFinancialData();
      setNotice('Financial data has been cleared. Your Firebase account remains.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Data could not be cleared.'); }
  };

  const signOut = async () => {
    setError('');
    try { await logout(); navigate('/login', { replace: true }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not sign out.'); }
  };
  const storageNotice = storagePersistence === 'persistent'
    ? 'This browser has marked Moneta storage as persistent. This helps protect against automatic cleanup, but does not prevent clearing site data, uninstalling the browser, or losing the device. Keep a backup.'
    : storagePersistence === 'checking'
      ? ''
      : 'This browser could not guarantee persistent storage. Export a backup regularly; clearing site data or losing the device can erase local financial records.';
  return (
    <div className="page-stack settings-page">
      <PageHeading title="Settings" description="Manage Firebase sign-in, local preferences, and device data." />
      {error && <Notice>{error}</Notice>}{notice && <Notice type="success">{notice}</Notice>}
      <div className="settings-layout">
        <div className="settings-sections">
          <Card className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Settings size={17} /></span><div><h3>Profile</h3><p>Your Firebase account details</p></div></div><form className="settings-form" onSubmit={(event) => void saveUserProfile(event)}><Input label="Full name" value={name} onChange={(event) => setName(event.target.value)} required /><Input label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /><Button type="submit">Save profile</Button></form></Card>
          <Card className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Shield size={17} /></span><div><h3>Security</h3><p>Change your Firebase account password</p></div></div><form className="settings-form" onSubmit={(event) => void savePassword(event)}><Input label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /><div className="form-grid-two"><Input label="New password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required /><Input label="Confirm new password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required /></div><Button type="submit">Update password</Button></form><p className="security-warning">Firebase manages login credentials. Password reset uses an email link; finance records remain local to this browser.</p></Card>
          <Card className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Wallet size={17} /></span><div><h3>Preferences</h3><p>Personalize your Moneta workspace</p></div></div><div className="preference-row"><div><strong>Appearance</strong><small>Choose a light or dark interface</small></div><div className="segmented-control"><button className={snapshot.settings?.theme !== 'light' ? 'selected' : ''} onClick={() => void updateSettings({ theme: 'dark' })}>Dark</button><button className={snapshot.settings?.theme === 'light' ? 'selected' : ''} onClick={() => void updateSettings({ theme: 'light' })}>Light</button></div></div>          <div className="preference-row"><div><strong>Date format</strong><small>Choose how transaction dates are shown</small></div><select className="compact-select" value={snapshot.settings?.dateFormat ?? 'DD/MM/YYYY'} onChange={(event) => void updateSettings({ dateFormat: event.target.value as 'DD/MM/YYYY' | 'MM/DD/YYYY' })}><option value="DD/MM/YYYY">DD/MM/YYYY</option><option value="MM/DD/YYYY">MM/DD/YYYY</option></select></div><div className="preference-row"><div><strong>Currency</strong><small>Financial values use Indian Rupees</small></div><span className="currency-badge">INR&nbsp; ₹</span></div><div className="preference-row"><div><strong>Notifications</strong><small>Enable or disable local reminder preference</small></div><button role="switch" aria-checked={snapshot.settings?.notifications ?? true} className={`switch ${snapshot.settings?.notifications ?? true ? 'switch-on' : ''}`} onClick={() => void updateSettings({ notifications: !(snapshot.settings?.notifications ?? true) })}><span /></button></div></Card>
          <Card className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Download size={17} /></span><div><h3>Backup & restore</h3><p>Keep a portable copy of your financial records</p></div></div><div className="backup-warning"><Shield size={17} /><span>Data lives in this browser. Clearing site storage or losing this device can erase it. Your backup does not include your login credentials.</span></div>{storageNotice && <Notice type={storagePersistence === 'persistent' ? 'success' : 'info'}>{storageNotice}</Notice>}<div className="backup-actions"><Button onClick={() => void downloadBackup()}><Download size={16} /> Export complete backup</Button><Button variant="secondary" onClick={() => importRef.current?.click()}><FileText size={16} /> Restore from backup</Button><input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void importBackup(event)} /></div><small className="last-backup">{lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString('en-IN')}` : 'No backup recorded on this device yet.'}</small><div className="backup-subline"><span>Records currently stored</span><strong>{snapshot.transactions.length} transactions · {snapshot.goals.length} goals · {snapshot.borrowLend.length} loans</strong></div></Card>
          <Card className="settings-card danger-zone"><div className="settings-card-heading"><span className="settings-icon danger-settings-icon"><Trash2 size={17} /></span><div><h3>Clear financial data</h3><p>Delete records while keeping your Firebase account</p></div></div><p>This removes transactions, wallet transfers, savings goals, budgets, and borrowing/lending records from this browser. This cannot be undone.</p><Button variant="danger" onClick={() => void clearData()}><Trash2 size={16} /> Clear all financial data</Button></Card>
        </div>
        <aside className="settings-side"><Card className="local-account-card"><div className="account-avatar">{user?.fullName.slice(0, 1).toUpperCase()}</div><span className="eyebrow">FIREBASE ACCOUNT</span><h3>{user?.fullName}</h3><p>{user?.email}</p><div className="local-account-status"><i /> Signed in</div></Card><Card className="settings-signout"><div><h3>Finished for now?</h3><p>Sign out of Firebase on this browser.</p></div><Button variant="secondary" onClick={() => void signOut()}><LogOut size={16} /> Sign out</Button></Card><p className="local-disclaimer">Financial information stays in this browser’s IndexedDB. Only login authentication is sent to Firebase.</p></aside>
      </div>
    </div>
  );
}
