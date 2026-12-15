import React, { useState } from 'react';
import { CalendarCheck, Plus, Users } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import type { AttendanceRecord } from '../types';
import { tx, type UiLanguage } from '../i18n';

interface EmployeeHrViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

export const EmployeeHrView: React.FC<EmployeeHrViewProps> = ({ store, onNotify, lang }) => {
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Hydraulic Hot Press');
  const [designation, setDesignation] = useState('Machine Operator');
  const [shift, setShift] = useState<'Day' | 'Night' | 'General'>('Day');
  const [phone, setPhone] = useState('');
  const [workAssigned, setWorkAssigned] = useState('');
  const [performanceScore, setPerformanceScore] = useState('92');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));

  const presentToday = store.state.attendance.filter(
    (a) => a.date === attDate && a.status === 'Present'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'मानव संसाधन व उपस्थिति प्रबंधन', 'Human Resources & Attendance')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'कर्मचारी मास्टर, उपस्थिति व शिफ्ट प्रबंधन', 'Employee Directory, Shifts & Attendance')}
          </h1>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            {tx(lang, 'कुल स्टाफ', 'Staff')}: <strong className="font-mono tabular-nums">{store.state.employees.length}</strong>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-900">
            {tx(lang, 'उपस्थित', 'Present')} ({attDate}): <strong className="font-mono tabular-nums">{presentToday}</strong>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Add Employee Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const r = store.saveEmployee({
              fullName,
              department,
              designation,
              shift,
              monthlySalary: 0,
              phone,
              workAssigned,
              performanceScore: Number(performanceScore),
            });
            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
            if (r.ok) {
              setFullName('');
              setPhone('');
              setWorkAssigned('');
            }
          }}
          className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
        >
          <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-amber-600" />
            {tx(lang, 'नया कर्मचारी जोड़ें', 'Add New Employee')}
          </h2>
          <div>
            <label className="font-semibold text-slate-700">Full Name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-semibold text-slate-700">Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2">
                <option>Dryer & Resin Kitchen</option>
                <option>Hydraulic Hot Press</option>
                <option>AC Room & Roll Store</option>
                <option>Quality & Sorting</option>
                <option>Dispatch & Warehouse</option>
                <option>Admin & Office</option>
                <option>Sales & Dispatch</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Shift</label>
              <select value={shift} onChange={(e) => setShift(e.target.value as 'Day' | 'Night' | 'General')} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2">
                <option value="Day">Day Shift</option>
                <option value="Night">Night Shift</option>
                <option value="General">General</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Designation</label>
              <input value={designation} onChange={(e) => setDesignation(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-semibold text-slate-700">Work Assignment</label>
              <input value={workAssigned} onChange={(e) => setWorkAssigned(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Performance (0-100)</label>
              <input type="number" min="0" max="100" value={performanceScore} onChange={(e) => setPerformanceScore(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
            </div>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white">
            <Plus className="inline h-4 w-4 mr-1 text-amber-400" />
            {tx(lang, 'कर्मचारी सुरक्षित करें', 'Add Employee')}
          </button>
        </form>

        {/* Employee Roster + One-Click Daily Attendance */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-slate-900">
              <CalendarCheck className="h-4 w-4 text-amber-600" />
              {tx(lang, 'दैनिक उपस्थिति तिथि', 'Daily Attendance Date')}
            </span>
            <input
              type="date"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code / Name</th>
                  <th className="px-4 py-3">Department & Work</th>
                  <th className="px-4 py-3">Shift / Perf</th>
                  <th className="px-4 py-3">Attendance ({attDate})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {store.state.employees.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      {tx(lang, 'कोई कर्मचारी रिकॉर्ड नहीं मिला। बाईं ओर से नया कर्मचारी जोड़ें।', 'No employee records yet. Add your first employee on the left.')}
                    </td>
                  </tr>
                ) : (
                  store.state.employees.map((emp) => {
                    const att = store.state.attendance.find(
                      (a) => a.employeeId === emp.id && a.date === attDate
                    );
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{emp.fullName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{emp.empCode} · {emp.phone}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{emp.department} ({emp.designation})</div>
                          <div className="text-[11px] text-slate-500">{emp.workAssigned}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          <div>{emp.shift}</div>
                          <div className="font-bold text-emerald-700">{emp.performanceScore}/100</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(['Present', 'Half Day', 'Absent'] as AttendanceRecord['status'][]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => {
                                  const r = store.markAttendance(emp.id, attDate, st, st === 'Present' ? 1 : 0);
                                  onNotify(r.message || '', 'success');
                                }}
                                className={`rounded px-2 py-1 text-[10px] font-semibold ${
                                  att?.status === st
                                    ? st === 'Present'
                                      ? 'bg-emerald-700 text-white'
                                      : st === 'Absent'
                                      ? 'bg-rose-700 text-white'
                                      : 'bg-amber-600 text-white'
                                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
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
      </div>
    </div>
  );
};
