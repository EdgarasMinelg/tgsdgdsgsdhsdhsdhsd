import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { OperativeHome } from './OperativeHome';
import { OperativeJobs } from './OperativeJobs';
import { JobSpecification } from './JobSpecification';
import { JobFiles } from './JobFiles';
import { JobExtras } from './JobExtras';
import { AccountPage } from '../settings/AccountPage';
import { ParkingOperative } from './ParkingOperative';

export function OperativeDashboard() {
  return (
    <DashboardLayout role="operative">
      <Routes>
        {/* Dashboard landing page */}
        <Route index element={<OperativeHome />} />

        {/* List of all jobs for operative */}
        <Route path="jobs" element={<OperativeJobs />} />

        {/* Job details steps */}
        <Route path="job/:jobId" element={<JobSpecification />} />
        <Route path="job/:jobId/files" element={<JobFiles />} />
        <Route path="job/:jobId/extras" element={<JobExtras />} />

        {/* Parking */}
        <Route path="parking" element={<ParkingOperative />} />

        {/* Account settings */}
        <Route path="account" element={<AccountPage role="operative" />} />
      </Routes>
    </DashboardLayout>
  );
}

export default OperativeDashboard;