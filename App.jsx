import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc,
  setDoc,
  query,
  getDoc
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  Users, 
  PlusCircle, 
  Wallet, 
  CheckCircle, 
  Trash2, 
  Calendar, 
  Edit3, 
  Lock, 
  Unlock, 
  UserPlus, 
  X, 
  Save,
  History,
  ImageIcon,
  Loader2,
  TrendingUp,
  ArrowRight,
  AlertCircle,
  Receipt,
  ArrowDownCircle,
  ArrowUpCircle,
  CircleDollarSign,
  PieChart,
  Info
} from 'lucide-react';

// --- KONFIGURASI FIREBASE ---
// Variabel __firebase_config disediakan oleh environment
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ID Aplikasi tetap agar data sinkron di semua perangkat
const appId = typeof __app_id !== 'undefined' ? __app_id : 'gathering-puncak-2026-final-sync';

// --- KONSTANTA BIAYA ---
const PRICE_ADULT = 150000;
const PRICE_CHILD = 100000;
const ADMIN_PASSWORD = "ParungPanjang@2026!";

export default function App() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [families, setFamilies] = useState([]);
  const [payments, setPayments] = useState([]);
  const [expenses, setExpenses] = useState({ villa: 6000000, transport: 0, food: 0 });
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  // State untuk UI/Modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [isEditingPayment, setIsEditingPayment] = useState(null);
  const [showHistoryModal, setShowHistoryModal] = useState(null);
  
  // State untuk Form Input
  const [editingId, setEditingId] = useState(null);
  const [familyName, setFamilyName] = useState('');
  const [adultCount, setAdultCount] = useState(0);
  const [childCount, setChildCount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [passInput, setPassInput] = useState('');

  // --- 1. AUTENTIKASI (MANDATORY RULE 3) ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Gagal Autentikasi:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // --- 2. PENGAMBILAN DATA REAL-TIME (RULE 1 & 2) ---
  useEffect(() => {
    if (!user) return;
    
    // Path: /artifacts/{appId}/public/data/{collectionName}
    const famPath = collection(db, 'artifacts', appId, 'public', 'data', 'families');
    const payPath = collection(db, 'artifacts', appId, 'public', 'data', 'payments');
    const expPath = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'budget');

    // Listener Keluarga
    const unsubFam = onSnapshot(famPath, (snap) => {
      setFamilies(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    // Listener Riwayat Pembayaran (Sort di memori sesuai Rule 2)
    const unsubPay = onSnapshot(payPath, (snap) => {
      const sorted = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      setPayments(sorted);
    });

    // Listener Anggaran Pengeluaran
    const unsubExp = onSnapshot(expPath, (docSnap) => {
      if (docSnap.exists()) {
        setExpenses(docSnap.data());
      }
    });

    return () => { unsubFam(); unsubPay(); unsubExp(); };
  }, [user]);

  // --- 3. PERHITUNGAN DASHBOARD ---
  const totalExpenses = Number(expenses.villa || 0) + Number(expenses.transport || 0) + Number(expenses.food || 0);
  const totalCollected = families.reduce((s, f) => s + (f.paid || 0), 0);
  const totalPotentialFromRegistered = families.reduce((s, f) => s + (f.totalDue || 0), 0);
  const totalParticipants = families.reduce((s, f) => s + Number(f.adults || 0) + Number(f.children || 0), 0);
  
  // Saldo saat ini vs Pengeluaran
  const balanceActual = totalCollected - totalExpenses; 
  // Saldo jika semua yang terdaftar bayar lunas
  const balanceProjected = totalPotentialFromRegistered - totalExpenses; 

  const calculateFamilyTotal = (adults, children) => (Number(adults) * PRICE_ADULT) + (Number(children) * PRICE_CHILD);

  // --- 4. FUNGSI AKSYON ---
  const resetForm = () => {
    setEditingId(null);
    setFamilyName('');
    setAdultCount(0);
    setChildCount(0);
    setPaidAmount(0);
  };

  const handleSubmitFamily = async (e) => {
    e.preventDefault();
    if (isSaving || !user) return;
    setIsSaving(true);

    const totalDue = calculateFamilyTotal(adultCount, childCount);
    const famCollection = collection(db, 'artifacts', appId, 'public', 'data', 'families');
    const payCollection = collection(db, 'artifacts', appId, 'public', 'data', 'payments');

    try {
      if (editingId) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'families', editingId), {
          name: familyName,
          adults: Number(adultCount) || 0,
          children: Number(childCount) || 0,
          totalDue,
          paid: Number(paidAmount) || 0
        });
      } else {
        const newFam = await addDoc(famCollection, {
          name: familyName,
          adults: Number(adultCount) || 0,
          children: Number(childCount) || 0,
          totalDue,
          paid: Number(paidAmount) || 0,
          createdAt: new Date().toISOString()
        });

        if (Number(paidAmount) > 0) {
          await addDoc(payCollection, {
            familyId: newFam.id,
            amount: Number(paidAmount),
            date: new Date().toISOString(),
            note: 'Setoran Awal'
          });
        }
      }
      setShowFormModal(false);
      resetForm();
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan data ke cloud.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePayment = async (familyId, amount) => {
    if (!amount || Number(amount) <= 0) return;
    const family = families.find(f => f.id === familyId);
    if (!family) return;
    try {
      const famDoc = doc(db, 'artifacts', appId, 'public', 'data', 'families', familyId);
      const payCollection = collection(db, 'artifacts', appId, 'public', 'data', 'payments');
      await updateDoc(famDoc, { paid: (family.paid || 0) + Number(amount) });
      await addDoc(payCollection, { 
        familyId, 
        amount: Number(amount), 
        date: new Date().toISOString(), 
        note: 'Cicilan Tambahan' 
      });
      setIsEditingPayment(null);
    } catch (err) { 
      alert("Gagal update pembayaran."); 
    }
  };

  const saveBudget = async (e) => {
    e.preventDefault();
    try {
      const expRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'budget');
      await setDoc(expRef, {
        villa: Number(expenses.villa) || 0,
        transport: Number(expenses.transport) || 0,
        food: Number(expenses.food) || 0
      });
      setShowExpenseModal(false);
    } catch (err) {
      alert("Gagal menyimpan anggaran.");
    }
  };

  const formatIDR = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n || 0);

  if (loading && !user) return <div className="h-screen flex items-center justify-center bg-indigo-50 font-black text-indigo-600 animate-pulse uppercase tracking-widest">Sinkronisasi Data Cloud...</div>;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-40 font-sans selection:bg-indigo-100">
      {/* Header / Navbar */}
      <nav className="bg-white border-b px-6 py-4 flex justify-between items-center sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-200"><TrendingUp className="w-5 h-5 text-white" /></div>
          <span className="font-black text-slate-800 tracking-tighter text-lg uppercase">Gathering Puncak 2026</span>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <button 
              onClick={() => setShowExpenseModal(true)}
              className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-black flex items-center gap-2 hover:bg-black transition-all"
            >
              <Receipt className="w-4 h-4" /> ATUR BIAYA
            </button>
          )}
          <button 
            onClick={() => isAdmin ? setIsAdmin(false) : setShowAdminModal(true)} 
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 border transition-all ${isAdmin ? 'bg-amber-500 text-white border-amber-600 shadow-md' : 'bg-white text-slate-400 border-slate-200'}`}
          >
            {isAdmin ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {isAdmin ? 'ADMIN AKTIF' : 'LOGIN PANITIA'}
          </button>
        </div>
      </nav>

      {/* Dashboard Summary */}
      <header className="bg-indigo-600 px-6 pt-12 pb-32 text-white relative overflow-hidden">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10">
          <div className="lg:col-span-1">
            <h1 className="text-4xl font-black leading-none mb-4 uppercase tracking-tighter">Status <br/>Keuangan</h1>
            <p className="text-indigo-100 text-sm font-medium opacity-80 mb-8">Data iuran otomatis diperbarui setiap kali ada perubahan di semua perangkat.</p>
            
            <div className="space-y-4">
              <div className="bg-white/10 p-5 rounded-[2rem] border border-white/10 flex items-center gap-4">
                <div className="bg-green-400 p-3 rounded-2xl"><ArrowDownCircle className="w-6 h-6 text-indigo-900" /></div>
                <div>
                  <p className="text-[10px] font-black uppercase text-indigo-200 tracking-widest leading-none mb-1">Kas Masuk Saat Ini</p>
                  <p className="text-2xl font-black">{formatIDR(totalCollected)}</p>
                </div>
              </div>
              <div className="bg-white/10 p-5 rounded-[2rem] border border-white/10 flex items-center gap-4">
                <div className="bg-amber-400 p-3 rounded-2xl"><PieChart className="w-6 h-6 text-indigo-900" /></div>
                <div>
                  <p className="text-[10px] font-black uppercase text-indigo-200 tracking-widest leading-none mb-1">Tagihan Terdaftar</p>
                  <p className="text-2xl font-black">{formatIDR(totalPotentialFromRegistered)}</p>
                </div>
              </div>
              <div className="bg-white/10 p-5 rounded-[2rem] border border-white/10 flex items-center gap-4">
                <div className="bg-red-400 p-3 rounded-2xl"><ArrowUpCircle className="w-6 h-6 text-indigo-900" /></div>
                <div>
                  <p className="text-[10px] font-black uppercase text-indigo-200 tracking-widest leading-none mb-1">Estimasi Pengeluaran</p>
                  <p className="text-2xl font-black">{formatIDR(totalExpenses)}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 flex flex-col justify-between">
            <div className="bg-white rounded-[3rem] p-10 shadow-2xl text-slate-800 border-b-8 border-indigo-500">
               <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-10 gap-4">
                 <div>
                   <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Saldo Proyeksi (Jika Lunas)</span>
                   <h2 className={`text-5xl font-black tracking-tighter mt-1 ${balanceProjected >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                     {formatIDR(balanceProjected)}
                   </h2>
                   <div className="mt-3 flex items-center gap-2">
                     <div className={`w-2 h-2 rounded-full ${balanceProjected >= 0 ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
                     <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                       {balanceProjected >= 0 ? "Anggaran Tercukupi" : "Anggaran Defisit"}
                     </p>
                   </div>
                 </div>
                 <div className="bg-indigo-50 px-8 py-6 rounded-[2.5rem] flex flex-col items-center border-2 border-indigo-100">
                    <span className="text-[9px] font-black text-indigo-400 uppercase tracking-widest mb-1">Peserta Fix</span>
                    <span className="text-4xl font-black text-indigo-600 tracking-tighter">{totalParticipants} <span className="text-sm font-normal">/ 80</span></span>
                 </div>
               </div>
               
               <div className="grid grid-cols-2 gap-8 border-t pt-8">
                 <div>
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Saldo Kas Fisik</p>
                   <p className={`text-xl font-black ${balanceActual >= 0 ? 'text-slate-700' : 'text-red-400'}`}>{formatIDR(balanceActual)}</p>
                 </div>
                 <div className="text-right">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Sisa Tagihan</p>
                   <p className="text-xl font-black text-red-500">{formatIDR(totalPotentialFromRegistered - totalCollected)}</p>
                 </div>
               </div>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4">
               <div className="bg-white/5 p-5 rounded-3xl border border-white/10 text-center">
                 <p className="text-[9px] font-black uppercase text-indigo-200 mb-1">Vila</p>
                 <p className="font-black text-xs sm:text-sm">{formatIDR(expenses.villa)}</p>
               </div>
               <div className="bg-white/5 p-5 rounded-3xl border border-white/10 text-center">
                 <p className="text-[9px] font-black uppercase text-indigo-200 mb-1">Transport</p>
                 <p className="font-black text-xs sm:text-sm">{formatIDR(expenses.transport)}</p>
               </div>
               <div className="bg-white/5 p-5 rounded-3xl border border-white/10 text-center">
                 <p className="text-[9px] font-black uppercase text-indigo-200 mb-1">Makan</p>
                 <p className="font-black text-xs sm:text-sm">{formatIDR(expenses.food)}</p>
               </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Table */}
      <main className="max-w-6xl mx-auto px-4 -mt-16 relative z-20">
        <div className="bg-white rounded-[3rem] shadow-2xl overflow-hidden border">
          <div className="p-10 border-b flex flex-wrap gap-4 justify-between items-center bg-white">
            <h3 className="font-black text-slate-800 text-2xl tracking-tighter uppercase leading-none">Daftar Keluarga <span className="text-slate-300 font-normal ml-2">({families.length})</span></h3>
            {isAdmin && (
              <button 
                onClick={handleOpenAdd}
                className="bg-indigo-600 text-white px-8 py-4 rounded-[1.5rem] font-black text-xs flex items-center gap-2 hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-100"
              >
                <UserPlus className="w-5 h-5" /> TAMBAH KELUARGA
              </button>
            )}
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b">
                  <th className="px-10 py-6">Keluarga</th>
                  <th className="px-10 py-6 text-center">Anggota</th>
                  <th className="px-10 py-6">Sudah Bayar</th>
                  <th className="px-10 py-6">Kekurangan</th>
                  <th className="px-10 py-6 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {families.length === 0 ? (
                  <tr><td colSpan="5" className="py-32 text-center text-slate-300 font-black italic uppercase tracking-widest opacity-50">Belum ada data keluarga terdaftar.</td></tr>
                ) : (
                  families.map(f => {
                    const rem = (f.totalDue || 0) - (f.paid || 0);
                    const isDone = rem <= 0;
                    return (
                      <tr key={f.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-10 py-8">
                          <div className="font-black text-slate-800 text-lg tracking-tight mb-1">{f.name}</div>
                          <div className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none">Wajib Bayar: {formatIDR(f.totalDue)}</div>
                        </td>
                        <td className="px-10 py-8 text-center">
                          <div className="inline-flex items-center gap-2 bg-slate-100 px-4 py-2 rounded-2xl text-[10px] font-black text-slate-500 uppercase tracking-tighter">
                            {f.adults} D | {f.children} A
                          </div>
                        </td>
                        <td className="px-10 py-8 font-black text-indigo-600 text-lg tracking-tight">{formatIDR(f.paid)}</td>
                        <td className="px-10 py-8">
                          {isDone ? 
                            <span className="bg-green-100 text-green-700 text-[9px] font-black px-4 py-1.5 rounded-xl uppercase border-2 border-green-200">Lunas</span> : 
                            <span className="text-red-500 font-black text-lg tracking-tight">{formatIDR(rem)}</span>
                          }
                        </td>
                        <td className="px-10 py-8">
                          <div className="flex justify-center gap-3">
                            <button onClick={() => setShowHistoryModal(f.id)} className="p-3.5 bg-slate-100 text-slate-400 rounded-2xl hover:text-indigo-600 hover:bg-white hover:shadow-xl transition-all"><History className="w-5 h-5" /></button>
                            {isAdmin && (
                              <>
                                <button onClick={() => setIsEditingPayment(f.id)} className="p-3.5 bg-indigo-50 text-indigo-600 rounded-2xl hover:bg-indigo-600 hover:text-white transition-all"><Wallet className="w-5 h-5" /></button>
                                <button onClick={() => handleOpenEdit(f)} className="p-3.5 bg-amber-50 text-amber-600 rounded-2xl hover:bg-amber-500 hover:text-white transition-all"><Edit3 className="w-5 h-5" /></button>
                                <button onClick={async () => { if(confirm('Hapus keluarga?')) await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'families', f.id)) }} className="p-3.5 bg-red-50 text-red-500 rounded-2xl hover:bg-red-500 hover:text-white transition-all"><Trash2 className="w-5 h-5" /></button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* --- MODAL PENDAFTARAN --- */}
      {showFormModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
            <div className="p-8 border-b bg-slate-50 flex justify-between items-center">
              <h3 className="text-xl font-black text-slate-800 uppercase tracking-tighter">{editingId ? 'Edit Data Keluarga' : 'Daftar Keluarga Baru'}</h3>
              <button onClick={() => { setShowFormModal(false); resetForm(); }} className="bg-white p-2 rounded-full text-slate-400 shadow-sm hover:text-red-500"><X /></button>
            </div>
            
            <form onSubmit={handleSubmitFamily} className="p-8 space-y-6">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">1. Nama Keluarga</label>
                <input 
                  type="text" value={familyName} onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="Contoh: Keluarga Bpk. Agus" required
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-black text-slate-700 text-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">2. Dewasa (@150k)</label>
                  <input 
                    type="number" min="0" value={adultCount} onChange={(e) => setAdultCount(e.target.value)}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-bold outline-none text-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">3. Anak &gt;5 Th (@100k)</label>
                  <input 
                    type="number" min="0" value={childCount} onChange={(e) => setChildCount(e.target.value)}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-bold outline-none text-lg"
                  />
                </div>
              </div>

              <div className="bg-indigo-600 p-8 rounded-[2rem] text-white shadow-2xl shadow-indigo-100">
                <span className="text-[10px] font-black uppercase opacity-60 tracking-widest">Wajib Bayar (Potensi Dana):</span>
                <div className="text-4xl font-black mt-1 tracking-tighter">{formatIDR(calculateFamilyTotal(adultCount, childCount))}</div>
              </div>

              <div>
                <label className="text-[10px] font-black text-green-600 uppercase tracking-widest mb-2 block italic">4. Pembayaran Sekarang (Rp)</label>
                <input 
                  type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-black text-green-600 text-2xl outline-none bg-green-50/20"
                />
              </div>

              <button 
                type="submit" 
                disabled={isSaving}
                className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 uppercase tracking-[0.2em] text-xs"
              >
                {isSaving ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}
                {isSaving ? 'Menyimpan...' : (editingId ? 'Simpan Update' : 'Daftarkan')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL ANGGARAN --- */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
            <div className="p-8 border-b flex justify-between items-center bg-slate-800 text-white">
              <h3 className="text-xl font-black uppercase tracking-tight">Atur Anggaran Pengeluaran</h3>
              <button onClick={() => setShowExpenseModal(false)} className="bg-white/10 p-2 rounded-full text-white"><X /></button>
            </div>
            <form onSubmit={saveBudget} className="p-8 space-y-6">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">1. Sewa Vila (2 Hari 1 Malam)</label>
                <input 
                  type="number" value={expenses.villa} 
                  onChange={(e) => setExpenses({...expenses, villa: e.target.value})}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-black text-slate-800 text-2xl outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">2. Transportasi / Sewa Bus</label>
                <input 
                  type="number" value={expenses.transport} 
                  onChange={(e) => setExpenses({...expenses, transport: e.target.value})}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-black text-slate-800 text-2xl outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block italic">3. Konsumsi / Makan</label>
                <input 
                  type="number" value={expenses.food} 
                  onChange={(e) => setExpenses({...expenses, food: e.target.value})}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-100 font-black text-slate-800 text-2xl outline-none"
                />
              </div>

              <div className="bg-slate-900 p-8 rounded-[2rem] text-white">
                <span className="text-[10px] font-black uppercase opacity-60 tracking-widest">Total Biaya Dibutuhkan:</span>
                <div className="text-4xl font-black mt-1 tracking-tighter">{formatIDR(totalExpenses)}</div>
              </div>

              <button type="submit" className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl shadow-indigo-100 uppercase text-xs tracking-[0.2em]">
                Simpan Anggaran
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- QUICK PAY MODAL --- */}
      {isEditingPayment && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200">
            <div className="p-8 bg-indigo-50/50">
              <h3 className="font-black text-slate-800 uppercase tracking-tight text-lg">Input Pembayaran</h3>
              <p className="text-xs text-indigo-400 font-bold uppercase mt-1 tracking-widest">Kel. {families.find(f => f.id === isEditingPayment)?.name}</p>
            </div>
            <div className="p-8 space-y-6">
               <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase mb-2 block tracking-widest">Nominal Bayar (Rp):</label>
                  <input 
                    id="quickPayIn" type="number" autoFocus placeholder="0"
                    className="w-full px-6 py-5 rounded-2xl border-2 border-slate-100 font-black text-green-600 text-3xl outline-none focus:border-green-500 text-center"
                  />
               </div>
               <div className="flex gap-4">
                 <button onClick={() => setIsEditingPayment(null)} className="flex-1 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Batal</button>
                 <button 
                  onClick={() => handleUpdatePayment(isEditingPayment, document.getElementById('quickPayIn').value)}
                  className="flex-[2] py-4 bg-green-600 text-white rounded-2xl font-black shadow-lg uppercase text-[10px] tracking-widest"
                 >
                   Konfirmasi
                 </button>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Login Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 bg-slate-900/95 backdrop-blur-3xl z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-[4rem] p-16 w-full max-w-sm shadow-2xl">
             <div className="bg-indigo-600 w-24 h-24 rounded-[2.5rem] flex items-center justify-center mx-auto mb-10 shadow-2xl shadow-indigo-200">
               <Lock className="w-10 h-10 text-white" />
             </div>
             <h2 className="text-3xl font-black text-center mb-2 tracking-tighter text-slate-800 uppercase">Akses Panitia</h2>
             <form onSubmit={(e) => {
               e.preventDefault();
               if(passInput === ADMIN_PASSWORD) { setIsAdmin(true); setShowAdminModal(false); setPassInput(''); }
               else alert("Password Salah!");
             }} className="space-y-8">
               <input 
                type="password" autoFocus value={passInput} onChange={(e) => setPassInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-10 py-6 bg-slate-50 rounded-[2.5rem] border-2 border-slate-100 text-center text-4xl font-black tracking-[0.5em] outline-none focus:border-indigo-500 transition-all shadow-inner"
               />
               <button type="submit" className="w-full py-6 bg-indigo-600 text-white rounded-[2.5rem] font-black shadow-2xl shadow-indigo-100 uppercase text-xs tracking-[0.3em] hover:bg-indigo-700 transition-all">Verifikasi</button>
               <button type="button" onClick={() => setShowAdminModal(false)} className="w-full text-slate-300 font-black text-[10px] uppercase tracking-widest hover:text-slate-500 transition-colors">Batal</button>
             </form>
          </div>
        </div>
      )}

      {/* --- HISTORY MODAL --- */}
      {showHistoryModal && (
        <div className="fixed inset-0 bg-slate-900/95 backdrop-blur-2xl z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[3.5rem] w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="p-12 border-b flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="text-3xl font-black text-slate-800 tracking-tight uppercase leading-none">Log Setoran</h3>
                <p className="text-xs text-indigo-500 font-bold uppercase tracking-widest mt-3 italic tracking-[0.2em]">Kel. {families.find(f => f.id === showHistoryModal)?.name}</p>
              </div>
              <button onClick={() => setShowHistoryModal(null)} className="p-4 bg-white rounded-full text-slate-400 shadow-2xl hover:text-red-500 transition-all"><X className="w-6 h-6"/></button>
            </div>
            <div className="p-12 max-h-[45vh] overflow-y-auto space-y-6 bg-slate-50/20">
              {payments.filter(p => p.familyId === showHistoryModal).length === 0 ? (
                <div className="text-center py-16 text-slate-300 font-black italic uppercase text-xs tracking-widest opacity-50">Belum ada transaksi cicilan.</div>
              ) : (
                payments.filter(p => p.familyId === showHistoryModal).map((p) => (
                  <div key={p.id} className="flex justify-between items-center p-8 bg-white border-2 border-slate-50 rounded-[2.5rem] hover:border-indigo-100 transition-all shadow-sm">
                    <div className="flex items-center gap-6">
                      <div className="bg-green-100 p-3 rounded-2xl shadow-sm shadow-green-200"><ArrowRight className="w-6 h-6 text-green-600" /></div>
                      <div>
                        <p className="text-2xl font-black text-slate-800 leading-none">{formatIDR(p.amount)}</p>
                        <p className="text-[11px] text-slate-400 font-black uppercase mt-2 tracking-widest leading-none">{p.note}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-black text-slate-800 uppercase leading-none mb-1">{new Date(p.date).toLocaleDateString('id-ID', { day:'numeric', month:'short' })}</p>
                      <p className="text-[10px] text-indigo-400 font-bold uppercase opacity-60 tracking-widest">{new Date(p.date).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' })}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="p-12 bg-indigo-600 flex justify-between items-center text-white">
              <span className="text-[11px] font-black uppercase tracking-[0.4em] opacity-60">Total Terbayar</span>
              <span className="text-4xl font-black tracking-tighter">{formatIDR(families.find(f => f.id === showHistoryModal)?.paid || 0)}</span>
            </div>
          </div>
        </div>
      )}

      {/* --- FOOTER STATUS --- */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white/90 border-t py-6 px-12 flex justify-between items-center z-30 backdrop-blur-md">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse shadow-[0_0_15px_rgba(34,197,94,1)]"></div>
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">Database Cloud Aktif</span>
          </div>
          <p className="hidden lg:block text-[10px] font-black text-slate-400 uppercase tracking-[0.4em]">
            Gathering Puncak 2026 • Real-Time Cloud Data
          </p>
        </div>
        <div className="flex items-center gap-6">
           <span className={`px-6 py-2.5 rounded-full font-black text-[10px] tracking-widest shadow-xl uppercase ${isAdmin ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-300 border border-slate-200'}`}>
              {isAdmin ? '🛡️ Panitia Mode' : '👥 Visitor Mode'}
           </span>
        </div>
      </footer>
    </div>
  );

  function handleOpenAdd() {
    resetForm();
    setShowFormModal(true);
  }

  function handleOpenEdit(f) {
    setEditingId(f.id);
    setFamilyName(f.name);
    setAdultCount(f.adults);
    setChildCount(f.children);
    setPaidAmount(f.paid);
    setShowFormModal(true);
  }
}