/* ──────────────────────────────────────────────────────────
 *  OperativeJobs.tsx
 *  – shows an operative all jobs assigned to their team
 *  – counts EVERY SOR code in `specification`
 *    (original codes + approved extras) for progress %
 * ────────────────────────────────────────────────────────── */

import React, { useEffect, useState } from 'react';
import {
  Search, FileText, Eye, Plus,
  Check, Clock, X, ChevronDown, ChevronRight
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';

/* ---------- types ---------- */
interface JobDisplay {
  id: string;
  address: string;
  assignedCodes: string;   // “completed / total”
  completion: number;      // %
  jobNumber: string;
}

interface ExtraWorkSubmission {
  id: string;
  job_id: string;
  sor_code: string;
  location: string;
  note: string;
  submitted_at: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

/* ---------- component ---------- */
export function OperativeJobs() {
  const navigate = useNavigate();
  const location = useLocation();

  const [jobs,          setJobs]          = useState<JobDisplay[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState<string|null>(null);
  const [searchTerm,    setSearchTerm]    = useState('');

  /* “extra-works” collapsibles */
  const [jobExtras,     setJobExtras]     = useState<Record<string,ExtraWorkSubmission[]>>({});
  const [expandedJobs,  setExpandedJobs]  = useState<Set<string>>(new Set());
  const [expandedExt,   setExpandedExt]   = useState<Set<string>>(new Set());

  /* ── initial load ── */
  useEffect(() => { fetchJobs(); /* eslint-disable react-hooks/exhaustive-deps */ }, [location.pathname]);

  /* ---------- main loader ---------- */
  const fetchJobs = async () => {
    try {
      setLoading(true);
      setError(null);
  
      // ── 1️⃣ Who am I? ───────────────────────────
      const { data: { user }, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;
      if (!user) throw new Error('No logged-in user');
  
      // ── 2️⃣ Which team? ─────────────────────────
      const { data: userRow, error: rowErr } = await supabase
        .from('users').select('team_id').eq('id', user.id).single();
      if (rowErr) throw rowErr;
      if (!userRow?.team_id) throw new Error('You are not assigned to any team');
      const teamId = userRow.team_id;
  
      // ── 3️⃣ Jobs & assignment rows ──────────────
      const { data: assign, error: assErr } = await supabase
        .from('sor_code_assignments')
        .select('job_id, spec_id, jobs:job_id(address,job_number)')
        .eq('team_id', teamId);
      if (assErr) throw assErr;
      if (!assign?.length) {
        setJobs([]);
        return;
      }
  
      // build job metadata
      const jobMap = new Map<string,{address:string,jobNumber:string}>();
      assign.forEach(r => {
        if (!jobMap.has(r.job_id)) {
          jobMap.set(r.job_id, {
            address:   r.jobs?.address    ?? 'N/A',
            jobNumber: r.jobs?.job_number ?? 'N/A',
          });
        }
      });
      const jobIds = [...jobMap.keys()];
  
      // ── 4️⃣ Build your specIdsByJob map ─────────
      const specIdsByJob = assign.reduce<Record<string,Set<string>>>((acc, { job_id, spec_id }) => {
        if (!acc[job_id]) acc[job_id] = new Set();
        if (spec_id) acc[job_id].add(spec_id);
        return acc;
      }, {});
  
      // flatten into a single array
      const allAssignedSpecIds = Object.values(specIdsByJob)
        .reduce<string[]>((arr, s) => arr.concat(...s), []);
  
      // no specs → bail out
      if (allAssignedSpecIds.length === 0) {
        setJobs([]);
        return;
      }
  
// ── 5️⃣ Fetch *only* those specs ─────────────
const { data: specRows, error: specErr } = await supabase
  .from('specification')
  .select('job_id, id, sor_code, after_pics, checked')
  .in('id', allAssignedSpecIds);
if (specErr) throw specErr;

// ── 6️⃣ Compute totals & % exactly as manager does ──────────
const totalMap     = new Map<string, number>();
const completedMap = new Map<string, number>();

specRows.forEach(r => {
  const jId = r.job_id;
  // only count codes actually _assigned_ to this operative
  if (!specIdsByJob[jId]?.has(r.id)) return;

  // 1) total codes
  totalMap.set(jId, (totalMap.get(jId) || 0) + 1);

  // 2) completed = has any after-pics
  const done = Array.isArray(r.after_pics)
    ? r.after_pics.length > 0
    : !!r.after_pics;
  if (done) {
    completedMap.set(jId, (completedMap.get(jId) || 0) + 1);
  }
});

  
      // ── 7️⃣ Build your JobDisplay list ──────────
      const finalJobs: JobDisplay[] = jobIds.map(jId => {
        const total     = totalMap.get(jId)     ?? 0;
        const completed = completedMap.get(jId) ?? 0;
        const pct       = total ? Math.round((completed/total)*100) : 0;
        const { address, jobNumber } = jobMap.get(jId)!;
        return { id: jId, address, jobNumber, assignedCodes: `${completed}/${total}`, completion: pct };
      });
  
      setJobs(finalJobs);
  
    } catch (e: any) {
      setError(e.message ?? 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };
  

  /* ---------- extra-submissions helpers ---------- */
  const fetchExtras = async (jobId:string) => {
    try {
      const { data, error } = await supabase
        .from('extra_work_submissions')
        .select('*')
        .eq('job_id', jobId)
        .order('submitted_at', { ascending:false });
      if (error) throw error;
      setJobExtras(p => ({ ...p, [jobId]: data ?? [] }));
    } catch (e) {
      console.error(e);
      toast.error('Could not load extra submissions');
    }
  };

  const toggleExtras = (jobId:string) =>
    setExpandedExt(p => {
      const n = new Set(p);
      n.has(jobId) ? n.delete(jobId) : n.add(jobId);
      if (!jobExtras[jobId]) fetchExtras(jobId);
      return n;
    });

  const toggleJob = (jobId:string) =>
    setExpandedJobs(p => {
      const n = new Set(p);
      n.has(jobId) ? n.delete(jobId) : n.add(jobId);
      return n;
    });

  /* ---------- navigation ---------- */
  const viewSpec   = (id:string) => navigate(`/operative/job/${id}`);
  const viewFiles  = (id:string) => navigate(`/operative/job/${id}/files`);
  const viewExtras = (id:string) => navigate(`/operative/job/${id}/extras`);

  /* ---------- filter ---------- */
  const filtered = jobs.filter(j => {
    const t = searchTerm.toLowerCase();
    return j.address.toLowerCase().includes(t) || j.jobNumber.toLowerCase().includes(t);
  });

  /* ---------- render ---------- */
  if (loading) return (
    <div className="flex items-center justify-center h-64">
      Loading…
    </div>
  );
  if (error)   return (
    <div className="text-center p-4">
      <p className="text-red-500">Error: {error}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">My Jobs</h1>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20}/>
          <input
            type="text"
            className="input pl-10"
            placeholder="Search jobs…"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* list */}
      {filtered.length === 0 ? (
        <p>No jobs found for your team.</p>
      ) : (
        <div className="grid gap-4">
          {filtered.map(job => {
            const bar =
              job.completion === 100 ? 'bg-green-600'
            : job.completion ===   0 ? 'bg-red-600'
            :                         'bg-yellow-500';

            return (
              <div key={job.id} className="bg-card border border-border rounded-lg p-4">
                {/* card header (click anywhere to expand) */}
                <div
                  className="flex items-center justify-between cursor-pointer"
                  onClick={() => toggleJob(job.id)}
                >
                  <div>
                    <h3 className="font-semibold">{job.address}</h3>
                    <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                      <span>Codes: {job.assignedCodes}</span>
                      <div className="flex items-center space-x-2">
                        <div className="w-24 h-2 bg-muted rounded overflow-hidden">
                          <div className={`h-full ${bar}`} style={{ width:`${job.completion}%` }}/>
                        </div>
                        <span>{job.completion}%</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    {expandedJobs.has(job.id) ? <ChevronDown/> : <ChevronRight/>}
                  </div>
                </div>

                {/* action buttons */}
                {expandedJobs.has(job.id) && (
                  <div className="mt-4 flex flex-col sm:flex-row gap-2">
                    <button onClick={() => viewSpec(job.id)}  className="btn btn-secondary flex items-center space-x-2">
                      <Eye size={16}/><span>View Spec</span>
                    </button>
                    <button onClick={() => viewFiles(job.id)} className="btn btn-secondary flex items-center space-x-2">
                      <FileText size={16}/><span>View / Add Job Files</span>
                    </button>
                    <button onClick={() => viewExtras(job.id)} className="btn btn-primary flex items-center space-x-2">
                      <Plus size={16}/><span>Send Extras</span>
                    </button>
                  </div>
                )}

                {/* extra submissions */}
                <div className="mt-4">
                  <button
                    onClick={() => toggleExtras(job.id)}
                    className="btn btn-secondary w-full flex justify-center"
                  >
                    Extra Submissions
                  </button>

                  {expandedExt.has(job.id) && (
                    <div className="mt-2 p-3 border border-border rounded bg-muted">
                      {jobExtras[job.id]?.length ? (
                        <ul className="space-y-3">
                          {jobExtras[job.id].map(ex => (
                            <li key={ex.id} className="text-sm">
                              {/* status */}
                              <div className="mb-1 flex items-center space-x-1">
                                <span className={`flex items-center text-xs font-medium ${
                                  ex.status==='Approved' ? 'text-green-600'
                                  : ex.status==='Rejected' ? 'text-red-600'
                                  : 'text-yellow-500'
                                }`}>
                                  {ex.status==='Approved' && <Check size={16} className="mr-1"/>}
                                  {ex.status==='Rejected' && <X size={16} className="mr-1"/>}
                                  {ex.status==='Pending'  && <Clock size={16} className="mr-1"/>}
                                  {ex.status==='Approved'
                                    ? 'Approved (Added to Spec)'
                                    : ex.status}
                                </span>
                              </div>
                              <div><strong>SOR:</strong> {ex.sor_code}</div>
                              <div><strong>Loc:</strong> {ex.location}</div>
                              <div><strong>Note:</strong> {ex.note||'-'}</div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-gray-600">No extra submissions.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* also provide a default export for consumers using `import OperativeJobs …` */
export default OperativeJobs;
