// src/pages/operative/OperativeHome.tsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Car, FileText, User } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';

export function OperativeHome() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    const fetchUserName = async () => {
      // Get the current authenticated user
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user) {
        console.error('Failed to get authenticated user:', authError);
        return;
      }
      const userId = authData.user.id;

      // Query the users table for the name field
      const { data, error } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      if (error) {
        console.error('Failed to fetch user name:', error.message);
        toast.error('Failed to load your name');
        return;
      }
      setUserName(data.name);
    };

    fetchUserName();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">
          Welcome back{userName ? `, ${userName}` : '...'}
        </h1>
        <p className="text-muted-foreground mt-2">Quick access to your tools.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* My Jobs */}
        <div className="bg-card rounded-lg border border-border p-6 hover:border-primary/50 transition-colors">
          <div className="flex items-center space-x-3 mb-4">
            <Briefcase className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">My Jobs</h2>
          </div>
          <p className="text-muted-foreground mb-4">
            View and manage your assigned jobs, track progress, and submit updates.
          </p>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => navigate('/operative/jobs')}
          >
            View Jobs
          </Button>
        </div>

        {/* Parking */}
        <div className="bg-card rounded-lg border border-border p-6 hover:border-primary/50 transition-colors">
          <div className="flex items-center space-x-3 mb-4">
            <Car className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">Parking</h2>
          </div>
          <p className="text-muted-foreground mb-4">
            Find and view available parking spots near your job locations. 🚗
          </p>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => navigate('/operative/parking')}
          >
            View Parking
          </Button>
        </div>

        {/* Policies & Procedures */}
        <div className="bg-card rounded-lg border border-border p-6 hover:border-primary/50 transition-colors">
          <div className="flex items-center space-x-3 mb-4">
            <FileText className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">Policies &amp; Procedures</h2>
          </div>
          <p className="text-muted-foreground mb-4">
            Access company policies, procedures, and guidelines.
          </p>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => navigate('/documents')}
          >
            View Policies
          </Button>
        </div>

        {/* Account Settings */}
        <div className="bg-card rounded-lg border border-border p-6 hover:border-primary/50 transition-colors">
          <div className="flex items-center space-x-3 mb-4">
            <User className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">Account Settings</h2>
          </div>
          <p className="text-muted-foreground mb-4">
            Manage your account settings, change password, and update preferences.
          </p>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => navigate('/operative/account')}
          >
            Manage Account
          </Button>
        </div>
      </div>
    </div>
  );
}

export default OperativeHome;
