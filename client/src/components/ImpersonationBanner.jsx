import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

const ImpersonationBanner = () => {
  const adminBackupToken = localStorage.getItem('adminBackupToken');
  if (!adminBackupToken) return null;

  let currentUser = null;
  try {
    currentUser = JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    currentUser = null;
  }

  const handleReturnToAdmin = () => {
    const backupToken = localStorage.getItem('adminBackupToken');
    const backupUser = localStorage.getItem('adminBackupUser');
    const backupLoginTime = localStorage.getItem('adminBackupLoginTime');

    if (backupToken) localStorage.setItem('token', backupToken);
    if (backupUser) localStorage.setItem('user', backupUser);
    if (backupLoginTime) localStorage.setItem('loginTime', backupLoginTime);

    localStorage.removeItem('adminBackupToken');
    localStorage.removeItem('adminBackupUser');
    localStorage.removeItem('adminBackupLoginTime');

    window.location.href = '/admin/master-data';
  };

  return (
    <div className="bg-amber-500 text-slate-950 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold shadow-md z-50 flex-shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <ShieldAlert className="h-4 w-4 flex-shrink-0" />
        <span className="truncate">
          Admin Preview Mode — Viewing as{' '}
          <span className="font-bold underline">{currentUser?.fullName || currentUser?.regdNo || 'User'}</span>
          {currentUser?.regdNo ? ` (${currentUser.regdNo}` : ''}
          {currentUser?.role ? `${currentUser?.regdNo ? ' • ' : ' ('}${currentUser.role})` : currentUser?.regdNo ? ')' : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={handleReturnToAdmin}
        className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Return to Admin
      </button>
    </div>
  );
};

export default ImpersonationBanner;
