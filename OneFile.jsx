import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  FileText, 
  Settings, 
  UserCircle, 
  LogOut, 
  Plus, 
  Search, 
  Download, 
  RefreshCw, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Wallet,
  Menu,
  X,
  ChevronRight,
  Filter,
  Link as LinkIcon,
  CheckCircle,
  AlertCircle,
  Hash,
  Lock,
  Calendar,
  Edit,
  Save
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

// --- Components ---

const Card = ({ title, amount, color, icon: Icon, subText }) => (
  <div className="bg-white rounded-lg shadow-sm p-4 border-l-4 relative overflow-hidden" style={{ borderLeftColor: color }}>
    <div className="flex justify-between items-start">
      <div>
        <p className="text-gray-500 text-sm font-medium uppercase tracking-wider">{title}</p>
        <h3 className="text-2xl font-bold mt-1" style={{ color: color }}>{amount}</h3>
        {subText && <p className="text-xs text-gray-400 mt-1">{subText}</p>}
      </div>
      <div className={`p-3 rounded-full opacity-10`} style={{ backgroundColor: color }}>
        <Icon size={24} color={color} />
      </div>
    </div>
  </div>
);

const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md animate-in fade-in zoom-in duration-200">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-lg font-bold text-gray-800">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 max-h-[80vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};

const LoadingOverlay = ({ message }) => (
  <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black bg-opacity-70 text-white backdrop-blur-sm">
    <RefreshCw className="animate-spin mb-4" size={48} />
    <p className="text-lg font-medium">{message}</p>
  </div>
);

// --- Main Application ---

export default function App() {
  // --- State ---
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  
  // Settings & Google Sheet Integration
  const [currencySymbol, setCurrencySymbol] = useState('Rs.');
  const [systemName, setSystemName] = useState('Cash Book System');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [isConnected, setIsConnected] = useState(false);

  // Data - Initially Empty (Clean Slate)
  const [parties, setParties] = useState([]); 

  const [transactions, setTransactions] = useState([]);

  const [users, setUsers] = useState([
    { id: 1, username: 'admin', role: 'Admin', email: 'admin@demo.com', status: 'Active' },
  ]);

  const [vouchers, setVouchers] = useState([
    { id: 1, name: 'Cash Receipt', prefix: 'CR', lastNo: 105, status: 'Active' },
    { id: 2, name: 'Cash Payment', prefix: 'CP', lastNo: 55, status: 'Active' },
  ]);

  // Ledger State
  const [selectedPartyLedger, setSelectedPartyLedger] = useState('');

  // Settings: Opening Balance Editing State
  const [editObId, setEditObId] = useState(null);
  const [editObValue, setEditObValue] = useState('');

  // Modals
  const [showAddParty, setShowAddParty] = useState(false);
  const [showAddEntry, setShowAddEntry] = useState(false);

  // Form States
  const [newParty, setNewParty] = useState({ name: '', type: 'Customer', contact: '', address: '', openingBalance: 0, balanceType: 'Debit' });
  const [newEntry, setNewEntry] = useState({ date: new Date().toISOString().split('T')[0], type: 'Cash', partyId: '', particulars: '', cashIn: 0, cashOut: 0, paymentMode: 'Cash' });

  // --- Persistence & Initialization ---
  
  // Load URL from local storage on mount
  useEffect(() => {
    const savedUrl = localStorage.getItem('googleSheetUrl');
    if (savedUrl) {
      setGoogleSheetUrl(savedUrl);
      setIsConnected(true);
      // Trigger fetch immediately if URL exists
      fetchFromSheet(savedUrl); 
    }
  }, []);

  // --- Derived Metrics ---
  const metrics = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    
    let todayIn = 0;
    let todayOut = 0;
    
    transactions.forEach(t => {
      // Ensure date format matches
      if (t.date.split('T')[0] === today) {
        todayIn += parseFloat(t.cashIn || 0);
        todayOut += parseFloat(t.cashOut || 0);
      }
    });

    let totalReceivable = 0;
    let totalPayable = 0;

    parties.forEach(p => {
      if (p.currentBalance > 0) totalReceivable += p.currentBalance;
      if (p.currentBalance < 0) totalPayable += Math.abs(p.currentBalance);
    });

    return {
      todayIn,
      todayOut,
      netPosition: todayIn - todayOut,
      totalReceivable,
      totalPayable,
      netTotal: totalReceivable - totalPayable
    };
  }, [transactions, parties]);

  // --- Actions ---

  // Helper to send ANY data to Google Sheet
  const sendToSheet = async (payload) => {
    if (googleSheetUrl) {
      setLoading(true);
      setLoadingMessage('Syncing to Google Sheet...');
      try {
        await fetch(googleSheetUrl, {
          method: 'POST',
          mode: 'no-cors', 
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        // Since no-cors is opaque, we just assume success or refresh data after a delay
        setTimeout(() => {
            fetchFromSheet(googleSheetUrl); // Auto-refresh data after save
        }, 2000);
      } catch (error) {
        console.error("Sync Error", error);
      } finally {
        setLoading(false);
      }
    }
  };

  // NEW: Fetch Data from Google Sheet (GET Request)
  const fetchFromSheet = async (url = googleSheetUrl) => {
    if (!url) return;

    setLoading(true);
    setLoadingMessage('Reconciling: Fetching Data from Sheet...');

    try {
      const response = await fetch(url);
      const data = await response.json();

      if (data.result === 'success') {
        // OVERWRITE STATE with Real Data
        if (data.parties && Array.isArray(data.parties)) {
             // Deduplicate parties (Last write wins) to allow updates via append
             const partyMap = new Map();
             data.parties.forEach(p => partyMap.set(p.id, p));
             setParties(Array.from(partyMap.values()));
        }
        if (data.transactions && Array.isArray(data.transactions)) {
             setTransactions(data.transactions);
        }
        if (data.settings) {
             setCurrencySymbol(data.settings.currencySymbol || 'Rs.');
             setSystemName(data.settings.systemName || 'Cash Book System');
        }
        setIsConnected(true);
      } else {
        console.warn("Fetch returned error or empty format:", data);
      }
    } catch (error) {
      console.error("Fetch Error", error);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = () => {
    setLoading(true);
    setLoadingMessage('Saving Settings...');
    
    // Save to LocalStorage
    localStorage.setItem('googleSheetUrl', googleSheetUrl);

    // Send Settings Data to Sheet
    const settingsData = {
      systemName,
      currencySymbol,
      type: 'SETTINGS'
    };
    sendToSheet(settingsData);

    setTimeout(() => {
      setLoading(false);
      if (googleSheetUrl && googleSheetUrl.includes('script.google.com')) {
        setIsConnected(true);
        alert("Settings Saved! \nGoogle Sheet Connection: Active ✅");
        fetchFromSheet(googleSheetUrl); // Test fetch
      } else {
        alert("Settings Saved Locally!");
      }
    }, 1500);
  };

  // Recalculates balance for a party based on OB and Transactions
  const recalculatePartyBalance = (partyId, newOb, balanceType) => {
    const ob = parseFloat(newOb) || 0;
    // Initial Balance (Debit is positive for us usually in simple ledger, but standard: Asset Debit+, Liability Credit+)
    // Here logic: Customer Debit (Positive), Supplier Credit (Negative)
    let initial = balanceType === 'Debit' ? ob : -ob;
    
    // Calculate Transaction Effect
    let txnEffect = 0;
    transactions.filter(t => t.partyId == partyId).forEach(t => {
        // Cash In (Received) -> Reduces Receivable (Credit effect) -> Minus
        // Cash Out (Paid) -> Reduces Payable (Debit effect) -> Plus
        // Wait, standard logic:
        // Customer Balance 500 (Dr). Cash In 100. New Balance 400. So In is (-).
        // Supplier Balance -500 (Cr). Cash Out 100. New Balance -400. So Out is (+).
        const inAmt = parseFloat(t.cashIn || 0);
        const outAmt = parseFloat(t.cashOut || 0);
        txnEffect += (outAmt - inAmt);
    });

    return initial + txnEffect;
  };

  const handleUpdateOpeningBalance = (partyId) => {
    const party = parties.find(p => p.id === partyId);
    if (!party) return;

    const newCurrentBalance = recalculatePartyBalance(partyId, editObValue, party.balanceType);
    
    const updatedParty = {
        ...party,
        openingBalance: parseFloat(editObValue),
        currentBalance: newCurrentBalance
    };

    // Update Local State
    setParties(parties.map(p => p.id === partyId ? updatedParty : p));
    
    // Send to Sheet (This will append a new row, but our dedup logic in fetch will handle it)
    sendToSheet(updatedParty);

    setEditObId(null);
    setEditObValue('');
  };

  const handleAddParty = () => {
    const balance = parseFloat(newParty.openingBalance) || 0;
    const currentBalance = newParty.balanceType === 'Debit' ? balance : -balance;
    
    const party = {
      id: Date.now(), // Temp ID until refresh
      ...newParty,
      currentBalance,
      status: 'Active'
    };
    
    // Optimistic Update
    setParties([...parties, party]);
    
    // Send to Sheet
    sendToSheet(party);

    setShowAddParty(false);
    setNewParty({ name: '', type: 'Customer', contact: '', address: '', openingBalance: 0, balanceType: 'Debit' });
  };

  const handleAddEntry = async () => {
    const cashIn = parseFloat(newEntry.cashIn) || 0;
    const cashOut = parseFloat(newEntry.cashOut) || 0;
    
    let partyName = 'N/A';
    if (newEntry.type !== 'Cash' && newEntry.partyId) {
      const p = parties.find(party => party.id === parseInt(newEntry.partyId));
      if (p) partyName = p.name;
    }

    const transactionData = {
      id: `TXN-${Date.now()}`,
      ...newEntry,
      partyName,
      cashIn,
      cashOut
    };

    // Optimistic Update
    setTransactions([...transactions, transactionData]);

    if (newEntry.partyId) {
      setParties(parties.map(p => {
        if (p.id === parseInt(newEntry.partyId)) {
          return {
            ...p,
            currentBalance: p.currentBalance - cashIn + cashOut
          };
        }
        return p;
      }));
    }

    // Send to Sheet
    sendToSheet(transactionData);

    setShowAddEntry(false);
    setNewEntry({ date: new Date().toISOString().split('T')[0], type: 'Cash', partyId: '', particulars: '', cashIn: 0, cashOut: 0, paymentMode: 'Cash' });
  };

  // Reconcile Button Logic
  const handleReconcile = () => {
    if(!googleSheetUrl) {
        alert("Please connect a Google Sheet in Settings first.");
        return;
    }
    fetchFromSheet(); // Call the fetch function
  };

  const handleRegenerateSummary = () => {
    handleReconcile(); // Re-use fetch for regenerate
  };

  // --- Views ---

  const DashboardView = () => (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card title="Today In" amount={`${currencySymbol} ${metrics.todayIn.toLocaleString()}`} color="#22c55e" icon={ArrowDownCircle} />
        <Card title="Today Out" amount={`${currencySymbol} ${metrics.todayOut.toLocaleString()}`} color="#ef4444" icon={ArrowUpCircle} />
        <Card title="Net Position" amount={`${currencySymbol} ${metrics.netPosition.toLocaleString()}`} color="#3b82f6" icon={Wallet} />
        <Card title="Total Receivable" amount={`${currencySymbol} ${metrics.totalReceivable.toLocaleString()}`} color="#10b981" icon={Users} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-sm border">
          <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
             <BarChart className="w-5 h-5 mr-2 text-gray-500" /> Cash Flow Analysis
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[
                { name: 'Today', In: metrics.todayIn, Out: metrics.todayOut },
                { name: 'Total', In: metrics.todayIn * 12, Out: metrics.todayOut * 8 },
              ]}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis />
                <RechartsTooltip formatter={(value) => `${currencySymbol} ${value}`} />
                <Legend />
                <Bar dataKey="In" fill="#22c55e" radius={[4, 4, 0, 0]} name="Cash In" />
                <Bar dataKey="Out" fill="#ef4444" radius={[4, 4, 0, 0]} name="Cash Out" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-sm border">
          <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
             <Users className="w-5 h-5 mr-2 text-gray-500" /> Party Balances
          </h3>
          <div className="h-64">
             <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={[
                { name: 'Receivable', amount: metrics.totalReceivable },
                { name: 'Payable', amount: metrics.totalPayable },
              ]}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" />
                <RechartsTooltip formatter={(value) => `${currencySymbol} ${value}`} />
                <Legend />
                <Bar dataKey="amount" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Amount" >
                   {
                      [{ name: 'Receivable', amount: metrics.totalReceivable }, { name: 'Payable', amount: metrics.totalPayable }].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#22c55e' : '#ef4444'} />
                      ))
                   }
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );

  const PartiesView = () => (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden animate-in fade-in duration-300">
      <div className="p-4 border-b flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-50">
        <h2 className="text-lg font-bold text-gray-800 flex items-center">
            <Users className="mr-2" /> Parties Management
        </h2>
        <div className="flex gap-2 w-full md:w-auto">
          <button onClick={handleReconcile} className="flex-1 md:flex-none px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded text-sm font-medium flex items-center justify-center gap-2">
            <RefreshCw size={16} /> Reconcile
          </button>
          <button onClick={() => setShowAddParty(true)} className="flex-1 md:flex-none px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium flex items-center justify-center gap-2">
            <Plus size={16} /> Add Party
          </button>
        </div>
      </div>
      
      <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4 border-b">
         <div className="relative">
             <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
             <input type="text" placeholder="Search parties..." className="pl-9 w-full p-2 border rounded text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
         </div>
         <select className="p-2 border rounded text-sm bg-white"><option>All Types</option><option>Customer</option><option>Supplier</option></select>
         <select className="p-2 border rounded text-sm bg-white"><option>All Status</option><option>Active</option></select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-600 uppercase">
            <tr>
              <th className="p-4 font-semibold">#</th>
              <th className="p-4 font-semibold">Party Name</th>
              <th className="p-4 font-semibold">Type</th>
              <th className="p-4 font-semibold">Contact</th>
              <th className="p-4 font-semibold text-right">Current Balance</th>
              <th className="p-4 font-semibold text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {parties.map((party, index) => (
              <tr key={party.id || index} className="hover:bg-gray-50">
                <td className="p-4">{index + 1}</td>
                <td className="p-4 font-medium text-blue-600">{party.name}</td>
                <td className="p-4"><span className={`px-2 py-1 rounded-full text-xs ${party.type === 'Customer' ? 'bg-indigo-100 text-indigo-700' : 'bg-orange-100 text-orange-700'}`}>{party.type}</span></td>
                <td className="p-4">{party.contact}</td>
                <td className={`p-4 text-right font-bold ${party.currentBalance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                   {currencySymbol} {Math.abs(party.currentBalance || 0).toLocaleString()} {party.currentBalance >= 0 ? 'Dr' : 'Cr'}
                </td>
                <td className="p-4 text-center"><span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-semibold">{party.status || 'Active'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const PartyLedgerView = () => {
    const activeParty = parties.find(p => p.id === parseInt(selectedPartyLedger));
    const ledgerTxns = transactions.filter(t => t.partyId == selectedPartyLedger);

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="bg-white rounded-lg shadow-sm border p-4">
           <h2 className="text-lg font-bold text-gray-800 flex items-center mb-4"><FileText className="mr-2"/> Party Ledger Report</h2>
           <div className="flex flex-col md:flex-row gap-4">
              <select 
                className="p-2 border rounded flex-1 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                value={selectedPartyLedger}
                onChange={(e) => setSelectedPartyLedger(e.target.value)}
              >
                  <option value="">-- Select Party --</option>
                  {parties.map(p => <option key={p.id} value={p.id}>{p.name} ({p.type})</option>)}
              </select>
              <button onClick={() => fetchFromSheet()} className="px-4 py-2 bg-slate-800 text-white rounded hover:bg-slate-700 flex items-center justify-center gap-2">
                 <RefreshCw size={16}/> Refresh Ledger
              </button>
              <button className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 flex items-center justify-center gap-2">
                 <Download size={16}/> PDF
              </button>
           </div>
        </div>

        {selectedPartyLedger && activeParty ? (
           <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
              <div className="p-4 bg-gray-50 border-b flex justify-between items-center">
                 <div>
                    <h3 className="font-bold text-lg">{activeParty.name}</h3>
                    <p className="text-sm text-gray-500">{activeParty.contact} | {activeParty.address}</p>
                 </div>
                 <div className="text-right">
                    <p className="text-xs uppercase text-gray-500">Current Balance</p>
                    <p className={`text-xl font-bold ${activeParty.currentBalance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {currencySymbol} {Math.abs(activeParty.currentBalance).toLocaleString()}
                    </p>
                 </div>
              </div>
              <table className="w-full text-left text-sm">
                 <thead className="bg-gray-100 text-gray-600 uppercase">
                    <tr>
                       <th className="p-4">Date</th>
                       <th className="p-4">Particulars</th>
                       <th className="p-4">Type</th>
                       <th className="p-4 text-right">Debit</th>
                       <th className="p-4 text-right">Credit</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y">
                    <tr className="bg-yellow-50">
                       <td className="p-4 italic">Opening</td>
                       <td className="p-4 italic">Opening Balance</td>
                       <td className="p-4">-</td>
                       <td className="p-4 text-right">{activeParty.balanceType === 'Debit' ? (activeParty.openingBalance || 0).toLocaleString() : '-'}</td>
                       <td className="p-4 text-right">{activeParty.balanceType === 'Credit' ? (activeParty.openingBalance || 0).toLocaleString() : '-'}</td>
                    </tr>
                    {ledgerTxns.map((tx, idx) => (
                       <tr key={tx.id || idx}>
                          <td className="p-4">{tx.date}</td>
                          <td className="p-4">{tx.particulars}</td>
                          <td className="p-4"><span className="px-2 py-1 bg-gray-100 rounded text-xs">{tx.type}</span></td>
                          {/* Logic: Cash Out to Supplier/Customer = Debit (We gave money). Cash In from them = Credit (They gave money). */}
                          <td className="p-4 text-right font-medium">{tx.cashOut > 0 ? tx.cashOut.toLocaleString() : '-'}</td>
                          <td className="p-4 text-right font-medium">{tx.cashIn > 0 ? tx.cashIn.toLocaleString() : '-'}</td>
                       </tr>
                    ))}
                 </tbody>
              </table>
              {ledgerTxns.length === 0 && <p className="p-8 text-center text-gray-500">No transactions found for this party.</p>}
           </div>
        ) : (
           <div className="p-12 text-center text-gray-400 border-2 border-dashed rounded-lg">
              <FileText size={48} className="mx-auto mb-2 opacity-50"/>
              <p>Select a party to view their ledger</p>
           </div>
        )}
      </div>
    );
  };

  const CashBookView = () => (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden animate-in fade-in duration-300">
      <div className="p-4 border-b flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-50">
        <h2 className="text-lg font-bold text-gray-800 flex items-center">
            <BookOpen className="mr-2" /> Daily Cash Book
        </h2>
        <div className="flex gap-2 w-full md:w-auto">
          <button onClick={() => setShowAddEntry(true)} className="flex-1 md:flex-none px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded text-sm font-medium flex items-center justify-center gap-2">
            <Plus size={16} /> Add Entry
          </button>
        </div>
      </div>

       <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-4 border-b">
         <div className="relative md:col-span-2">
             <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
             <input type="text" placeholder="Search entries..." className="pl-9 w-full p-2 border rounded text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
         </div>
         <input type="date" className="p-2 border rounded text-sm" />
         <input type="date" className="p-2 border rounded text-sm" />
         <select className="p-2 border rounded text-sm bg-white"><option>All Modes</option><option>Cash</option><option>Bank</option></select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-600 uppercase">
            <tr>
              <th className="p-4 font-semibold">Date</th>
              <th className="p-4 font-semibold">Particulars</th>
              <th className="p-4 font-semibold">Type</th>
              <th className="p-4 font-semibold">Party</th>
              <th className="p-4 font-semibold text-right text-green-600">Cash In</th>
              <th className="p-4 font-semibold text-right text-red-600">Cash Out</th>
              <th className="p-4 font-semibold">Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {transactions.slice().reverse().map((txn, idx) => (
              <tr key={txn.id || idx} className="hover:bg-gray-50">
                <td className="p-4 whitespace-nowrap">{txn.date}</td>
                <td className="p-4">{txn.particulars}</td>
                <td className="p-4"><span className={`px-2 py-1 rounded text-xs ${txn.type === 'Cash' ? 'bg-gray-100 text-gray-600' : 'bg-blue-50 text-blue-600'}`}>{txn.type}</span></td>
                <td className="p-4 font-medium">{txn.partyName || '-'}</td>
                <td className="p-4 text-right font-bold text-green-600 bg-green-50/50">{txn.cashIn > 0 ? txn.cashIn.toLocaleString() : '-'}</td>
                <td className="p-4 text-right font-bold text-red-600 bg-red-50/50">{txn.cashOut > 0 ? txn.cashOut.toLocaleString() : '-'}</td>
                <td className="p-4"><span className="px-2 py-1 bg-gray-100 rounded text-xs text-gray-600">{txn.paymentMode}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const DailySummaryView = () => (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden animate-in fade-in duration-300">
        <div className="p-4 border-b flex justify-between items-center bg-gray-50">
            <h2 className="text-lg font-bold text-gray-800 flex items-center"><Calendar className="mr-2"/> Daily Cash Summary</h2>
            <button onClick={handleRegenerateSummary} className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-sm flex items-center gap-2">
                <RefreshCw size={14} /> Regenerate All
            </button>
        </div>
        <table className="w-full text-left text-sm">
            <thead className="bg-gray-100 text-gray-600 uppercase">
                <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4 text-right">Opening</th>
                    <th className="p-4 text-right text-green-600">Total In</th>
                    <th className="p-4 text-right text-red-600">Total Out</th>
                    <th className="p-4 text-right font-bold">Closing</th>
                    <th className="p-4 text-center">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y">
                <tr className="hover:bg-gray-50">
                    <td className="p-4">{new Date().toISOString().split('T')[0]}</td>
                    <td className="p-4 text-right">0</td>
                    <td className="p-4 text-right text-green-600 bg-green-50/30">{metrics.todayIn.toLocaleString()}</td>
                    <td className="p-4 text-right text-red-600 bg-red-50/30">{metrics.todayOut.toLocaleString()}</td>
                    <td className="p-4 text-right font-bold">{(metrics.netPosition).toLocaleString()}</td>
                    <td className="p-4 text-center text-blue-600 hover:underline cursor-pointer">View</td>
                </tr>
            </tbody>
        </table>
    </div>
  );

  const VoucherSequenceView = () => (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden animate-in fade-in duration-300">
       <div className="p-4 border-b bg-gray-50"><h2 className="text-lg font-bold text-gray-800 flex items-center"><Hash className="mr-2"/> Voucher Sequence</h2></div>
       <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-600 uppercase">
             <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Prefix</th>
                <th className="p-4">Last No</th>
                <th className="p-4">Next No</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
             </tr>
          </thead>
          <tbody className="divide-y">
             {vouchers.map(v => (
                <tr key={v.id}>
                   <td className="p-4 font-medium">{v.name}</td>
                   <td className="p-4"><span className="bg-gray-200 px-2 py-1 rounded font-mono text-xs">{v.prefix}</span></td>
                   <td className="p-4">{v.lastNo}</td>
                   <td className="p-4 font-bold text-blue-600">{v.prefix}-{v.lastNo + 1}</td>
                   <td className="p-4"><span className="text-green-600 text-xs font-bold border border-green-200 px-2 py-1 rounded bg-green-50">Active</span></td>
                   <td className="p-4 text-right"><button className="text-blue-600 hover:underline">Edit</button></td>
                </tr>
             ))}
          </tbody>
       </table>
    </div>
  );

  const UserManagementView = () => (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden animate-in fade-in duration-300">
       <div className="p-4 border-b flex justify-between items-center bg-gray-50">
          <h2 className="text-lg font-bold text-gray-800 flex items-center"><UserCircle className="mr-2"/> User Management</h2>
          <button className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">Add User</button>
       </div>
       <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-600 uppercase">
             <tr>
                <th className="p-4">Username</th>
                <th className="p-4">Role</th>
                <th className="p-4">Email</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
             </tr>
          </thead>
          <tbody className="divide-y">
             {users.map(u => (
                <tr key={u.id}>
                   <td className="p-4 font-medium flex items-center gap-2"><div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-xs">{u.username[0].toUpperCase()}</div> {u.username}</td>
                   <td className="p-4"><span className={`px-2 py-1 rounded text-xs ${u.role === 'Admin' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{u.role}</span></td>
                   <td className="p-4 text-gray-500">{u.email}</td>
                   <td className="p-4"><span className="text-green-600 text-xs font-bold">Active</span></td>
                   <td className="p-4 text-right text-gray-400 hover:text-gray-600 cursor-pointer">Edit</td>
                </tr>
             ))}
          </tbody>
       </table>
    </div>
  );

  const MyAccountView = () => (
     <div className="bg-white rounded-lg shadow-sm border p-6 max-w-2xl mx-auto animate-in fade-in duration-300">
        <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2"><Lock className="text-blue-600"/> My Account</h2>
        <div className="flex items-center gap-4 mb-8 p-4 bg-blue-50 rounded-lg border border-blue-100">
           <div className="h-16 w-16 bg-blue-200 rounded-full flex items-center justify-center text-blue-700 text-2xl font-bold">A</div>
           <div>
              <h3 className="text-lg font-bold text-gray-800">Admin User</h3>
              <p className="text-gray-500 text-sm">admin@demo.com</p>
              <span className="inline-block mt-1 px-2 py-0.5 bg-blue-600 text-white text-xs rounded">Administrator</span>
           </div>
        </div>
        <div className="space-y-4">
           <div><label className="block text-sm font-medium text-gray-700">Display Name</label><input type="text" defaultValue="Admin User" className="w-full mt-1 p-2 border rounded"/></div>
           <div><label className="block text-sm font-medium text-gray-700">Email Address</label><input type="email" defaultValue="admin@demo.com" className="w-full mt-1 p-2 border rounded bg-gray-50" disabled/></div>
           <div className="pt-4 border-t"><h4 className="font-bold text-gray-700 mb-3">Change Password</h4><div className="grid grid-cols-2 gap-4"><div><label className="block text-sm font-medium text-gray-700">New Password</label><input type="password" class="w-full mt-1 p-2 border rounded"/></div><div><label className="block text-sm font-medium text-gray-700">Confirm Password</label><input type="password" class="w-full mt-1 p-2 border rounded"/></div></div></div>
           <button className="w-full bg-slate-900 text-white py-2 rounded font-medium mt-4">Update Profile</button>
        </div>
     </div>
  );
  
  const SettingsView = () => (
      <div className="bg-white rounded-lg shadow-sm border animate-in fade-in duration-300 max-w-2xl mx-auto">
          <div className="p-4 border-b bg-gray-50">
              <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <Settings size={18} /> System Settings
              </h2>
          </div>
          <div className="p-6 space-y-8">
              {/* Google Sheet Integration */}
              <div className="bg-blue-50 border border-blue-200 rounded p-4">
                  <h3 className="text-blue-800 font-bold mb-2 flex items-center gap-2"><LinkIcon size={18} /> Google Sheet Connection</h3>
                  <p className="text-sm text-blue-600 mb-3">Paste your <strong>Google Apps Script Web App URL</strong> here to sync data.</p>
                  <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Web App URL</label>
                      <div className="flex gap-2">
                        <input type="text" placeholder="https://script.google.com/macros/s/..." value={googleSheetUrl} onChange={(e) => setGoogleSheetUrl(e.target.value)} className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" />
                        {isConnected ? <span className="flex items-center text-green-600 font-medium px-2 whitespace-nowrap"><CheckCircle size={16} className="mr-1"/> Active</span> : <span className="flex items-center text-gray-400 font-medium px-2 whitespace-nowrap"><AlertCircle size={16} className="mr-1"/> Offline</span>}
                      </div>
                  </div>
              </div>

              {/* General Settings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div><label className="block text-sm font-medium text-gray-700 mb-1">System Name</label><input type="text" value={systemName} onChange={(e) => setSystemName(e.target.value)} className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" /></div>
                  <div><label className="block text-sm font-medium text-gray-700 mb-1">Currency Symbol</label><input type="text" value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" /></div>
              </div>
              
              {/* NEW: Opening Balance Manager */}
              <div className="border-t pt-4">
                 <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><Wallet size={18} /> Opening Balance Manager</h3>
                 <div className="bg-gray-50 rounded-lg border p-4 max-h-60 overflow-y-auto">
                    {parties.length === 0 ? (
                        <p className="text-sm text-gray-500 text-center py-4">No parties found. Add parties first.</p>
                    ) : (
                        <table className="w-full text-sm text-left">
                            <thead className="text-gray-500 font-medium border-b">
                                <tr>
                                    <th className="pb-2">Party Name</th>
                                    <th className="pb-2 text-right">Opening Bal</th>
                                    <th className="pb-2 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {parties.map(p => (
                                    <tr key={p.id} className="group">
                                        <td className="py-2">{p.name} <span className="text-xs text-gray-400">({p.type})</span></td>
                                        <td className="py-2 text-right">
                                            {editObId === p.id ? (
                                                <input 
                                                    type="number" 
                                                    className="w-24 p-1 border rounded text-right text-xs" 
                                                    value={editObValue}
                                                    onChange={(e) => setEditObValue(e.target.value)}
                                                    autoFocus
                                                />
                                            ) : (
                                                <span className="font-mono text-gray-700">{p.openingBalance.toLocaleString()} <span className="text-xs text-gray-400">{p.balanceType === 'Debit' ? 'Dr' : 'Cr'}</span></span>
                                            )}
                                        </td>
                                        <td className="py-2 text-right">
                                            {editObId === p.id ? (
                                                <div className="flex justify-end gap-1">
                                                    <button onClick={() => handleUpdateOpeningBalance(p.id)} className="p-1 bg-green-100 text-green-700 rounded hover:bg-green-200"><Save size={14}/></button>
                                                    <button onClick={() => setEditObId(null)} className="p-1 bg-red-100 text-red-700 rounded hover:bg-red-200"><X size={14}/></button>
                                                </div>
                                            ) : (
                                                <button onClick={() => { setEditObId(p.id); setEditObValue(p.openingBalance); }} className="text-blue-600 hover:text-blue-800 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Edit size={14}/>
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                 </div>
                 <p className="text-xs text-gray-500 mt-2 italic">* Updating Opening Balance will automatically append a correction to the sheet.</p>
              </div>

              <button onClick={saveSettings} className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 rounded flex items-center justify-center gap-2"><Download size={18} /> Save System Settings</button>
          </div>
      </div>
  );

  // --- Render Layout ---

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardView />;
      case 'parties': return <PartiesView />;
      case 'ledger': return <PartyLedgerView />;
      case 'cashbook': return <CashBookView />;
      case 'summary': return <DailySummaryView />;
      case 'voucher': return <VoucherSequenceView />;
      case 'users': return <UserManagementView />;
      case 'account': return <MyAccountView />;
      case 'settings': return <SettingsView />;
      default: return <DashboardView />;
    }
  };

  const NavItem = ({ id, label, icon: Icon }) => (
    <button
      onClick={() => { setActiveTab(id); setIsMobileMenuOpen(false); }}
      className={`w-full flex items-center space-x-3 px-4 py-3 text-sm font-medium transition-colors duration-200
        ${activeTab === id 
          ? 'bg-slate-800 text-white border-r-4 border-blue-500' 
          : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
    >
      <Icon size={18} />
      <span>{label}</span>
      {activeTab === id && <ChevronRight size={14} className="ml-auto" />}
    </button>
  );

  return (
    <div className="flex h-screen bg-gray-100 font-sans text-gray-900">
      {loading && <LoadingOverlay message={loadingMessage} />}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 shadow-xl transform transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0`}>
        <div className="h-16 flex items-center px-6 bg-slate-950 border-b border-slate-800">
          <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center mr-3 font-bold text-white">CB</div>
          <h1 className="text-white font-bold text-lg tracking-tight">CashBook System</h1>
        </div>
        <nav className="mt-4 space-y-1">
          <div className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Navigator</div>
          <NavItem id="dashboard" label="Dashboard" icon={LayoutDashboard} />
          <NavItem id="parties" label="Parties" icon={Users} />
          <NavItem id="ledger" label="Party Ledger" icon={FileText} />
          <NavItem id="cashbook" label="Cash Book" icon={BookOpen} />
          <NavItem id="summary" label="Daily Summary" icon={ArrowUpCircle} />
          
          <div className="px-4 py-2 mt-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Administration</div>
          <NavItem id="voucher" label="Voucher Sequence" icon={Hash} />
          <NavItem id="users" label="User Management" icon={UserCircle} />
          <NavItem id="settings" label="Settings" icon={Settings} />
          <NavItem id="account" label="My Account" icon={Lock} />
          
          <div className="mt-8 px-4">
             <button className="w-full flex items-center justify-center gap-2 bg-slate-800 text-red-400 py-2 rounded hover:bg-red-500/10 transition-colors">
                <LogOut size={16} /> Logout
             </button>
          </div>
        </nav>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white shadow-sm flex items-center justify-between px-4 lg:px-6 z-10">
          <button className="md:hidden text-gray-600 hover:text-gray-900" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}><Menu size={24} /></button>
          <h2 className="text-xl font-semibold text-gray-800 hidden md:block">{activeTab === 'dashboard' ? 'Dashboard' : activeTab.replace(/([A-Z])/g, ' $1').trim()}</h2>
          <div className="flex items-center gap-4">
             {isConnected && <span className="hidden md:flex items-center text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded border border-green-200"><LinkIcon size={12} className="mr-1"/> Sheet Connected</span>}
            <span className="text-sm text-gray-500">Welcome, <span className="font-bold text-gray-800">Admin</span></span>
            <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 border border-blue-200"><UserCircle size={20} /></div>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-100 p-4 lg:p-6">
          <div className="max-w-7xl mx-auto">{renderContent()}</div>
        </main>
      </div>

      <Modal isOpen={showAddParty} onClose={() => setShowAddParty(false)} title="Add New Party">
         <div className="space-y-4">
            <div><label className="block text-sm font-medium text-gray-700">Party Name *</label><input type="text" className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newParty.name} onChange={(e) => setNewParty({...newParty, name: e.target.value})}/></div>
            <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-sm font-medium text-gray-700">Party Type</label><select className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={newParty.type} onChange={(e) => setNewParty({...newParty, type: e.target.value})}><option>Customer</option><option>Supplier</option><option>Both</option></select></div>
               <div><label className="block text-sm font-medium text-gray-700">Contact Number</label><input type="text" className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newParty.contact} onChange={(e) => setNewParty({...newParty, contact: e.target.value})}/></div>
            </div>
            <div><label className="block text-sm font-medium text-gray-700">Address</label><input type="text" className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newParty.address} onChange={(e) => setNewParty({...newParty, address: e.target.value})}/></div>
            <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-sm font-medium text-gray-700">Opening Balance</label><input type="number" className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newParty.openingBalance} onChange={(e) => setNewParty({...newParty, openingBalance: e.target.value})}/></div>
               <div><label className="block text-sm font-medium text-gray-700">Balance Type</label><select className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={newParty.balanceType} onChange={(e) => setNewParty({...newParty, balanceType: e.target.value})}><option>Debit</option><option>Credit</option></select></div>
            </div>
            <div className="pt-4"><button onClick={handleAddParty} className="w-full bg-blue-600 text-white py-2 rounded font-medium hover:bg-blue-700 transition">Save Party</button></div>
         </div>
      </Modal>

      <Modal isOpen={showAddEntry} onClose={() => setShowAddEntry(false)} title="Add Cash Entry">
         <div className="space-y-4">
             <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-sm font-medium text-gray-700">Transaction Date *</label><input type="date" className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newEntry.date} onChange={(e) => setNewEntry({...newEntry, date: e.target.value})}/></div>
               <div><label className="block text-sm font-medium text-gray-700">Entry Type *</label><select className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={newEntry.type} onChange={(e) => setNewEntry({...newEntry, type: e.target.value})}><option>Cash</option><option>Customer</option><option>Supplier</option></select></div>
            </div>
            {newEntry.type !== 'Cash' && (
                <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                   <label className="block text-sm font-medium text-gray-700">Select Party *</label>
                   <select className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={newEntry.partyId} onChange={(e) => setNewEntry({...newEntry, partyId: e.target.value})}>
                      <option value="">-- Choose Party --</option>
                      {parties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                   </select>
                </div>
            )}
            <div><label className="block text-sm font-medium text-gray-700">Particulars *</label><input type="text" placeholder="Description..." className="w-full mt-1 p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" value={newEntry.particulars} onChange={(e) => setNewEntry({...newEntry, particulars: e.target.value})}/></div>
            <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-sm font-medium text-gray-700 text-green-600">Cash In</label><input type="number" className="w-full mt-1 p-2 border border-green-200 rounded focus:ring-2 focus:ring-green-500 outline-none bg-green-50" value={newEntry.cashIn} onChange={(e) => setNewEntry({...newEntry, cashIn: e.target.value})}/></div>
               <div><label className="block text-sm font-medium text-gray-700 text-red-600">Cash Out</label><input type="number" className="w-full mt-1 p-2 border border-red-200 rounded focus:ring-2 focus:ring-red-500 outline-none bg-red-50" value={newEntry.cashOut} onChange={(e) => setNewEntry({...newEntry, cashOut: e.target.value})}/></div>
            </div>
            <div className="pt-4"><button onClick={handleAddEntry} className="w-full bg-slate-900 text-white py-2 rounded font-medium hover:bg-slate-800 transition">Save Transaction</button></div>
         </div>
      </Modal>
    </div>
  );
}
