
import React from 'react';
import SchedulingSystem from './components/SchedulingSystem';
import './index.css';

// Sample data for demonstration
const sampleEmployees = [
  {
    id: 'emp1',
    name: 'John Smith',
    role: 'Manager',
    permissions: ['admin', 'create_shifts', 'edit_shifts', 'delete_shifts', 'view_all']
  },
  {
    id: 'emp2',
    name: 'Sarah Johnson',
    role: 'Supervisor',
    permissions: ['create_shifts', 'edit_shifts', 'view_team']
  },
  {
    id: 'emp3',
    name: 'Mike Davis',
    role: 'Employee',
    permissions: ['view_own', 'clock_in_out']
  },
  {
    id: 'emp4',
    name: 'Emily Wilson',
    role: 'Employee',
    permissions: ['view_own', 'clock_in_out']
  },
  {
    id: 'emp5',
    name: 'David Brown',
    role: 'Part-time',
    permissions: ['view_own', 'clock_in_out']
  }
];

const currentUser = sampleEmployees[0]; // Manager with full permissions

function App() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-foreground">
            Enterprise Scheduling System
          </h1>
          <p className="text-muted-foreground mt-1">
            Advanced workforce management with Schedule-X
          </p>
        </div>
      </header>
      
      <main className="container mx-auto px-4 py-6">
        <SchedulingSystem 
          employees={sampleEmployees}
          currentUser={currentUser}
        />
      </main>
    </div>
  );
}

export default App;
