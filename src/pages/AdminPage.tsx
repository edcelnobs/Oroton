import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Shield, 
  TrendingUp, 
  AlertTriangle, 
  ChevronLeft,
  Ban,
  Trash2,
  CheckCircle,
  MoreVertical,
  Activity
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, query, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { User } from '../types';
import { cn } from '../lib/utils';

export default function AdminPage() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUsers = async () => {
      const q = query(collection(db, 'users'));
      const snapshot = await getDocs(q);
      setUsers(snapshot.docs.map(doc => doc.data() as User));
      setLoading(false);
    };
    fetchUsers();
  }, []);

  const toggleAdmin = async (user: User) => {
    await updateDoc(doc(db, 'users', user.uid), { isAdmin: !user.isAdmin });
    setUsers(users.map(u => u.uid === user.uid ? { ...u, isAdmin: !u.isAdmin } : u));
  };

  const toggleBan = async (user: User) => {
    // In a real system, banning might involve a separate collection or a cloud function
    // Here we'll just toggle an 'isBanned' field and set online to false
    const isBanned = !(user as any).isBanned;
    await updateDoc(doc(db, 'users', user.uid), { 
      isBanned,
      isOnline: false 
    });
    setUsers(users.map(u => u.uid === user.uid ? { ...u, isBanned } : u));
  };

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-6xl mx-auto">
        <header className="flex items-center justify-between mb-12">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/')}
              className="p-2 hover:bg-zinc-900 rounded-full transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <h1 className="text-4xl font-display font-bold">Admin Panel</h1>
          </div>
          <div className="flex gap-4">
             <StatCard icon={<Users />} label="Total Users" value={users.length.toString()} />
             <StatCard icon={<Shield />} label="Admins" value={users.filter(u => u.isAdmin).length.toString()} />
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6">
          <div className="glass rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-white/5 flex items-center justify-between">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-500" />
                User Management
              </h2>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/5 text-zinc-500 text-xs uppercase tracking-widest font-bold">
                    <th className="px-6 py-4">User</th>
                    <th className="px-6 py-4">Email</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {users.map(u => (
                    <tr key={u.uid} className="hover:bg-white/5 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-zinc-800" />
                          <span className="font-medium">{u.displayName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-zinc-400 font-mono text-xs">{u.email}</td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                          (u as any).isBanned ? "bg-red-500/20 text-red-500" : (u.isOnline ? "bg-green-500/10 text-green-500" : "bg-zinc-500/10 text-zinc-500")
                        )}>
                          {(u as any).isBanned ? 'Banned' : (u.isOnline ? 'Online' : 'Offline')}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                          u.isAdmin ? "bg-blue-500/10 text-blue-500" : "bg-zinc-800 text-zinc-400"
                        )}>
                          {u.isAdmin ? 'Admin' : 'User'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => toggleAdmin(u)}
                            className="p-2 hover:bg-blue-500/10 text-blue-500 rounded-lg title='Toggle Admin'"
                          >
                            <Shield className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => toggleBan(u)}
                            className={cn(
                              "p-2 rounded-lg transition-colors",
                              (u as any).isBanned ? "bg-red-500 text-white" : "hover:bg-orange-500/10 text-orange-500"
                            )}
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                          <button className="p-2 hover:bg-red-500/10 text-red-500 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode, label: string, value: string }) {
  return (
    <div className="glass px-6 py-4 rounded-2xl flex items-center gap-4">
      <div className="w-10 h-10 bg-zinc-900 rounded-xl flex items-center justify-center text-zinc-400">
        {icon}
      </div>
      <div>
        <p className="text-xs text-zinc-500 font-bold uppercase tracking-widest">{label}</p>
        <p className="text-xl font-bold">{value}</p>
      </div>
    </div>
  );
}
