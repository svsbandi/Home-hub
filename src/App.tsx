import React, { useState, useEffect } from 'react';
import { 
  Home as HomeIcon, 
  CheckSquare, 
  Calendar, 
  List, 
  MoreHorizontal, 
  Bell, 
  Search, 
  Upload, 
  Gavel, 
  ShieldCheck, 
  BadgeCheck, 
  Users, 
  FileText, 
  ChevronRight, 
  MoreVertical, 
  Plus, 
  RotateCcw, 
  User,
  Zap,
  Wifi,
  ShoppingBasket,
  X,
  Smartphone,
  Utensils,
  FolderOpen,
  Settings,
  Check,
  Download,
  Smile,
  ArrowRight,
  LogOut,
  ArrowLeft,
  Mail,
  Lock,
  Shield,
  HelpCircle,
  UserCircle,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

// --- Types ---
type Screen = 'home' | 'tasks' | 'calendar' | 'lists' | 'more' | 'success' | 'documents' | 'settings' | 'budget';

interface Task {
  id: number;
  label: string;
  category: string;
  dueDate?: string; // YYYY-MM-DD
  time?: string;
  done: boolean;
  user: string | null;
  priority?: 'High' | 'Medium' | 'Low';
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

interface Expense {
  id: number;
  label: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  updatedAt: string; // ISO
}

interface HouseholdEvent {
  id: number;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  type: 'school' | 'medical' | 'social' | 'maintenance';
  updatedAt: string; // ISO
}

interface HouseholdList {
  id: number;
  title: string;
  items: { id: number; text: string; done: boolean; updatedAt: string }[];
  updatedAt: string; // ISO
}

interface HouseholdDocument {
  id: number;
  name: string;
  info: string;
  type: 'pdf' | 'zip' | 'doc';
  category: string;
  status: 'Active' | 'Archived';
  description?: string;
  fileSize?: string;
  originalFileName?: string;
  file?: File;
  updatedAt: string; // ISO
}

// --- Date Utils ---
const dateUtils = {
  getToday: () => new Date().toISOString().split('T')[0],
  getNow: () => new Date().toISOString(),
  
  format: (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  },
  
  getRelative: (dateStr: string) => {
    const today = dateUtils.getToday();
    if (dateStr === today) return 'Today';
    
    const d = new Date(dateStr);
    const t = new Date(today);
    const diff = d.getTime() - t.getTime();
    const days = Math.round(diff / (1000 * 60 * 60 * 24));
    
    if (days === 1) return 'Tomorrow';
    if (days === -1) return 'Yesterday';
    if (days > 0 && days < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
    
    return dateUtils.format(dateStr);
  },
  
  isOverdue: (dateStr: string | undefined, done: boolean) => {
    if (!dateStr || done) return false;
    return dateStr < dateUtils.getToday();
  },
  
  isThisMonth: (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  },
  
  isThisWeek: (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
    const endOfWeek = new Date(now.setDate(now.getDate() - now.getDay() + 6));
    return d >= startOfWeek && d <= endOfWeek;
  },

  isRecent: (updatedAt: string, hours: number = 24) => {
    const d = new Date(updatedAt);
    const now = new Date();
    return (now.getTime() - d.getTime()) < hours * 60 * 60 * 1000;
  }
};

type DeleteTarget = { id: number; listId?: number; type: 'task' | 'expense' | 'document' | 'event' | 'listItem'; title: string };

// --- Components ---

const ConfirmDeleteOverlay = ({ 
  isOpen, 
  onClose, 
  onConfirm,
  target
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onConfirm: () => void,
  target: DeleteTarget | null
}) => {
  if (!isOpen || !target) return null;

  return (
    <div 
      className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-20 h-20 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-6 text-2xl font-black">
          <Trash2 size={40} />
        </div>
        <h2 className="text-2xl font-bold mb-2 text-center text-on-surface">Delete {target.type === 'listItem' ? 'Item' : target.type.charAt(0).toUpperCase() + target.type.slice(1)}?</h2>
        <p className="text-outline font-medium mb-8 text-center px-2">
          Are you sure you want to delete <span className="text-on-surface font-bold">"{target.title}"</span>? This action cannot be undone.
        </p>
        <div className="space-y-3">
          <button 
            onClick={onConfirm}
            className="w-full py-4 bg-red-500 text-white font-bold rounded-2xl shadow-lg shadow-red-500/20 active:scale-95 transition-all text-lg"
          >
            Delete Forever
          </button>
          <button 
            onClick={onClose}
            className="w-full py-4 bg-surface-container-high text-on-surface font-bold rounded-2xl active:scale-95 transition-all"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const EditBudgetOverlay = ({ 
  isOpen, 
  onClose, 
  onSave,
  currentBudget
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onSave: (amount: number) => void,
  currentBudget: number
}) => {
  const [amount, setAmount] = useState(currentBudget.toString());

  useEffect(() => {
    if (isOpen) setAmount(currentBudget.toString());
  }, [isOpen, currentBudget]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-on-surface">Set Monthly Goal</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-container-low rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Target Amount (₹)</label>
            <div className="relative">
               <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-on-surface-variant">₹</span>
               <input 
                 autoFocus
                 type="number"
                 placeholder="0"
                 className="w-full pl-12 pr-6 py-5 bg-surface-container-lowest border border-outline-variant rounded-2xl text-2xl font-black focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                 value={amount}
                 onChange={(e) => setAmount(e.target.value)}
               />
            </div>
          </div>

          <div className="p-4 bg-tertiary/10 rounded-2xl flex gap-3 items-start">
            <ShieldCheck size={20} className="text-tertiary shrink-0 mt-0.5" />
            <p className="text-xs font-medium text-on-tertiary-container/80 leading-relaxed">
              Your budget helps you stay on track. We'll update your health score and remaining calculations based on this target.
            </p>
          </div>

          <button 
            onClick={() => onSave(Number(amount) || 0)}
            className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 active:scale-95 transition-all text-lg"
          >
            Save Goal
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const AddTaskOverlay = ({ 
  isOpen, 
  onClose, 
  onAdd,
  members,
  categories,
  onAddCategory
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onAdd: (task: Omit<Task, 'id' | 'done' | 'createdAt' | 'updatedAt'>) => void,
  members: string[],
  categories: string[],
  onAddCategory: (cat: string) => void
}) => {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('General');
  const [user, setUser] = useState<string | null>(null);
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [dueDate, setDueDate] = useState<string>(dateUtils.getToday());
  const [time, setTime] = useState<string>('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customCat, setCustomCat] = useState('');

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        className="bg-white w-full max-w-xl rounded-t-[40px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-6 top-6 p-2 rounded-full hover:bg-surface-container transition-colors">
          <X className="text-outline" />
        </button>

        <h2 className="text-2xl font-bold mb-8">New Household Task</h2>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Task Name</label>
            <input 
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Change AC filters"
              className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Category</label>
              <div className="relative">
                {isAddingCustom ? (
                  <div className="flex gap-2">
                    <input 
                      autoFocus
                      className="flex-1 p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all text-sm"
                      placeholder="New..."
                      value={customCat}
                      onChange={(e) => setCustomCat(e.target.value)}
                    />
                    <button 
                      onClick={() => {
                        if (customCat.trim()) {
                          onAddCategory(customCat.trim());
                          setCategory(customCat.trim());
                          setCustomCat('');
                          setIsAddingCustom(false);
                        }
                      }}
                      className="bg-primary text-white px-3 rounded-xl active:scale-95 transition-all"
                    >
                      <Check size={18} />
                    </button>
                    <button 
                      onClick={() => setIsAddingCustom(false)}
                      className="bg-surface-container text-outline px-3 rounded-xl active:scale-95 transition-all"
                    >
                      <X size={18} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select 
                      value={category}
                      onChange={(e) => {
                        if (e.target.value === 'ADD_NEW') {
                          setIsAddingCustom(true);
                        } else {
                          setCategory(e.target.value);
                        }
                      }}
                      className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none appearance-none pr-10"
                    >
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                      <option value="ADD_NEW">+ Add Custom</option>
                    </select>
                    <ChevronRight size={18} className="absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-outline-variant pointer-events-none" />
                  </div>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Assign to</label>
              <div className="relative">
                <select 
                  value={user || ''}
                  onChange={(e) => setUser(e.target.value || null)}
                  className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none appearance-none pr-10"
                >
                  <option value="">Unassigned</option>
                  {members.map(u => <option key={u}>{u}</option>)}
                </select>
                <ChevronRight size={18} className="absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-outline-variant pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Due Date</label>
              <input 
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Priority</label>
              <div className="flex gap-2">
                 {(['Low', 'Medium', 'High'] as const).map(p => (
                   <button 
                    key={p}
                    onClick={() => setPriority(p)}
                    className={`flex-1 py-4 rounded-xl font-bold border-2 transition-all text-xs ${
                      priority === p ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant/30 text-outline'
                    }`}
                   >
                     {p}
                   </button>
                 ))}
              </div>
            </div>
          </div>

          <button 
            disabled={!label.trim()}
            onClick={() => {
              if (label.trim()) {
                onAdd({ label, category, user, priority, dueDate, time });
                setLabel('');
                setDueDate(dateUtils.getToday());
              }
            }}
            className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:active:scale-100 transition-all text-lg mt-4"
          >
            Create Task
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const AddExpenseOverlay = ({ 
  isOpen, 
  onClose, 
  onAdd,
  draft,
  categories,
  onAddCategory
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onAdd: (expense: Omit<Expense, 'id' | 'updatedAt'>) => void,
  draft?: { label: string, amount: string, category: string },
  categories: string[],
  onAddCategory: (cat: string) => void
}) => {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(dateUtils.getToday());
  const [category, setCategory] = useState('Grocery');
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customCat, setCustomCat] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLabel(draft?.label || '');
      setAmount(draft?.amount || '');
      setCategory(draft?.category || 'Grocery');
      setDate(dateUtils.getToday());
    }
  }, [isOpen, draft]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        className="bg-white w-full max-w-xl rounded-t-[40px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-6 top-6 p-2 rounded-full hover:bg-surface-container transition-colors">
          <X className="text-outline" />
        </button>

        <h2 className="text-2xl font-bold mb-8">Record Expense</h2>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Item Name</label>
            <input 
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Weekly Groceries"
              className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Amount (₹)</label>
              <input 
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Date</label>
              <input 
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Category</label>
            <div className="relative">
              {isAddingCustom ? (
                <div className="flex gap-2">
                  <input 
                    autoFocus
                    className="flex-1 p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all text-sm"
                    placeholder="New..."
                    value={customCat}
                    onChange={(e) => setCustomCat(e.target.value)}
                  />
                  <button 
                    onClick={() => {
                      if (customCat.trim()) {
                        onAddCategory(customCat.trim());
                        setCategory(customCat.trim());
                        setCustomCat('');
                        setIsAddingCustom(false);
                      }
                    }}
                    className="bg-primary text-white px-3 rounded-xl active:scale-95 transition-all outline-none"
                  >
                    <Check size={18} />
                  </button>
                  <button 
                    onClick={() => setIsAddingCustom(false)}
                    className="bg-surface-container text-outline px-3 rounded-xl active:scale-95 transition-all outline-none"
                  >
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <select 
                    value={category}
                    onChange={(e) => {
                      if (e.target.value === 'ADD_NEW') {
                        setIsAddingCustom(true);
                      } else {
                        setCategory(e.target.value);
                      }
                    }}
                    className="w-full p-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl font-medium focus:ring-2 focus:ring-primary outline-none appearance-none pr-10"
                  >
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    <option value="ADD_NEW">+ Add Custom</option>
                  </select>
                  <ChevronRight size={18} className="absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-outline-variant pointer-events-none" />
                </div>
              )}
            </div>
          </div>

          <button 
            disabled={!label.trim() || !amount}
            onClick={() => {
              if (label.trim() && amount) {
                onAdd({ label, amount: parseFloat(amount), category, date });
                setLabel('');
                setAmount('');
              }
            }}
            className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:active:scale-100 transition-all text-lg mt-4"
          >
            Save Expense
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const AddListOverlay = ({ 
  isOpen, 
  onClose, 
  onAdd 
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onAdd: (title: string) => void 
}) => {
  const [title, setTitle] = useState('');

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-6 top-6 p-2 rounded-full hover:bg-surface-container transition-colors">
          <X className="text-outline" size={20} />
        </button>

        <h2 className="text-2xl font-bold mb-6 text-on-surface">New List</h2>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-outline uppercase tracking-widest pl-1">List Name</label>
            <input 
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Grocery, Household"
              className="w-full p-4 bg-surface-container-lowest border border-outline-variant/30 rounded-2xl font-bold focus:ring-4 focus:ring-primary/10 outline-none transition-all text-on-surface"
            />
          </div>

          <button 
            disabled={!title.trim()}
            onClick={() => {
              onAdd(title.trim());
              setTitle('');
            }}
            className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:active:scale-100 transition-all text-lg"
          >
            Create List
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const TopBar = () => {
  const [hasNotif, setHasNotif] = useState(true);
  
  return (
    <header className="fixed top-0 w-full z-50 bg-surface-container-lowest border-b border-surface-container-high shadow-sm px-5 py-3 flex justify-between items-center transition-all">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-white shadow-sm bg-primary-fixed flex items-center justify-center text-primary">
          <Users size={18} />
        </div>
        <span className="font-display text-xl font-extrabold text-primary tracking-tight">Home Hub</span>
      </div>
      <button 
        onClick={() => setHasNotif(!hasNotif)}
        className="relative w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-container transition-colors active:scale-95 text-primary"
      >
        <Bell size={20} />
        {hasNotif && <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-surface-container-lowest"></span>}
      </button>
    </header>
  );
};

const BottomNav = ({ active, onChange }: { active: Screen, onChange: (s: Screen) => void }) => {
  const items = [
    { id: 'home', icon: HomeIcon, label: 'Home' },
    { id: 'tasks', icon: CheckSquare, label: 'Tasks' },
    { id: 'calendar', icon: Calendar, label: 'Calendar' },
    { id: 'lists', icon: List, label: 'Lists' },
    { id: 'more', icon: MoreHorizontal, label: 'More' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full z-50 bg-surface-container-lowest border-t border-surface-container-high shadow-[0_-4px_12px_rgba(0,106,106,0.05)] flex justify-around items-center px-4 pb-8 pt-3 rounded-t-2xl">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onChange(item.id as Screen)}
          className={`flex flex-col items-center justify-center px-4 py-1.5 rounded-xl transition-all duration-300 ease-out active:scale-90 ${
            active === item.id 
              ? 'bg-primary/10 text-primary' 
              : 'text-outline hover:text-primary transition-colors'
          }`}
        >
          <item.icon size={22} strokeWidth={active === item.id ? 2.5 : 2} fill={active === item.id ? "currentColor" : "none"} fillOpacity={0.1} />
          <span className={`text-[10px] font-display mt-0.5 ${active === item.id ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
        </button>
      ))}
    </nav>
  );
};

// --- Screens ---

const BudgetScreen = ({ 
  expenses, 
  budgetGoal,
  onDeleteExpense,
  onEditBudget
}: { 
  expenses: Expense[], 
  budgetGoal: number,
  onDeleteExpense: (id: number, title: string) => void,
  onEditBudget: () => void
}) => {
  const currentMonthExpenses = expenses.filter(e => dateUtils.isThisMonth(e.date));
  const totalSpent = currentMonthExpenses.reduce((sum, e) => sum + e.amount, 0);
  const spentPercent = (totalSpent / budgetGoal) * 100;

  const getHealthScore = () => {
    const dayOfMonth = new Date().getDate();
    const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const monthProgress = dayOfMonth / daysInMonth;
    
    if (totalSpent === 0) return { label: 'Excellent', color: 'text-primary' };
    
    // If spending is significantly ahead of month progress
    if (spentPercent > (monthProgress * 100) + 20) {
      return spentPercent > 100 ? { label: 'Critical', color: 'text-red-500' } : { label: 'Warning', color: 'text-tertiary' };
    }

    if (spentPercent < 50) return { label: 'Great', color: 'text-green-600' };
    if (spentPercent < 85) return { label: 'Good', color: 'text-primary' };
    return { label: 'Warning', color: 'text-tertiary' };
  };

  const health = getHealthScore();
  
  const getCatTotal = (catName: string) => {
    return currentMonthExpenses.filter(e => e.category === catName).reduce((sum, e) => sum + e.amount, 0);
  };

  const activeCategories = Array.from(new Set(currentMonthExpenses.map(e => e.category)));

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom duration-500">
      <header className="flex justify-between items-start">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl text-on-surface font-black">Budget Tracker</h1>
          <p className="text-sm font-medium text-outline">Manage household spending for {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}.</p>
        </div>
        <button 
          onClick={onEditBudget}
          className="p-3 bg-surface-container-high rounded-2xl hover:bg-surface-container text-primary active:scale-95 transition-all"
        >
          <Smartphone size={20} />
        </button>
      </header>

      <div className="bg-white border border-outline-variant p-8 rounded-[40px] shadow-sm flex flex-col items-center">
        <div className="relative w-48 h-48 flex items-center justify-center mb-6">
          <svg className="w-full h-full -rotate-90">
            <circle cx="96" cy="96" r="88" fill="none" stroke="currentColor" strokeWidth="12" className="text-surface-container-high" />
            <motion.circle 
              cx="96" cy="96" r="88" fill="none" stroke="currentColor" strokeWidth="12" 
              strokeDasharray={552.92}
              initial={{ strokeDashoffset: 552.92 }}
              animate={{ strokeDashoffset: budgetGoal > 0 ? 552.92 - (552.92 * Math.min(totalSpent / budgetGoal, 1)) : 0 }}
              className={spentPercent > 100 ? 'text-red-500' : 'text-primary'}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="text-3xl font-black">₹{totalSpent.toLocaleString()}</span>
            <span className="text-[10px] font-bold text-outline uppercase tracking-widest text-center px-4">Spent of ₹{budgetGoal.toLocaleString()}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-8 w-full border-t border-outline-variant pt-6">
          <div className="text-center">
            <p className="text-[10px] font-bold text-outline uppercase tracking-widest mb-1">Remaining</p>
            <p className={`text-2xl font-black ${totalSpent > budgetGoal ? 'text-red-500' : 'text-green-600'}`}>₹{Math.max(0, budgetGoal - totalSpent).toLocaleString()}</p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-bold text-outline uppercase tracking-widest mb-1">Health Score</p>
            <p className={`text-2xl font-black ${health.color}`}>{health.label}</p>
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <h3 className="text-xl font-bold">Monthly History</h3>
        <div className="space-y-3">
          {currentMonthExpenses.length === 0 ? (
            <div className="p-12 text-center border-2 border-dashed border-outline-variant/30 rounded-[32px] bg-surface-container-low text-outline font-medium">
              No expenses recorded this month.
            </div>
          ) : (
            currentMonthExpenses.map((expense) => (
              <div key={expense.id} className="flex items-center justify-between p-4 bg-white border border-outline-variant rounded-2xl group transition-all hover:border-primary">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                    <ShoppingBasket size={20} />
                  </div>
                  <div>
                    <span className="block font-bold">{expense.label}</span>
                    <span className="text-[10px] font-bold text-outline uppercase tracking-widest">{dateUtils.format(expense.date)} • {expense.category}</span>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-extrabold text-on-surface">₹{expense.amount.toLocaleString()}</span>
                  <button onClick={() => onDeleteExpense(expense.id, expense.label)} className="p-2 text-outline hover:text-red-500 transition-colors">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
const AddEventOverlay = ({ 
  isOpen, 
  onClose, 
  onAdd,
  categories,
  onAddCategory
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onAdd: (event: Omit<HouseholdEvent, 'id' | 'updatedAt'>) => void,
  categories: string[],
  onAddCategory: (cat: string) => void
}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(dateUtils.getToday());
  const [time, setTime] = useState('12:00');
  const [type, setType] = useState<string>(categories[0] || 'social');
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customCat, setCustomCat] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim()) {
      onAdd({ title, date, time, type: type as any });
      setTitle('');
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        className="bg-white w-full max-w-lg rounded-t-[40px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-1.5 bg-surface-container-high rounded-full mx-auto mb-8"></div>
        
        <header className="flex justify-between items-center mb-8">
          <h2 className="text-2xl font-bold text-on-surface">New Event</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-container-low rounded-full transition-colors text-outline">
            <X size={20} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Event Title</label>
            <input 
              autoFocus
              className="w-full px-6 py-4 bg-surface-container-lowest border border-outline-variant rounded-2xl font-medium focus:ring-4 focus:ring-primary/10 outline-none transition-all"
              placeholder="What's happening?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Date</label>
              <input 
                type="date"
                className="w-full px-6 py-4 bg-surface-container-lowest border border-outline-variant rounded-2xl font-medium focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Time</label>
              <input 
                type="time"
                className="w-full px-6 py-4 bg-surface-container-lowest border border-outline-variant rounded-2xl font-medium focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Category</label>
            <div className="grid grid-cols-2 gap-3">
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setType(cat)}
                  className={`px-4 py-3 rounded-xl font-bold border transition-all text-sm capitalize ${
                    type === cat 
                      ? 'bg-primary/10 border-primary text-primary' 
                      : 'bg-white border-outline-variant text-outline hover:bg-surface-container-low'
                  }`}
                >
                  {cat}
                </button>
              ))}
              {isAddingCustom ? (
                <div className="col-span-2 flex gap-2">
                  <input 
                    autoFocus
                    className="flex-1 px-4 py-2 bg-surface-container-low border border-outline-variant rounded-xl font-medium focus:ring-2 focus:ring-primary outline-none transition-all text-sm"
                    placeholder="New..."
                    value={customCat}
                    onChange={(e) => setCustomCat(e.target.value)}
                  />
                  <button 
                    type="button"
                    onClick={() => {
                      if (customCat.trim()) {
                        onAddCategory(customCat.trim());
                        setType(customCat.trim());
                        setCustomCat('');
                        setIsAddingCustom(false);
                      }
                    }}
                    className="bg-primary text-white px-3 rounded-xl active:scale-95 transition-all outline-none"
                  >
                    <Check size={18} />
                  </button>
                  <button 
                    type="button"
                    onClick={() => setIsAddingCustom(false)}
                    className="bg-surface-container text-outline px-3 rounded-xl active:scale-95 transition-all outline-none"
                  >
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAddingCustom(true)}
                  className="px-4 py-3 rounded-xl font-bold border border-dashed border-outline-variant text-outline-variant hover:border-primary hover:text-primary transition-all text-sm"
                >
                  + Custom
                </button>
              )}
            </div>
          </div>

          <button 
            type="submit"
            disabled={!title.trim()}
            className="w-full py-5 bg-primary text-white font-bold rounded-[24px] shadow-lg shadow-primary/20 hover:opacity-90 active:scale-[0.98] transition-all text-lg disabled:opacity-50 disabled:active:scale-100"
          >
            Create Event
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const AddDocumentOverlay = ({ 
  isOpen, 
  onClose, 
  onAdd,
  categories,
  onAddCategory
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onAdd: (doc: Omit<HouseholdDocument, 'id' | 'status' | 'updatedAt' | 'info'>) => void,
  categories: string[],
  onAddCategory: (cat: string) => void
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'pdf' | 'zip' | 'doc'>('pdf');
  const [file, setFile] = useState<File | null>(null);
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customCat, setCustomCat] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      // Auto-set name if empty
      if (!name) {
        const baseName = selectedFile.name.split('.').slice(0, -1).join('.');
        setName(baseName);
      }
      // Auto-set type based on extension
      const ext = selectedFile.name.split('.').pop()?.toLowerCase();
      if (ext === 'pdf') setType('pdf');
      else if (ext === 'zip') setType('zip');
      else if (ext === 'doc' || ext === 'docx') setType('doc');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim() && file) {
      onAdd({
        name: name.trim(),
        category,
        description: description.trim(),
        type,
        fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        originalFileName: file.name,
        file: file
      });
      setName('');
      setCategory('General');
      setDescription('');
      setType('pdf');
      setFile(null);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        className="w-full max-w-xl bg-white rounded-[40px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-6 top-6 p-2 bg-surface-container rounded-full text-outline hover:text-on-surface transition-colors">
          <X size={20} />
        </button>

        <h2 className="text-2xl font-black mb-6">Upload Document</h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-outline uppercase tracking-widest ml-1">Upload File</label>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={`w-full py-8 border-2 border-dashed rounded-3xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all ${file ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-primary hover:bg-surface-container-low'}`}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept=".pdf,.doc,.docx,.zip"
                onChange={handleFileChange}
              />
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${file ? 'bg-primary text-white' : 'bg-surface-container-high text-outline'}`}>
                <Upload size={24} />
              </div>
              <div className="text-center">
                <p className="font-bold text-sm text-on-surface">
                  {file ? file.name : 'Choose a file or drag & drop'}
                </p>
                <p className="text-[10px] font-bold text-outline uppercase tracking-widest mt-1">
                  PDF, DOC, DOCX, ZIP (Max 10MB)
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-outline uppercase tracking-widest ml-1">Document Name</label>
            <input 
              required
              className="w-full px-5 py-4 bg-surface-container-low border-none rounded-2xl font-bold focus:ring-2 focus:ring-primary shadow-sm transition-all text-on-surface" 
              placeholder="e.g. Lease Agreement 2025"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-outline uppercase tracking-widest ml-1">Category</label>
              <div className="relative">
                {isAddingCustom ? (
                  <div className="flex gap-2">
                    <input 
                      autoFocus
                      className="flex-1 px-4 py-4 bg-surface-container-low border-none rounded-2xl font-bold focus:ring-2 focus:ring-primary shadow-sm transition-all text-xs" 
                      placeholder="New..."
                      value={customCat}
                      onChange={(e) => setCustomCat(e.target.value)}
                    />
                    <button 
                      type="button"
                      onClick={() => {
                        if (customCat.trim()) {
                          onAddCategory(customCat.trim());
                          setCategory(customCat.trim());
                          setCustomCat('');
                          setIsAddingCustom(false);
                        }
                      }}
                      className="bg-primary text-white px-2 rounded-xl active:scale-95 transition-all outline-none"
                    >
                      <Check size={16} />
                    </button>
                    <button 
                      type="button"
                      onClick={() => setIsAddingCustom(false)}
                      className="bg-surface-container text-outline px-2 rounded-xl active:scale-95 transition-all outline-none"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select 
                      className="w-full px-5 py-4 bg-surface-container-low border-none rounded-2xl font-bold focus:ring-2 focus:ring-primary shadow-sm transition-all text-on-surface appearance-none pr-8"
                      value={category}
                      onChange={(e) => {
                        if (e.target.value === 'ADD_NEW') {
                          setIsAddingCustom(true);
                        } else {
                          setCategory(e.target.value);
                        }
                      }}
                    >
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                      <option value="ADD_NEW">+ Add Custom</option>
                    </select>
                    <ChevronRight size={16} className="absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-outline-variant pointer-events-none" />
                  </div>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-outline uppercase tracking-widest ml-1">File Type</label>
              <div className="flex gap-2">
                {(['pdf', 'zip', 'doc'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest border transition-all ${type === t ? 'bg-primary text-white border-primary shadow-md' : 'bg-surface-container-low border-outline-variant/30 text-outline'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-outline uppercase tracking-widest ml-1">Description (Optional)</label>
            <textarea 
              rows={2}
              className="w-full px-5 py-4 bg-surface-container-low border-none rounded-2xl font-bold focus:ring-2 focus:ring-primary shadow-sm transition-all text-on-surface resize-none" 
              placeholder="Brief summary of the document..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <button 
            type="submit"
            disabled={!name.trim() || !file}
            className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg active:scale-95 transition-all text-lg mt-4 flex items-center justify-center gap-2 disabled:opacity-50 disabled:active:scale-100"
          >
            <Upload size={22} /> Save Document
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const DocumentDetailOverlay = ({ 
  document, 
  isOpen, 
  onClose, 
  onArchive, 
  onDelete 
}: { 
  document: HouseholdDocument | null, 
  isOpen: boolean, 
  onClose: () => void,
  onArchive: (id: number) => void,
  onDelete: (id: number) => void
}) => {
  const [isDownloading, setIsDownloading] = useState(false);

  if (!isOpen || !document) return null;

  const handleDownload = () => {
    setIsDownloading(true);
    setTimeout(() => {
      setIsDownloading(false);
      try {
        let blob: Blob;
        let fileName = document.originalFileName || `${document.name}.${document.type}`;
        if (document.file) {
          blob = document.file;
        } else {
          const content = `Mock content for: ${document.name}\nCategory: ${document.category}\nDate: ${document.updatedAt}`;
          blob = new Blob([content], { type: 'text/plain' });
          if (!fileName.includes('.')) {
            fileName += `.${document.type === 'pdf' ? 'pdf' : document.type === 'zip' ? 'zip' : 'doc'}`;
          }
        }
        const url = window.URL.createObjectURL(blob);
        const a = window.document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = fileName;
        window.document.body.appendChild(a);
        a.click();
        window.document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } catch (error) {
        console.error('Download failed:', error);
      }
    }, 1200);
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        className="w-full max-w-xl bg-white rounded-[40px] p-8 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-6 top-6 p-2 bg-surface-container rounded-full text-outline hover:text-on-surface transition-colors">
          <X size={20} />
        </button>

        <div className="flex items-center gap-6 mb-8 mt-2">
          <div className={`w-20 h-20 rounded-3xl flex items-center justify-center ${document.type === 'pdf' ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-blue-500'}`}>
            <FileText size={40} />
          </div>
          <div>
            <h2 className="text-2xl font-black mb-1">{document.name}</h2>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest rounded-full">{document.category}</span>
              <span className="text-sm font-bold text-outline">{document.fileSize}</span>
            </div>
          </div>
        </div>

        <div className="space-y-6 mb-10">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <h4 className="text-[10px] font-black text-outline uppercase tracking-widest mb-2">Original File</h4>
              <p className="text-on-surface font-bold truncate">{document.originalFileName || 'N/A'}</p>
            </div>
            <div>
              <h4 className="text-[10px] font-black text-outline uppercase tracking-widest mb-2">File Size</h4>
              <p className="text-on-surface font-bold">{document.fileSize}</p>
            </div>
          </div>
          <div>
            <h4 className="text-[10px] font-black text-outline uppercase tracking-widest mb-2">Description</h4>
            <p className="text-on-surface-variant leading-relaxed">{document.description || 'No description provided.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <h4 className="text-[10px] font-black text-outline uppercase tracking-widest mb-1">Updated on</h4>
              <p className="font-bold">{dateUtils.format(document.updatedAt)}</p>
            </div>
            <div>
              <h4 className="text-[10px] font-black text-outline uppercase tracking-widest mb-1">Status</h4>
              <p className={`font-black ${document.status === 'Active' ? 'text-green-600' : 'text-orange-600'}`}>{document.status}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <button 
            disabled={isDownloading}
            onClick={handleDownload}
            className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {isDownloading ? (
              <>
                <RotateCcw size={20} className="animate-spin" /> Preparing File...
              </>
            ) : (
              <>
                <Download size={20} /> Download Original
              </>
            )}
          </button>
          <div className="grid grid-cols-2 gap-4">
            <button 
              onClick={() => { onArchive(document.id); onClose(); }}
              disabled={document.status === 'Archived'}
              className="py-4 bg-surface-container font-bold rounded-2xl hover:bg-surface-container-high transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Shield size={18} /> Archive
            </button>
            <button 
              onClick={() => { onDelete(document.id); onClose(); }}
              className="py-4 bg-red-50 text-red-600 font-bold rounded-2xl hover:bg-red-100 transition-colors flex items-center justify-center gap-2"
            >
              <Trash2 size={18} /> Delete
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

const DocumentsScreen = ({ documents, onArchive, onDelete, onShowAdd }: { documents: HouseholdDocument[], onArchive: (id: number) => void, onDelete: (id: number) => void, onShowAdd: () => void }) => {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<HouseholdDocument | null>(null);

  const categories = [
    { title: 'Legal', label: 'Legal & Lease', icon: Gavel },
    { title: 'Insurance', label: 'Insurance', icon: ShieldCheck },
    { title: 'Warranties', label: 'Warranties', icon: BadgeCheck },
    { title: 'Family', label: 'Family Records', icon: Users }
  ];

  const filteredDocs = documents.filter(d => {
    const matchesCategory = !selectedCategory || d.category === selectedCategory;
    const matchesSearch = d.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         d.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom duration-500">
      <header className="flex flex-col gap-6">
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-outline group-focus-within:text-primary transition-colors" size={20} />
          <input 
            className="w-full pl-12 pr-4 py-4 bg-surface-container-low border-none rounded-2xl font-medium focus:ring-2 focus:ring-primary shadow-sm transition-all placeholder:text-outline-variant text-on-surface" 
            placeholder="Search documents, file names..."
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <button 
          onClick={onShowAdd}
          className="flex items-center justify-center gap-2 bg-primary text-white py-4 rounded-2xl font-bold shadow-lg shadow-primary/10 active:scale-[0.98] transition-all"
        >
          <Upload size={20} /> Upload New
        </button>
      </header>

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold">Categories</h2>
          {selectedCategory && (
            <button onClick={() => setSelectedCategory(null)} className="text-primary text-xs font-black uppercase tracking-widest hover:underline">Clear Filter</button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {categories.map((cat, i) => (
            <div 
              key={i} 
              onClick={() => setSelectedCategory(cat.title)}
              className={`p-6 rounded-3xl border transition-all cursor-pointer shadow-sm group active:scale-95 ${selectedCategory === cat.title ? 'bg-primary border-primary text-white' : 'bg-white border-outline-variant/30 hover:border-primary'}`}
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform ${selectedCategory === cat.title ? 'bg-white/20 text-white' : 'bg-primary/5 text-primary'}`}>
                <cat.icon size={24} strokeWidth={2.5} />
              </div>
              <p className="text-lg font-bold mb-0.5">{cat.label}</p>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${selectedCategory === cat.title ? 'text-white/80' : 'text-outline'}`}>
                {documents.filter(d => d.category === cat.title).length} Files
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold">
            {selectedCategory ? `${selectedCategory} Documents` : 'All Documents'}
          </h2>
          <span className="text-[10px] font-black text-outline uppercase tracking-widest px-3 py-1 bg-surface-container rounded-full">
            {filteredDocs.length} Found
          </span>
        </div>
        <div className="space-y-4">
          {filteredDocs.length > 0 ? filteredDocs.map((doc, i) => (
            <div 
              key={doc.id} 
              onClick={() => setSelectedDoc(doc)}
              className="bg-white p-4 rounded-2xl border border-outline-variant/20 flex items-center justify-between hover:shadow-md transition-all active:scale-[0.99] cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${doc.type === 'pdf' ? 'bg-red-50 text-red-500' : doc.type === 'zip' ? 'bg-orange-50 text-orange-500' : 'bg-blue-50 text-blue-500'}`}>
                  {doc.type === 'pdf' ? <FileText size={24} /> : doc.type === 'zip' ? <FolderOpen size={24} /> : <FileText size={24} />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm text-on-surface line-clamp-1">{doc.name}</p>
                    {doc.status === 'Archived' && (
                      <span className="px-1.5 py-0.5 bg-outline-variant/30 text-outline text-[8px] font-black uppercase rounded">Archived</span>
                    )}
                  </div>
                  <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Updated {dateUtils.format(doc.updatedAt)} • {doc.fileSize}</p>
                </div>
              </div>
              <button className="p-2 text-outline hover:text-primary transition-colors">
                <ChevronRight size={20} />
              </button>
            </div>
          )) : (
            <div className="p-10 text-center border-2 border-dashed border-outline-variant/30 rounded-[32px] bg-surface-container-low">
              <div className="w-16 h-16 rounded-full bg-surface-container-high flex items-center justify-center text-outline-variant mx-auto mb-4">
                <FolderOpen size={32} />
              </div>
              <p className="font-bold text-outline">No documents found in this view.</p>
            </div>
          )}
        </div>
      </section>

      <DocumentDetailOverlay 
        isOpen={!!selectedDoc}
        document={selectedDoc}
        onClose={() => setSelectedDoc(null)}
        onArchive={onArchive}
        onDelete={onDelete}
      />
    </div>
  );
};

const SuccessScreen = ({ onBack, action }: { onBack: () => void, action: { title: string, subtitle: string, icon: any } | null }) => {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center relative py-12">
      <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-primary/5 rounded-full blur-3xl -z-10"></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-80 h-80 bg-tertiary/5 rounded-full blur-3xl -z-10"></div>
      
      <div className="relative mb-12">
        <div className="w-32 h-32 rounded-full bg-primary/5 flex items-center justify-center success-ring">
          <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center">
            <motion.div 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', damping: 12, stiffness: 200 }}
              className="w-16 h-16 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/30 text-white"
            >
              <Check size={40} strokeWidth={3} />
            </motion.div>
          </div>
        </div>
      </div>

      <div className="text-center mb-12 space-y-2">
        <motion.h1 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl text-on-surface"
        >
          {action?.title || 'Action Successful'}
        </motion.h1>
        <p className="text-lg text-on-surface-variant font-medium">{action?.subtitle || 'Everything updated in real-time.'}</p>
      </div>

      {action && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="w-full bg-white border border-outline-variant rounded-3xl p-6 shadow-xl shadow-primary/5 space-y-6 mb-12"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface-container-high flex items-center justify-center text-primary">
                <action.icon size={24} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Detail</p>
                <p className="text-xl font-bold">{action.subtitle}</p>
              </div>
            </div>
            <div className="text-right">
               <p className="text-[10px] font-bold text-outline uppercase tracking-widest mb-1.5">Status</p>
               <div className="flex items-center gap-2">
                 <div className="w-2.5 h-2.5 rounded-full bg-primary shadow-sm" />
                 <span className="font-bold text-sm">Completed</span>
               </div>
            </div>
          </div>
        </motion.div>
      )}

      <button 
        onClick={onBack}
        className="w-full py-5 bg-primary text-white font-bold rounded-2xl shadow-lg active:scale-95 transition-all text-lg max-w-sm"
      >
        Back to Dashboard
      </button>
    </div>
  );
};

const MoreScreen = ({ onNavigate, expenses, documents, budgetGoal }: { onNavigate: (s: Screen) => void, expenses: Expense[], documents: HouseholdDocument[], budgetGoal: number }) => {
  const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
  const budgetPercent = Math.min(Math.round((totalSpent / budgetGoal) * 100), 100);

  const sections = [
    { 
      title: 'Budget & Finance', 
      icon: List, 
      items: [
        { label: 'Budget Tracker', sub: 'Monthly overview & goals', val: `${budgetPercent}% Goal reached`, action: 'budget' }
      ]
    },
    { 
      title: 'Household Vault', 
      icon: FolderOpen, 
      items: [
        { label: 'Documents', sub: 'Leases, Insurance, Warranties', val: `${documents.length} Files`, action: 'documents' }
      ]
    }
  ];

  return (
    <div className="space-y-8 animate-in slide-in-from-left duration-500">
      <header>
        <h1 className="text-3xl text-on-surface">Family Hub</h1>
        <p className="text-sm font-medium text-outline">Manage your household ecosystems.</p>
      </header>

      <div className="space-y-6">
        {sections.map((section, idx) => (
          <section key={idx} className="space-y-3">
            <h3 className="text-sm font-bold text-outline flex items-center gap-2 uppercase tracking-widest pl-2">
              <section.icon size={16} /> {section.title}
            </h3>
            <div className="bg-white border border-outline-variant/30 rounded-3xl overflow-hidden shadow-sm">
              {section.items.map((item, i) => (
                <div 
                  key={i} 
                  onClick={() => onNavigate(item.action as Screen)}
                  className="p-5 flex items-center justify-between border-b last:border-0 border-surface-container transition-colors active:bg-surface-container-low cursor-pointer"
                >
                  <div>
                    <p className="font-bold">{item.label}</p>
                    <p className="text-[10px] font-bold text-outline uppercase tracking-wider">{item.sub}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary">{item.val}</span>
                    <ChevronRight size={18} className="text-outline-variant transition-transform group-active:translate-x-1" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="bg-white border border-outline-variant/30 rounded-3xl p-2 shadow-sm mt-8">
          <div 
            onClick={() => onNavigate('settings')}
            className="flex items-center justify-between p-4 rounded-2xl hover:bg-surface-container transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center text-outline group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                <Settings size={22} />
              </div>
              <div>
                <p className="font-bold">App Settings</p>
                <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Notifications & Privacy</p>
              </div>
            </div>
            <ChevronRight size={20} className="text-outline-variant group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>
    </div>
  );
}

const SettingsScreen = ({ 
  onBack, 
  onSignOut, 
  members, 
  setMembers, 
  profile, 
  setProfile 
}: { 
  onBack: () => void, 
  onSignOut: () => void,
  members: string[],
  setMembers: React.Dispatch<React.SetStateAction<string[]>>,
  profile: { name: string, email: string },
  setProfile: React.Dispatch<React.SetStateAction<{ name: string, email: string }>>
}) => {
  const [activeSub, setActiveSub] = useState<string | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  
  // Fake state for settings demo
  const [notifs, setNotifs] = useState({ tasks: true, budget: false, security: true });

  const menuItems = [
    { title: 'Profile', id: 'profile', icon: UserCircle },
    { title: 'Notifications', id: 'notifications', icon: Bell },
    { title: 'Household Settings', id: 'household', icon: HomeIcon },
    { title: 'Privacy & Security', id: 'privacy', icon: Shield },
    { title: 'Help & Support', id: 'help', icon: HelpCircle },
  ];

  if (showSignOutConfirm) {
    return (
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl text-center"
        >
          <div className="w-20 h-20 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-6">
            <LogOut size={40} />
          </div>
          <h2 className="text-2xl font-bold mb-2">Sign Out?</h2>
          <p className="text-outline font-medium mb-8">Are you sure you want to sign out of your Family Hub?</p>
          <div className="space-y-3">
            <button 
              onClick={onSignOut}
              className="w-full py-4 bg-red-500 text-white font-bold rounded-2xl shadow-lg shadow-red-500/20 active:scale-95 transition-all"
            >
              Confirm Sign Out
            </button>
            <button 
              onClick={() => setShowSignOutConfirm(false)}
              className="w-full py-4 bg-surface-container-high text-on-surface font-bold rounded-2xl active:scale-95 transition-all"
            >
              Cancel
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (activeSub === 'profile') {
    return (
      <div className="space-y-8 animate-in slide-in-from-right duration-300">
        <header className="flex items-center gap-4">
          <button onClick={() => setActiveSub(null)} className="p-2 -ml-2 hover:bg-surface-container rounded-full text-primary">
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold">Profile</h1>
        </header>
        <div className="space-y-6">
          <div className="text-center pb-4">
            <div className="w-24 h-24 rounded-full bg-primary-fixed text-primary flex items-center justify-center mx-auto mb-4 border-4 border-white shadow-md font-bold text-3xl">MF</div>
            <button className="text-primary font-bold text-sm">Change Photo</button>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-outline uppercase tracking-widest pl-1">Add Family Member</label>
              <div className="flex gap-2">
                <input 
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="e.g. Sarah"
                  className="flex-1 p-4 bg-white border border-outline-variant rounded-2xl font-bold focus:ring-2 focus:ring-primary outline-none"
                />
                <button 
                  onClick={() => {
                    if (newMemberName.trim()) {
                      setMembers(prev => [...prev, newMemberName.trim()]);
                      setNewMemberName('');
                    }
                  }}
                  disabled={!newMemberName.trim()}
                  className="px-6 bg-primary text-white font-bold rounded-2xl disabled:opacity-50 transition-all"
                >
                  Add
                </button>
              </div>
            </div>
            {members.length > 0 && (
              <div className="space-y-2">
                <label className="text-[10px] font-black text-outline uppercase tracking-widest pl-1">Current Members</label>
                <div className="flex flex-wrap gap-2">
                  {members.map((m, i) => (
                    <div key={i} className="px-4 py-2 bg-primary/10 text-primary rounded-xl font-bold flex items-center gap-2 group">
                      {m}
                      <button 
                        onClick={() => setMembers(prev => prev.filter((_, idx) => idx !== i))}
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Household Alias</label>
              <input 
                value={profile.name}
                onChange={(e) => setProfile(prev => ({ ...prev, name: e.target.value }))}
                className="w-full p-4 bg-white border border-outline-variant rounded-2xl font-bold focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-outline uppercase tracking-widest pl-1">Primary Email</label>
              <input 
                value={profile.email}
                onChange={(e) => setProfile(prev => ({ ...prev, email: e.target.value }))}
                className="w-full p-4 bg-white border border-outline-variant rounded-2xl font-bold focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
          </div>
          <button onClick={() => setActiveSub(null)} className="w-full py-4 bg-primary text-white font-bold rounded-2xl">Save Changes</button>
        </div>
      </div>
    );
  }

  if (activeSub === 'notifications') {
    return (
      <div className="space-y-8 animate-in slide-in-from-right duration-300">
        <header className="flex items-center gap-4">
          <button onClick={() => setActiveSub(null)} className="p-2 -ml-2 hover:bg-surface-container rounded-full text-primary">
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold">Notifications</h1>
        </header>
        <div className="bg-white rounded-3xl border border-outline-variant/30 overflow-hidden shadow-sm">
          {[
            { label: 'Task Reminders', key: 'tasks' as const },
            { label: 'Budget Alerts', key: 'budget' as const },
            { label: 'Security Alerts', key: 'security' as const },
          ].map((item) => (
            <button 
              key={item.key}
              onClick={() => setNotifs(prev => ({ ...prev, [item.key]: !prev[item.key] }))}
              className="w-full p-5 flex items-center justify-between border-b last:border-0 border-surface-container hover:bg-surface-container-low transition-colors"
            >
              <span className="font-bold">{item.label}</span>
              <div className={`w-12 h-6 rounded-full transition-colors relative flex items-center px-1 ${notifs[item.key] ? 'bg-primary' : 'bg-outline-variant'}`}>
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${notifs[item.key] ? 'translate-x-6' : 'translate-x-0'}`}></div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (activeSub === 'household') {
    return (
      <div className="space-y-8 animate-in slide-in-from-right duration-300">
        <header className="flex items-center gap-4">
          <button onClick={() => setActiveSub(null)} className="p-2 -ml-2 hover:bg-surface-container rounded-full text-primary">
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold">Household</h1>
        </header>
        <div className="bg-white rounded-3xl border border-outline-variant/30 overflow-hidden shadow-sm">
          {[
            { label: 'Home Address', val: 'Not set' },
            { label: 'WiFi Network', val: 'Not connected' },
            { label: 'Smart Hub Status', val: 'Inactive' },
          ].map((item, i) => (
            <div key={i} className="p-5 flex flex-col border-b last:border-0 border-surface-container">
              <span className="text-[10px] font-bold text-outline uppercase tracking-widest mb-1">{item.label}</span>
              <span className="font-bold">{item.val}</span>
            </div>
          ))}
        </div>
        <button onClick={() => setActiveSub(null)} className="w-full py-4 bg-primary text-white font-bold rounded-2xl">Manage Devices</button>
      </div>
    );
  }

  if (activeSub === 'privacy' || activeSub === 'help') {
    return (
      <div className="space-y-8 animate-in slide-in-from-right duration-300">
        <header className="flex items-center gap-4">
          <button onClick={() => setActiveSub(null)} className="p-2 -ml-2 hover:bg-surface-container rounded-full text-primary">
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold uppercase capitalize">{activeSub}</h1>
        </header>
        <div className="p-8 text-center bg-surface-container-low rounded-3xl border border-dashed border-outline-variant/30">
          <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-primary mx-auto mb-4 shadow-sm">
             {activeSub === 'privacy' ? <Shield size={32} /> : <HelpCircle size={32} />}
          </div>
          <p className="font-bold text-lg mb-2">Section Coming Soon</p>
          <p className="text-outline text-sm font-medium">We're working hard to bring you more security and support features.</p>
        </div>
        <button onClick={() => setActiveSub(null)} className="w-full py-4 bg-surface-container-high font-bold rounded-2xl">Return to Settings</button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <header className="flex items-center gap-4">
        <button onClick={onBack} className="p-2 -ml-2 hover:bg-surface-container rounded-full text-primary">
          <X size={24} />
        </button>
        <h1 className="text-3xl font-bold">Settings</h1>
      </header>
      <div className="bg-white rounded-3xl border border-outline-variant/30 overflow-hidden shadow-sm">
        {menuItems.map((item, i) => (
          <div 
            key={i} 
            onClick={() => setActiveSub(item.id)}
            className="p-5 flex items-center gap-4 border-b last:border-0 border-surface-container hover:bg-surface-container-low cursor-pointer transition-colors active:bg-surface-container"
          >
            <div className="text-primary">
              <item.icon size={20} />
            </div>
            <span className="font-bold flex-1">{item.title}</span>
            <ChevronRight size={18} className="text-outline-variant" />
          </div>
        ))}
      </div>
      <button 
        onClick={() => setShowSignOutConfirm(true)}
        className="w-full py-5 bg-red-50 text-red-500 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-red-100 transition-colors active:scale-95"
      >
        <LogOut size={20} /> Sign Out
      </button>
    </div>
  );
};

const CalendarScreen = ({ 
  events, 
  onDeleteEvent,
  onShowAdd
}: { 
  events: HouseholdEvent[], 
  onDeleteEvent: (id: number, title: string) => void,
  onShowAdd: () => void
}) => {
  const today = dateUtils.getToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewDate, setViewDate] = useState(new Date());
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const currentMonthLabel = viewDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = new Date(year, month, 1).getDay();

  const getDateStr = (day: number) => {
    return `${year}-${(month + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
  };

  const selectedEvents = events.filter(e => e.date === selectedDate);
  
  return (
    <div className="space-y-8 animate-in slide-in-from-right duration-500">
      <header className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl text-on-surface font-black">Calendar</h1>
          <p className="text-sm font-medium text-outline">Family schedule at a glance.</p>
        </div>
        <button 
          onClick={onShowAdd}
          className="p-4 bg-primary text-white rounded-2xl shadow-lg shadow-primary/20 hover:opacity-90 active:scale-95 transition-all"
        >
          <Plus size={24} />
        </button>
      </header>

      <div className="bg-white p-6 rounded-[40px] border border-outline-variant/30 shadow-sm transition-all pb-8">
        <div className="flex justify-between items-center mb-8 px-2">
          <h3 className="font-extrabold text-xl text-on-surface">{currentMonthLabel}</h3>
          <div className="flex gap-2">
            <button onClick={prevMonth} className="p-2 hover:bg-surface-container-low rounded-xl transition-colors"><ChevronRight size={20} className="rotate-180 text-outline-variant" /></button>
            <button onClick={nextMonth} className="p-2 hover:bg-surface-container-low rounded-xl transition-colors"><ChevronRight size={20} className="text-outline-variant" /></button>
          </div>
        </div>
        
        <div className="grid grid-cols-7 gap-1 text-center mb-6">
          {['S','M','T','W','T','F','S'].map((d, i) => (
            <span key={i} className="text-[10px] font-black text-outline uppercase tracking-widest">{d}</span>
          ))}
        </div>
        
        <div className="grid grid-cols-7 gap-y-2 gap-x-1">
          {Array.from({ length: firstDayOfMonth }).map((_, i) => (
            <div key={`empty-${i}`} className="h-11 w-11" />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
            const dateStr = getDateStr(day);
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === today;
            const hasEvents = events.some(e => e.date === dateStr);
            
            return (
              <button 
                key={day} 
                onClick={() => setSelectedDate(dateStr)}
                className={`h-11 w-11 flex flex-col items-center justify-center rounded-2xl text-sm font-bold transition-all relative group active:scale-90 ${
                  isSelected ? 'bg-primary text-white shadow-xl shadow-primary/20' : 
                  isToday ? 'bg-primary/5 text-primary' :
                  'hover:bg-surface-container-low text-on-surface-variant'
                } ${hasEvents && !isSelected ? 'text-primary' : ''}`}
              >
                <span>{day}</span>
                {hasEvents && (
                  <div className={`absolute bottom-2 w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-primary'} shadow-sm`}></div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <section className="space-y-4 pb-20">
        <h3 className="text-xl font-bold flex items-center justify-between px-2">
          <span className="text-on-surface">Events for {selectedDate === today ? 'Today' : new Date(selectedDate).toLocaleDateString('default', { month: 'short', day: 'numeric' })}</span>
          <span className="text-[10px] font-black text-outline uppercase tracking-widest bg-surface-container/50 px-3 py-1 rounded-full">
            {selectedEvents.length} found
          </span>
        </h3>
        
        <div className="space-y-3">
          {selectedEvents.length > 0 ? (
            selectedEvents.map(event => (
              <div key={event.id} className="bg-white p-5 rounded-[28px] border border-outline-variant/30 flex items-center gap-5 transition-all active:scale-[0.99] group shadow-sm hover:border-primary">
                <div className={`w-14 h-14 rounded-[20px] flex items-center justify-center shrink-0 ${
                  event.type === 'school' ? 'bg-blue-50 text-blue-600' :
                  event.type === 'medical' ? 'bg-red-50 text-red-600' :
                  event.type === 'maintenance' ? 'bg-orange-50 text-orange-600' :
                  'bg-primary/10 text-primary'
                }`}>
                  {event.type === 'school' ? <Users size={24} /> : event.type === 'medical' ? <ShieldCheck size={24} /> : <Zap size={24} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-on-surface text-lg leading-tight truncate">{event.title}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-[10px] font-black text-outline uppercase tracking-widest bg-surface-container-high px-2 py-0.5 rounded">{event.time}</span>
                    <span className="text-[10px] font-black text-primary uppercase tracking-widest">{event.type}</span>
                  </div>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteEvent(event.id, event.title);
                  }}
                  className="p-3 text-outline-variant hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all opacity-0 group-hover:opacity-100"
                >
                  <Trash2 size={20} />
                </button>
              </div>
            ))
          ) : (
            <div className="py-16 px-8 text-center border-2 border-dashed border-outline-variant/30 rounded-[48px] bg-surface-container-low transition-colors hover:bg-surface-container-high/50 group">
              <div className="w-20 h-20 bg-white shadow-sm rounded-full flex items-center justify-center mx-auto mb-6 text-outline-variant group-hover:scale-110 transition-transform">
                <Calendar size={40} />
              </div>
              <p className="text-outline font-black text-xl mb-2">Clear Schedule</p>
              <p className="text-sm text-outline-variant font-bold mb-8 max-w-[200px] mx-auto leading-relaxed underline decoration-primary/20">Nothing planned for this day yet.</p>
              <button 
                onClick={onShowAdd}
                className="px-10 py-5 bg-primary text-white font-black rounded-3xl text-sm shadow-xl shadow-primary/20 active:scale-95 transition-all"
              >
                Book Something
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

const ListsScreen = ({ 
  lists, 
  onToggleItem, 
  onAddItem,
  onDeleteItem,
  onDeleteList,
  onShowAddList
}: { 
  lists: HouseholdList[], 
  onToggleItem: (listId: number, itemId: number) => void, 
  onAddItem: (listId: number, text: string) => void,
  onDeleteItem: (listId: number, itemId: number, text: string) => void,
  onDeleteList: (id: number, title: string) => void,
  onShowAddList: () => void
}) => {
  const [activeList, setActiveList] = useState<number | null>(lists.length > 0 ? lists[0].id : null);
  const [isAdding, setIsAdding] = useState(false);
  const [newItemText, setNewItemText] = useState('');

  // Sync active list when lists change (e.g. deletion or creation)
  useEffect(() => {
    if (activeList === null && lists.length > 0) {
      setActiveList(lists[lists.length - 1].id);
    } else if (activeList !== null && !lists.some(l => l.id === activeList)) {
      setActiveList(lists.length > 0 ? lists[0].id : null);
    }
  }, [lists, activeList]);

  const currentList = lists.find(l => l.id === activeList);

  const handleAddSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (newItemText.trim() && activeList) {
      onAddItem(activeList, newItemText);
      setNewItemText('');
      setIsAdding(false);
    }
  };

  if (lists.length === 0) {
    return (
      <div className="space-y-8 animate-in slide-in-from-left duration-500">
        <header>
          <h1 className="text-3xl font-black text-on-surface">Lists</h1>
          <p className="text-sm font-bold text-outline">Household essentials tracker.</p>
        </header>
        <div className="p-16 text-center bg-white border-2 border-dashed border-outline-variant rounded-[48px] shadow-sm flex flex-col items-center">
          <div className="w-24 h-24 bg-surface-container rounded-full flex items-center justify-center mb-8 text-outline-variant">
            <List size={48} />
          </div>
          <h3 className="text-2xl font-black mb-3 text-on-surface">No lists found</h3>
          <p className="text-outline-variant font-bold max-w-[280px] mb-10 leading-relaxed">Organize your grocery runs and household chores with custom lists.</p>
          <button 
            onClick={onShowAddList}
            className="px-8 py-4 bg-primary text-white font-black rounded-3xl shadow-xl shadow-primary/20 active:scale-95 transition-all flex items-center gap-3"
          >
            <Plus size={24} strokeWidth={3} /> Create First List
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in slide-in-from-left duration-500 pb-20">
      <header className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-black text-on-surface">Lists</h1>
          <p className="text-sm font-bold text-outline">Household essentials tracker.</p>
        </div>
        <button 
          onClick={onShowAddList}
          className="bg-surface-container text-primary p-4 rounded-3xl active:scale-90 transition-transform font-black text-xs uppercase tracking-widest flex items-center gap-2"
        >
          <Plus size={18} strokeWidth={3} /> New List
        </button>
      </header>

      <section className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-2">
        {lists.map(list => (
          <div key={list.id} className="relative group flex-shrink-0">
            <button 
              onClick={() => setActiveList(list.id)}
              className={`px-6 py-4 rounded-[24px] font-black whitespace-nowrap transition-all pr-12 text-sm tracking-wide ${
                activeList === list.id ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'bg-white border border-outline-variant text-outline hover:border-primary'
              }`}
            >
              {list.title}
              <span className={`ml-3 opacity-60 text-[10px]`}>({list.items.length})</span>
            </button>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onDeleteList(list.id, list.title);
              }}
              className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full transition-all ${
                activeList === list.id ? 'text-white/40 hover:text-white hover:bg-white/10' : 'text-outline-variant hover:text-red-500 hover:bg-red-50'
              }`}
            >
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>
        ))}
      </section>

      <div className="bg-white rounded-[40px] border border-outline-variant/30 overflow-hidden shadow-xl shadow-surface-container/20">
        <div className="p-6 border-b border-surface-container-low flex justify-between items-center bg-surface-container-lowest">
           <h2 className="text-xl font-black text-on-surface">{currentList?.title}</h2>
           <div className="flex gap-1">
              <span className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-black rounded-full uppercase tracking-widest">
                {currentList?.items.filter(i => i.done).length} / {currentList?.items.length} Done
              </span>
           </div>
        </div>

        <div className="divide-y divide-surface-container-low">
          {currentList?.items.map(item => (
            <div 
              key={item.id} 
              className="p-6 flex items-center gap-5 transition-colors active:bg-surface-container-low cursor-pointer group"
              onClick={() => onToggleItem(currentList.id, item.id)}
            >
              <div 
                className={`w-7 h-7 rounded-xl border-2 flex items-center justify-center transition-all ${
                  item.done ? 'bg-green-500 border-green-500 shadow-sm' : 'border-outline group-hover:border-primary'
                }`}
              >
                {item.done && <Check size={16} className="text-white" strokeWidth={3} />}
              </div>
              <span 
                className={`flex-1 font-bold text-lg transition-all ${item.done ? 'line-through text-outline italic opacity-60' : 'text-on-surface'}`}
              >
                {item.text}
              </span>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteItem(currentList.id, item.id, item.text);
                }}
                className="p-3 text-outline-variant hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all opacity-0 group-hover:opacity-100"
              >
                <Trash2 size={20} />
              </button>
            </div>
          ))}
        </div>
        
        {(!currentList || currentList.items.length === 0) && !isAdding && (
          <div className="p-16 text-center flex flex-col items-center">
            <div className="w-16 h-16 bg-surface-container-low rounded-full flex items-center justify-center mb-4 text-outline-variant opacity-40">
              <ShoppingBasket size={32} />
            </div>
            <p className="text-outline font-black">List is empty</p>
            <p className="text-outline-variant font-bold text-sm">Add items you need to track.</p>
          </div>
        )}

        {isAdding ? (
          <form 
            onSubmit={handleAddSubmit}
            className="p-6 bg-primary/5 flex gap-4 animate-in slide-in-from-bottom duration-300"
          >
            <input 
              autoFocus
              className="flex-1 bg-white px-5 py-4 rounded-2xl font-bold border-2 border-primary/20 focus:border-primary outline-none shadow-inner" 
              placeholder="What do we need?"
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setIsAdding(false)}
            />
            <div className="flex gap-2">
              <button 
                type="submit"
                disabled={!newItemText.trim()}
                className="bg-primary text-white px-6 rounded-2xl active:scale-95 disabled:opacity-50 transition-all font-black"
              >
                Add
              </button>
              <button 
                type="button"
                onClick={() => setIsAdding(false)}
                className="bg-surface-container text-outline px-4 rounded-2xl active:scale-95 transition-all font-black"
              >
                <X size={20} />
              </button>
            </div>
          </form>
        ) : (
          <button 
            onClick={() => setIsAdding(true)}
            className="w-full p-8 flex items-center justify-center gap-3 text-primary font-black hover:bg-primary/5 transition-colors active:bg-primary/10 border-t border-surface-container-low"
          >
            <Plus size={24} strokeWidth={3} /> Add Item to {currentList?.title}
          </button>
        )}
      </div>
    </div>
  );
};

// --- Sample Data ---
const INITIAL_DATA = {
  tasks: [
    { id: 1, label: 'Change AC filters', category: 'Maintenance', dueDate: dateUtils.getToday(), done: false, user: 'Alex', priority: 'High', createdAt: dateUtils.getNow(), updatedAt: dateUtils.getNow() },
    { id: 2, label: 'Water garden plants', category: 'Garden', dueDate: dateUtils.getToday(), done: true, user: 'Sarah', priority: 'Medium', createdAt: dateUtils.getNow(), updatedAt: dateUtils.getNow() },
    { id: 3, label: 'Check smoke detector batteries', category: 'Maintenance', dueDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0], done: false, user: null, priority: 'High', createdAt: dateUtils.getNow(), updatedAt: dateUtils.getNow() }
  ] as Task[],
  expenses: [
    { id: 1, label: 'Weekly Groceries', amount: 4500, category: 'Grocery', date: dateUtils.getToday(), updatedAt: dateUtils.getNow() },
    { id: 2, label: 'Electric Bill', amount: 12000, category: 'Bills', date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0], updatedAt: dateUtils.getNow() }
  ] as Expense[],
  events: [
    { id: 1, title: 'Dental Checkup - Riley', date: dateUtils.getToday(), time: '14:30', type: 'medical', updatedAt: dateUtils.getNow() },
    { id: 2, title: 'School Play', date: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0], time: '18:00', type: 'school', updatedAt: dateUtils.getNow() }
  ] as HouseholdEvent[],
  documents: [
    { id: 1, name: 'House Lease 2025', info: 'Active', type: 'pdf', category: 'Lease', status: 'Active', fileSize: '2.4 MB', updatedAt: dateUtils.getNow() },
    { id: 2, name: 'Home Insurance Policy', info: 'Active', type: 'pdf', category: 'Insurance', status: 'Active', fileSize: '1.8 MB', updatedAt: dateUtils.getNow() }
  ] as HouseholdDocument[],
  lists: [
    { id: 1, title: 'Grocery List', items: [{ id: 1, text: 'Milk', done: false, updatedAt: dateUtils.getNow() }, { id: 2, text: 'Eggs', done: true, updatedAt: dateUtils.getNow() }], updatedAt: dateUtils.getNow() },
    { id: 2, title: 'Home DIY', items: [{ id: 3, text: 'Paint brushes', done: false, updatedAt: dateUtils.getNow() }], updatedAt: dateUtils.getNow() }
  ] as HouseholdList[],
  members: ['Alex', 'Sarah', 'Riley'],
  profile: { name: 'The Millers', email: 'millers@familyhub.com' },
  budgetGoal: 65000,
  categories: {
    tasks: ['General', 'Kitchen', 'Garden', 'Pets', 'Maintenance', 'Outdoor'],
    expenses: ['General', 'Grocery', 'Bills', 'Shopping', 'Health', 'Transport'],
    documents: ['Lease', 'Insurance', 'Warranties', 'Other'],
    events: ['social', 'school', 'medical', 'maintenance']
  }
};

// --- Main App ---
  
  export default function App() {
    const [currentScreen, setCurrentScreen] = useState<Screen>('home');
    const [activeMember, setActiveMember] = useState<string | null>(null);
    const [tasks, setTasks] = useState<Task[]>(() => {
      const saved = localStorage.getItem('hh_tasks');
      return saved ? JSON.parse(saved) : INITIAL_DATA.tasks;
    });
    const [expenses, setExpenses] = useState<Expense[]>(() => {
      const saved = localStorage.getItem('hh_expenses');
      return saved ? JSON.parse(saved) : INITIAL_DATA.expenses;
    });
    const [events, setEvents] = useState<HouseholdEvent[]>(() => {
      const saved = localStorage.getItem('hh_events');
      return saved ? JSON.parse(saved) : INITIAL_DATA.events;
    });
    const [documents, setDocuments] = useState<HouseholdDocument[]>(() => {
      const saved = localStorage.getItem('hh_documents');
      return saved ? JSON.parse(saved) : INITIAL_DATA.documents;
    });
    const [lists, setLists] = useState<HouseholdList[]>(() => {
      const saved = localStorage.getItem('hh_lists');
      return saved ? JSON.parse(saved) : INITIAL_DATA.lists;
    });
    const [members, setMembers] = useState<string[]>(() => {
      const saved = localStorage.getItem('hh_members');
      return saved ? JSON.parse(saved) : INITIAL_DATA.members;
    });
    const [profile, setProfile] = useState(() => {
      const saved = localStorage.getItem('hh_profile');
      return saved ? JSON.parse(saved) : INITIAL_DATA.profile;
    });
    const [budgetGoal, setBudgetGoal] = useState(() => {
      const saved = localStorage.getItem('hh_budget');
      return saved ? Number(saved) : INITIAL_DATA.budgetGoal;
    });
    const [customCategories, setCustomCategories] = useState(() => {
      const saved = localStorage.getItem('hh_categories');
      return saved ? JSON.parse(saved) : INITIAL_DATA.categories;
    });

    // Save to localStorage
    useEffect(() => { localStorage.setItem('hh_tasks', JSON.stringify(tasks)); }, [tasks]);
    useEffect(() => { localStorage.setItem('hh_expenses', JSON.stringify(expenses)); }, [expenses]);
    useEffect(() => { localStorage.setItem('hh_events', JSON.stringify(events)); }, [events]);
    useEffect(() => { localStorage.setItem('hh_documents', JSON.stringify(documents)); }, [documents]);
    useEffect(() => { localStorage.setItem('hh_lists', JSON.stringify(lists)); }, [lists]);
    useEffect(() => { localStorage.setItem('hh_members', JSON.stringify(members)); }, [members]);
    useEffect(() => { localStorage.setItem('hh_profile', JSON.stringify(profile)); }, [profile]);
    useEffect(() => { localStorage.setItem('hh_budget', budgetGoal.toString()); }, [budgetGoal]);
    useEffect(() => { localStorage.setItem('hh_categories', JSON.stringify(customCategories)); }, [customCategories]);

  const [isAddingTask, setIsAddingTask] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [isAddingDocument, setIsAddingDocument] = useState(false);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [isAddingList, setIsAddingList] = useState(false);
  const [expenseDraft, setExpenseDraft] = useState<{ label: string, amount: string, category: string } | undefined>(undefined);
  const [lastAction, setLastAction] = useState<{ title: string, subtitle: string, icon: any } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<DeleteTarget | null>(null);

    const [aiInsight, setAiInsight] = useState<string | null>(null);
    const [isGeneratingAI, setIsGeneratingAI] = useState(false);

    const generateAIInsights = async () => {
      if (isGeneratingAI) return;
      setIsGeneratingAI(true);
      try {
        const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (process.env as any).GEMINI_API_KEY;
        
        if (!apiKey || apiKey === "REPLACE_WITH_KEY_IF_NEEDED") {
          setAiInsight("Focus on your top priorities today! Your household is running smoothly.");
          return;
        }

        const genAI = new GoogleGenAI({ apiKey });
        
        const summary = {
          tasks: tasks.filter(t => !t.done).length,
          overdue: tasks.filter(t => dateUtils.isOverdue(t.dueDate, t.done)).length,
          budget: { spent: expenses.reduce((sum, e) => sum + e.amount, 0), goal: budgetGoal }
        };

        const prompt = `You are a helpful household AI assistant. Based on this status: 
        - Pending Tasks: ${summary.tasks}
        - Overdue Tasks: ${summary.overdue}
        - Budget: ₹${summary.budget.spent} spent of ₹${summary.budget.goal} goal.
        
        Provide a 1-sentence supportive "Smart Insight" for the family dashboard. Keep it concise, premium, and actionable. Do not use markdown formatting.`;

        const response = await genAI.models.generateContent({
          model: 'gemini-1.5-flash',
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        });
        
        setAiInsight(response.text);
      } catch (error) {
        console.error("AI Generation Error:", error);
        setAiInsight("AI is taking a break. You're doing great keeping the home organized!");
      } finally {
        setIsGeneratingAI(false);
      }
    };

    useEffect(() => {
      if (currentScreen === 'home' && !aiInsight) {
        generateAIInsights();
      }
    }, [currentScreen]);

  const deleteTask = (id: number) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    setConfirmDelete(null);
  };

  const deleteExpense = (id: number) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    setConfirmDelete(null);
  };

  const deleteEvent = (id: number) => {
    setEvents(prev => prev.filter(e => e.id !== id));
    setConfirmDelete(null);
  };

  const deleteListItem = (listId: number, itemId: number) => {
    setLists(prev => prev.map(list => list.id === listId ? {
      ...list,
      items: list.items.filter(item => item.id !== itemId)
    } : list));
    setConfirmDelete(null);
  };

  const deleteList = (id: number) => {
    setLists(prev => prev.filter(l => l.id !== id));
    setConfirmDelete(null);
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    switch(confirmDelete.type) {
      case 'task': deleteTask(confirmDelete.id); break;
      case 'expense': deleteExpense(confirmDelete.id); break;
      case 'document': deleteDocument(confirmDelete.id); setConfirmDelete(null); break;
      case 'event': deleteEvent(confirmDelete.id); break;
      case 'listItem': if(confirmDelete.listId) deleteListItem(confirmDelete.listId, confirmDelete.id); break;
      case 'list' as any: deleteList(confirmDelete.id); break;
    }
  };

  const archiveDocument = (id: number) => {
    setDocuments(prev => prev.map(doc => doc.id === id ? { ...doc, status: 'Archived', updatedAt: dateUtils.getNow() } : doc));
  };

  const deleteDocument = (id: number) => {
    setDocuments(prev => prev.filter(doc => doc.id !== id));
  };

  const addDocument = (docData: Omit<HouseholdDocument, 'id' | 'status' | 'updatedAt'>) => {
    const newDoc: HouseholdDocument = {
      ...docData,
      id: documents.length > 0 ? Math.max(...documents.map(d => d.id)) + 1 : 1,
      status: 'Active',
      updatedAt: dateUtils.getNow(),
      info: `Uploaded ${dateUtils.getRelative(dateUtils.getToday())}`
    };
    setDocuments(prev => [newDoc, ...prev]);
    setLastAction({
      title: 'Document Uploaded',
      subtitle: `${docData.name} saved to ${docData.category}`,
      icon: FolderOpen
    });
    setIsAddingDocument(false);
    setCurrentScreen('success');
  };

  const addEvent = (eventData: Omit<HouseholdEvent, 'id' | 'updatedAt'>) => {
    const newEvent: HouseholdEvent = {
      ...eventData,
      id: events.length > 0 ? Math.max(...events.map(e => e.id)) + 1 : 1,
      updatedAt: dateUtils.getNow()
    };
    setEvents(prev => [...prev, newEvent]);
    setLastAction({
      title: 'Event Scheduled',
      subtitle: `${eventData.title} on ${dateUtils.format(eventData.date)}`,
      icon: Calendar
    });
    setIsAddingEvent(false);
    setCurrentScreen('success');
  };

  const addExpense = (expenseData: Omit<Expense, 'id' | 'updatedAt'>) => {
    const newExpense: Expense = {
      ...expenseData,
      id: expenses.length > 0 ? Math.max(...expenses.map(e => e.id)) + 1 : 1,
      updatedAt: dateUtils.getNow()
    };
    setExpenses(prev => [...prev, newExpense]);
    setLastAction({
      title: 'Expense Recorded',
      subtitle: `${expenseData.label} • ₹${expenseData.amount}`,
      icon: Smartphone
    });
    setIsAddingExpense(false);
    setCurrentScreen('success');
  };

  const addTask = (taskData: Omit<Task, 'id' | 'done' | 'createdAt' | 'updatedAt'>) => {
    const newTask: Task = {
      ...taskData,
      id: tasks.length > 0 ? Math.max(...tasks.map(t => t.id)) + 1 : 1,
      done: false,
      createdAt: dateUtils.getNow(),
      updatedAt: dateUtils.getNow()
    };
    setTasks(prev => [newTask, ...prev]);
    setLastAction({
      title: 'Task Created',
      subtitle: `${taskData.label} assigned to ${taskData.user || 'Anyone'}`,
      icon: CheckSquare
    });
    setIsAddingTask(false);
    setCurrentScreen('success');
  };

  const addCategory = (module: keyof typeof customCategories, newCat: string) => {
    if (!newCat.trim()) return;
    setCustomCategories(prev => ({
      ...prev,
      [module]: prev[module].includes(newCat) ? prev[module] : [...prev[module], newCat]
    }));
  };

  const toggleTask = (id: number) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, done: !t.done } : t));
  };

  const toggleListItem = (listId: number, itemId: number) => {
    setLists(prev => prev.map(list => list.id === listId ? {
      ...list,
      updatedAt: dateUtils.getNow(),
      items: list.items.map(item => item.id === itemId ? { ...item, done: !item.done, updatedAt: dateUtils.getNow() } : item)
    } : list));
  };

  const addListItem = (listId: number, text: string) => {
    if (!text.trim()) return;
    setLists(prev => prev.map(list => list.id === listId ? {
      ...list,
      updatedAt: dateUtils.getNow(),
      items: [...list.items, { id: Date.now(), text, done: false, updatedAt: dateUtils.getNow() }]
    } : list));
  };

  const addList = (title: string) => {
    if (!title.trim()) return;
    const newList: HouseholdList = {
      id: Date.now(),
      title: title.trim(),
      items: [],
      updatedAt: dateUtils.getNow()
    };
    setLists(prev => [...prev, newList]);
    setIsAddingList(false);
  };

  // --- Screens with State Logic ---

  const HomeScreen = ({ onNavigate, onRecordExpense, onPayBill, budgetGoal, events }: { onNavigate: (s: Screen) => void, onRecordExpense: () => void, onPayBill: (bill: { label: string, amount: string, category: string }) => void, budgetGoal: number, events: HouseholdEvent[] }) => {
    const today = dateUtils.getToday();
    const todayEvents = events.filter(e => e.date === today);
    const activeTasks = tasks.filter(t => !t.done);
    const overdueTasks = tasks.filter(t => dateUtils.isOverdue(t.dueDate, t.done));
    const totalSpentThisMonth = expenses.filter(e => dateUtils.isThisMonth(e.date)).reduce((sum, e) => sum + e.amount, 0);
    
    // Priorities are overdue first, then upcoming
    const priorities = [...overdueTasks, ...activeTasks.filter(t => !dateUtils.isOverdue(t.dueDate, t.done))].slice(0, 3);
    
    return (
      <div className="space-y-8 animate-in fade-in duration-500">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl text-on-surface font-black">Good morning, {profile.name}</h1>
          <p className="text-lg text-on-surface-variant font-medium">Your home hub is ready.</p>
        </header>

        <section className="flex gap-4 overflow-x-auto no-scrollbar -mx-5 px-5">
          <button onClick={() => onNavigate('tasks')} className="flex items-center gap-2 bg-primary text-white px-6 py-4 rounded-2xl font-bold shadow-lg shadow-primary/20 hover:opacity-90 active:scale-95 transition-all whitespace-nowrap">
            <Plus size={20} /> Add Task
          </button>
          <button onClick={onRecordExpense} className="flex items-center gap-2 bg-white text-primary border border-outline-variant px-6 py-4 rounded-2xl font-bold shadow-sm hover:bg-surface-container-low active:scale-95 transition-all whitespace-nowrap">
            <Smartphone size={20} /> Record Expense
          </button>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-primary-container text-on-primary-container p-6 rounded-3xl relative overflow-hidden flex flex-col justify-between h-56 shadow-lg shadow-primary/10 transition-transform active:scale-[0.98] cursor-pointer" onClick={() => onNavigate('more')}>
            <div className="z-10 w-full">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-xl font-bold">Household Status</h3>
                <div className="flex items-center gap-1 bg-white/20 px-2 py-1 rounded-full">
                   <div className={`w-1.5 h-1.5 rounded-full ${isGeneratingAI ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`}></div>
                   <span className="text-[8px] font-black uppercase tracking-widest opacity-80">AI Hub</span>
                </div>
              </div>
              
              <div className="mb-6 bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10 min-h-[64px] flex items-center">
                 {isGeneratingAI ? (
                   <div className="flex gap-2 items-center text-xs font-medium opacity-70">
                     <RotateCcw size={14} className="animate-spin" /> Analyzing home ecosystems...
                   </div>
                 ) : (
                   <p className="text-sm font-medium leading-relaxed italic">
                     "{aiInsight || 'Your home hub is analyzing current trends...'}"
                   </p>
                 )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/15 backdrop-blur-md p-4 rounded-2xl">
                  <span className="block text-xs font-bold opacity-80 uppercase tracking-wider mb-1">Monthly Spending</span>
                  <span className="text-2xl font-extrabold">₹{totalSpentThisMonth.toLocaleString()}</span>
                  <p className="text-[8px] font-black uppercase tracking-widest mt-1 opacity-60">This Month</p>
                </div>
                <div className="bg-white/15 backdrop-blur-md p-4 rounded-2xl">
                  <span className="block text-xs font-bold opacity-80 uppercase tracking-wider mb-1">Overdue</span>
                  <span className="text-2xl font-extrabold text-red-100">{overdueTasks.length}</span>
                  <p className="text-[8px] font-black uppercase tracking-widest mt-1 opacity-60">Action Needed</p>
                </div>
              </div>
            </div>
            <div className="absolute right-[-20px] bottom-[-20px] w-48 h-48 bg-white/10 rounded-full blur-3xl"></div>
          </div>

          <div className="bg-white border border-outline-variant p-6 rounded-3xl shadow-sm space-y-4">
            <div className="flex justify-between items-center cursor-pointer" onClick={() => onNavigate('calendar')}>
              <h3 className="text-xl font-bold">Today's Schedule</h3>
              <div className="px-3 py-1 bg-tertiary/10 text-tertiary text-[10px] font-black rounded-full uppercase tracking-widest">
                {dateUtils.format(today)}
              </div>
            </div>
            <div className="flex flex-col gap-3">
              {todayEvents.length > 0 ? todayEvents.slice(0, 2).map(event => (
                <div key={event.id} className="flex items-center gap-3 p-3 bg-surface-container-low rounded-2xl">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    event.type === 'school' ? 'bg-blue-100 text-blue-600' : 
                    event.type === 'medical' ? 'bg-red-100 text-red-600' : 
                    'bg-primary/10 text-primary'
                  }`}>
                    {event.type === 'school' ? <Users size={16} /> : <Calendar size={16} />}
                  </div>
                  <div>
                    <p className="font-bold text-xs">{event.title}</p>
                    <p className="text-[10px] text-outline font-bold uppercase tracking-wider">{event.time}</p>
                  </div>
                </div>
              )) : (
                <div className="p-4 text-center rounded-2xl border border-dashed border-outline-variant text-[11px] font-bold text-outline uppercase tracking-widest">
                  No events for today
                </div>
              )}
              <button onClick={() => onNavigate('calendar')} className="text-center py-2 text-xs font-extrabold text-primary hover:underline">
                View Full Calendar
              </button>
            </div>
          </div>
        </div>

        <section className="bg-white border border-outline-variant p-6 rounded-3xl shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold">Top Priorities</h3>
            {tasks.length > 0 && <button onClick={() => onNavigate('tasks')} className="text-primary font-bold text-sm hover:underline">View All</button>}
          </div>
          <ul className="space-y-3">
            {priorities.length > 0 ? priorities.map((task) => {
              const isOverdue = dateUtils.isOverdue(task.dueDate, task.done);
              return (
                <li 
                  key={task.id} 
                  onClick={() => toggleTask(task.id)}
                  className={`flex items-center gap-4 p-4 rounded-2xl transition-all cursor-pointer ${task.done ? 'bg-primary/5 opacity-60' : 'hover:bg-surface-container-low active:bg-surface-container-high'}`}
                >
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${task.done ? 'bg-primary border-primary' : isOverdue ? 'border-red-400' : 'border-outline group-hover:border-primary'}`}>
                    {task.done && <Check size={14} className="text-white" strokeWidth={3} />}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <p className={`font-bold text-sm ${task.done ? 'line-through' : ''}`}>{task.label}</p>
                      {isOverdue && !task.done && <span className="text-[8px] font-black text-red-500 uppercase tracking-widest">Overdue</span>}
                    </div>
                    {!task.done && (
                      <div className="flex gap-2 mt-1">
                        <span className="px-2 py-0.5 bg-secondary-container text-on-secondary-container text-[9px] font-bold rounded uppercase tracking-wider">{task.category}</span>
                        {task.dueDate && <span className={`text-[9px] font-bold flex items-center gap-1 uppercase tracking-wider ${isOverdue ? 'text-red-500' : 'text-on-surface-variant'}`}><Calendar size={10} /> {dateUtils.getRelative(task.dueDate)}</span>}
                      </div>
                    )}
                  </div>
                </li>
              );
            }) : (
              <div className="p-8 text-center bg-surface-container-low rounded-2xl text-outline font-medium">
                No active tasks. Tap 'Add Task' to begin.
              </div>
            )}
          </ul>
        </section>
      </div>
    );
  };

const TasksScreen = ({ 
  tasks, 
  activeMember, 
  setActiveMember, 
  onToggleTask, 
  onShowAdd,
  onDeleteTask,
  members
}: { 
  tasks: Task[], 
  activeMember: string | null, 
  setActiveMember: (m: string | null) => void, 
  onToggleTask: (id: number) => void,
  onShowAdd: () => void,
  onDeleteTask: (id: number, title: string) => void,
  members: string[]
}) => {
  const filteredTasks = activeMember ? tasks.filter(t => t.user === activeMember || t.user === null) : tasks;
  
  const stats = [
    { label: 'Pending', count: tasks.filter(t => !t.done).length, color: 'text-primary' },
    { label: 'Overdue', count: tasks.filter(t => dateUtils.isOverdue(t.dueDate, t.done)).length, color: 'text-red-500' },
    { label: 'Due Today', count: tasks.filter(t => t.dueDate === dateUtils.getToday() && !t.done).length, color: 'text-tertiary' },
    { label: 'Completed', count: `${tasks.length > 0 ? Math.round((tasks.filter(t => t.done).length / tasks.length) * 100) : 0}%`, color: 'text-on-primary-container', bg: 'bg-primary-container' }
  ];

  return (
    <div className="space-y-8 animate-in slide-in-from-right duration-500">
      <header className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl text-on-surface font-black">Tasks</h1>
          <p className="text-sm font-medium text-outline">Keep your home running smoothly.</p>
        </div>
        <button 
          onClick={onShowAdd}
          aria-label="Add new task"
          className="bg-primary text-white p-4 rounded-2xl shadow-lg active:scale-95 transition-all"
        >
          <Plus size={24} strokeWidth={2.5} />
        </button>
      </header>

      <div className="grid grid-cols-2 gap-4">
        {stats.map((stat, i) => (
          <div key={i} className={`p-5 rounded-[32px] card-shadow border border-outline-variant/30 ${stat.bg || 'bg-white'}`}>
            <p className={`text-[10px] font-black uppercase tracking-widest mb-1 ${stat.color} opacity-80`}>{stat.label}</p>
            <div className="flex items-center gap-2">
              <p className={`text-2xl font-black ${stat.color}`}>{stat.count}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="flex gap-4 overflow-x-auto no-scrollbar -mx-5 px-5">
        <button 
          onClick={() => setActiveMember(null)}
          className={`flex flex-col items-center gap-2 group active:scale-95 transition-transform min-w-[70px]`}
        >
          <div className={`w-16 h-16 rounded-full p-1 border-2 transition-all ${activeMember === null ? 'border-primary' : 'border-transparent opacity-60'}`}>
             <div className="w-full h-full rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant font-bold">
               <Users size={24} />
             </div>
          </div>
          <span className={`text-[10px] font-black uppercase tracking-widest ${activeMember === null ? 'text-primary' : 'text-outline'}`}>Team</span>
        </button>
        {members.map((memberName, i) => (
          <button key={i} onClick={() => setActiveMember(memberName === activeMember ? null : memberName)} className="flex flex-col items-center gap-2 group active:scale-95 transition-transform min-w-[70px]">
            <div className={`w-16 h-16 rounded-full p-1 border-2 transition-all ${memberName === activeMember ? 'border-primary' : 'border-transparent opacity-60'}`}>
               <div className="w-full h-full rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xl">
                 {memberName[0]}
               </div>
            </div>
            <span className={`text-[10px] font-black uppercase tracking-widest ${memberName === activeMember ? 'text-primary' : 'text-outline'}`}>{memberName}</span>
          </button>
        ))}
      </section>

      <section className="space-y-4 pb-20">
        <h3 className="text-xl font-bold flex items-center gap-2">
          {activeMember ? `${activeMember}'s Tasks` : 'All Active Tasks'} 
          <span className="text-sm font-medium text-outline">({filteredTasks.length})</span>
        </h3>
        <div className="space-y-3">
          {filteredTasks.length > 0 ? filteredTasks.map((task) => {
            const isOverdue = dateUtils.isOverdue(task.dueDate, task.done);
            return (
              <div 
                key={task.id} 
                className={`bg-white border border-outline-variant rounded-[24px] p-5 card-shadow flex gap-4 items-start group active:scale-[0.99] transition-all cursor-pointer ${task.done ? 'opacity-50 grayscale' : ''}`}
                onClick={() => onToggleTask(task.id)}
              >
                <div 
                  className={`mt-1 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${task.done ? 'bg-primary border-primary' : isOverdue ? 'border-red-400' : 'border-outline group-hover:border-primary'}`}
                >
                   {task.done && <Check size={14} className="text-white" strokeWidth={3} />}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-1">
                    <h4 className={`font-bold text-on-surface ${task.done ? 'line-through' : ''}`}>{task.label}</h4>
                    {task.priority && (
                      <span className={`text-[8px] px-2 py-0.5 rounded-full font-black uppercase tracking-widest ${
                        task.priority === 'High' ? 'bg-red-50 text-red-500' : 
                        task.priority === 'Medium' ? 'bg-amber-50 text-amber-600' : 
                        'bg-slate-50 text-slate-500'
                      }`}>
                        {task.priority}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-outline text-[10px] font-black uppercase tracking-widest mt-2">
                    <div className={`flex items-center gap-1.5 ${isOverdue && !task.done ? 'text-red-500 animate-pulse' : ''}`}>
                      <Calendar size={14} /> {task.dueDate ? dateUtils.getRelative(task.dueDate) : 'No Date'}
                    </div>
                    {task.user && (
                      <div className="text-primary flex items-center gap-1.5 bg-primary/5 px-2 py-0.5 rounded">
                        <User size={14} /> {task.user}
                      </div>
                    )}
                    <div className="bg-secondary/10 text-secondary px-2 py-0.5 rounded">
                      {task.category}
                    </div>
                  </div>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteTask(task.id, task.label);
                  }}
                  className="p-2 text-outline-variant hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            );
          }) : (
            <div className="p-16 text-center border-2 border-dashed border-outline-variant/30 rounded-[40px] bg-surface-container-low">
              <div className="w-20 h-20 rounded-full bg-surface-container-high flex items-center justify-center text-outline-variant mx-auto mb-6">
                <CheckSquare size={40} />
              </div>
              <p className="font-bold text-outline text-lg">No tasks to show.</p>
              <p className="text-sm font-medium text-outline-variant mt-2">Tap the + button to stay organized.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

  const renderScreen = () => {
    switch (currentScreen) {
      case 'home': return (
        <HomeScreen 
          onNavigate={setCurrentScreen} 
          onRecordExpense={() => {
            setExpenseDraft(undefined);
            setIsAddingExpense(true);
          }} 
          onPayBill={(bill) => {
            setExpenseDraft(bill);
            setIsAddingExpense(true);
          }}
          budgetGoal={budgetGoal}
          events={events}
        />
      );
      case 'tasks': return (
        <TasksScreen 
          tasks={tasks} 
          activeMember={activeMember} 
          setActiveMember={setActiveMember} 
          onToggleTask={toggleTask}
          onShowAdd={() => setIsAddingTask(true)}
          onDeleteTask={(id, title) => setConfirmDelete({ id, type: 'task', title })}
          members={members}
        />
      );
      case 'more': return <MoreScreen onNavigate={setCurrentScreen} expenses={expenses} documents={documents} budgetGoal={budgetGoal} />;
      case 'documents': return (
        <DocumentsScreen 
          documents={documents} 
          onArchive={archiveDocument} 
          onDelete={(id) => {
            const doc = documents.find(d => d.id === id);
            if (doc) setConfirmDelete({ id, type: 'document', title: doc.name });
          }} 
          onShowAdd={() => setIsAddingDocument(true)} 
        />
      );
      case 'budget': return (
        <BudgetScreen 
          expenses={expenses} 
          budgetGoal={budgetGoal}
          onDeleteExpense={(id, title) => setConfirmDelete({ id, type: 'expense', title })}
          onEditBudget={() => setIsEditingBudget(true)}
        />
      );
      case 'calendar': return (
        <CalendarScreen 
          events={events} 
          onDeleteEvent={(id, title) => setConfirmDelete({ id, type: 'event', title })}
          onShowAdd={() => setIsAddingEvent(true)}
        />
      );
      case 'lists': return (
        <ListsScreen 
          lists={lists} 
          onToggleItem={toggleListItem} 
          onAddItem={addListItem} 
          onDeleteItem={(listId, itemId, title) => setConfirmDelete({ id: itemId, listId, type: 'listItem', title })}
          onDeleteList={(id, title) => setConfirmDelete({ id, type: 'list' as any, title })}
          onShowAddList={() => setIsAddingList(true)}
        />
      );
      case 'settings': return (
        <SettingsScreen 
          onBack={() => setCurrentScreen('more')} 
          onSignOut={() => window.location.reload()} 
          members={members}
          setMembers={setMembers}
          profile={profile}
          setProfile={setProfile}
        />
      );
      case 'success': return <SuccessScreen onBack={() => setCurrentScreen('home')} action={lastAction} />;
      default: return (
        <HomeScreen 
          onNavigate={setCurrentScreen} 
          onRecordExpense={() => {
            setExpenseDraft(undefined);
            setIsAddingExpense(true);
          }} 
          onPayBill={(bill) => {
            setExpenseDraft(bill);
            setIsAddingExpense(true);
          }}
          budgetGoal={budgetGoal}
          events={events}
        />
      );
    }
  };

  return (
    <div className="min-h-screen pb-32 pt-20">
      <TopBar />
      
      <main className="max-w-xl mx-auto px-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentScreen}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          >
            {renderScreen()}
          </motion.div>
        </AnimatePresence>
      </main>

      {currentScreen !== 'success' && currentScreen !== 'settings' && (
        <BottomNav active={currentScreen === 'documents' ? 'more' : currentScreen as Screen} onChange={setCurrentScreen} />
      )}

      <ConfirmDeleteOverlay 
        isOpen={!!confirmDelete} 
        onClose={() => setConfirmDelete(null)} 
        onConfirm={handleConfirmDelete} 
        target={confirmDelete} 
      />

      <EditBudgetOverlay
        isOpen={isEditingBudget}
        onClose={() => setIsEditingBudget(false)}
        currentBudget={budgetGoal}
        onSave={(amount) => {
          setBudgetGoal(amount);
          setIsEditingBudget(false);
          setLastAction({
            title: 'Goal Updated',
            subtitle: `Monthly target set to ₹${amount.toLocaleString()}`,
            icon: Smartphone
          });
          setCurrentScreen('success');
        }}
      />

      <AddTaskOverlay 
        isOpen={isAddingTask} 
        onClose={() => setIsAddingTask(false)} 
        onAdd={addTask} 
        members={members}
        categories={customCategories.tasks}
        onAddCategory={(cat) => addCategory('tasks', cat)}
      />

      <AddExpenseOverlay 
        isOpen={isAddingExpense} 
        onClose={() => setIsAddingExpense(false)} 
        onAdd={addExpense} 
        draft={expenseDraft}
        categories={customCategories.expenses}
        onAddCategory={(cat) => addCategory('expenses', cat)}
      />

      <AddDocumentOverlay 
        isOpen={isAddingDocument}
        onClose={() => setIsAddingDocument(false)}
        onAdd={addDocument}
        categories={customCategories.documents}
        onAddCategory={(cat) => addCategory('documents', cat)}
      />

      <AddEventOverlay
        isOpen={isAddingEvent}
        onClose={() => setIsAddingEvent(false)}
        onAdd={addEvent}
        categories={customCategories.events}
        onAddCategory={(cat) => addCategory('events', cat)}
      />

      <AddListOverlay 
        isOpen={isAddingList}
        onClose={() => setIsAddingList(false)}
        onAdd={addList}
      />

      {/* Floating Action Button (Mobile) */}
      {(currentScreen === 'home' || currentScreen === 'tasks' || currentScreen === 'lists' || currentScreen === 'calendar') && (
        <motion.button 
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          onClick={() => {
            if (currentScreen === 'home') { setCurrentScreen('tasks'); setIsAddingTask(true); }
            else if (currentScreen === 'tasks') setIsAddingTask(true);
            else if (currentScreen === 'lists') { 
              if (lists.length === 0) setIsAddingList(true);
              else {
                 // Open item add or list add? 
                 // Let's default to list add for long press, or just list add for now.
                 setIsAddingList(true);
              }
            }
            else if (currentScreen === 'calendar') setIsAddingEvent(true);
          }}
          className="fixed bottom-28 right-6 w-14 h-14 bg-primary text-white rounded-full shadow-xl shadow-primary/30 flex items-center justify-center z-40 md:hidden active:scale-90 transition-transform"
        >
          <Plus size={32} strokeWidth={2.5} />
        </motion.button>
      )}
    </div>
  );
}

