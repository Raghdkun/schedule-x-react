import React, { useState, useEffect, useCallback } from 'react';
import { ScheduleXCalendar, useCalendarApp } from '@schedule-x/react';
import SplitShiftManager from './SplitShiftManager';
import {
  createCalendar,
  createViewDay,
  createViewWeek,
  createViewMonthGrid,
  createViewMonthAgenda,
} from '@schedule-x/calendar';
import { createDragAndDropPlugin } from '@schedule-x/drag-and-drop';
import { createEventsServicePlugin } from '@schedule-x/events-service';
import { createEventRecurrencePlugin } from '@schedule-x/event-recurrence';
import { createResizePlugin } from '@schedule-x/resize';
import { createEventModalPlugin } from '@schedule-x/event-modal';
import { createScrollControllerPlugin } from '@schedule-x/scroll-controller';
import { createCalendarControlsPlugin } from '@schedule-x/calendar-controls';
import { createCurrentTimePlugin } from '@schedule-x/current-time';
import '@schedule-x/theme-shadcn/dist/index.css';
import { CalendarEvent } from '@schedule-x/calendar';

// Types for our scheduling system
interface Employee {
  id: string;
  name: string;
  role: string;
  permissions: string[];
}

interface ShiftEvent extends CalendarEvent {
  employeeId: string;
  shiftType: 'regular' | 'split';
  clockInTime?: string;
  clockOutTime?: string;
  breakPeriods?: { start: string; end: string }[];
  status: 'scheduled' | 'in-progress' | 'completed' | 'missed';
  rrule?: string; // For recurring events
  splitShiftGroup?: string; // For grouping split shifts
}

interface SchedulingSystemProps {
  employees: Employee[];
  currentUser: Employee;
}

const SchedulingSystem: React.FC<SchedulingSystemProps> = ({ employees, currentUser }) => {
  const [events, setEvents] = useState<ShiftEvent[]>([]);
  const [selectedView, setSelectedView] = useState('week');
  const [conflictingSlots, setConflictingSlots] = useState<string[]>([]);
  const [clockedInEmployees, setClockedInEmployees] = useState<Set<string>>(new Set());
  const [zoomLevel, setZoomLevel] = useState(100);
  const [selectedEvents, setSelectedEvents] = useState<Set<string>>(new Set());
  const [showSplitShiftManager, setShowSplitShiftManager] = useState(false);

  // Create the calendar with all plugins
  const calendar = useCalendarApp({
    views: [
      createViewDay(),
      createViewWeek(),
      createViewMonthGrid(),
      createViewMonthAgenda(),
    ],
    events: events,
    plugins: [
      createDragAndDropPlugin(15), // 15-minute intervals
      createEventsServicePlugin(),
      createEventRecurrencePlugin(),
      createResizePlugin(),
      createEventModalPlugin(),
      createScrollControllerPlugin(),
      createCalendarControlsPlugin(),
      createCurrentTimePlugin(),
    ],
    callbacks: {
      onEventClick: handleEventClick,
      onDateClick: handleDateClick,
      onEventUpdate: handleEventUpdate,
      onEventResize: handleEventResize,
      onRangeUpdate: handleRangeUpdate,
      onBeforeEventResize: (oldEvent, newEvent) => {
        return !hasConflict(newEvent, events.filter(e => e.id !== oldEvent.id));
      },
    },
    defaultView: selectedView,
    weekOptions: {
      gridHeight: 600,
      nDays: 7,
    },
    dayBoundaries: {
      start: '00:00',
      end: '23:59',
    },
    minDate: '2024-01-01',
    maxDate: '2025-12-31',
  });

  // Event handlers
  const handleEventClick = useCallback((calendarEvent: CalendarEvent) => {
    const shiftEvent = events.find(e => e.id === calendarEvent.id) as ShiftEvent;
    if (shiftEvent) {
      // Open event modal for editing
      openEventModal(shiftEvent);
    }
  }, [events]);

  const handleDateClick = useCallback((date: string) => {
    // Create new shift when clicking on empty date
    if (hasPermission(currentUser, 'create_shifts')) {
      createNewShift(date);
    }
  }, [currentUser]);

  const handleEventUpdate = useCallback((updatedEvent: CalendarEvent) => {
    setEvents(prev => prev.map(event => 
      event.id === updatedEvent.id ? { ...event, ...updatedEvent } : event
    ));
    checkForConflicts();
  }, []);

  const handleEventResize = useCallback((resizedEvent: CalendarEvent) => {
    handleEventUpdate(resizedEvent);
  }, [handleEventUpdate]);

  const handleRangeUpdate = useCallback((range: { start: string; end: string }) => {
    // Load events for the new date range
    loadEventsForRange(range);
  }, []);

  // Clock in/out functionality
  const handleClockIn = useCallback((employeeId: string, eventId: string) => {
    const now = new Date().toISOString();
    setEvents(prev => prev.map(event => 
      event.id === eventId ? { 
        ...event, 
        clockInTime: now, 
        status: 'in-progress' as const 
      } : event
    ));
    setClockedInEmployees(prev => new Set([...prev, employeeId]));
  }, []);

  const handleClockOut = useCallback((employeeId: string, eventId: string) => {
    const now = new Date().toISOString();
    setEvents(prev => prev.map(event => 
      event.id === eventId ? { 
        ...event, 
        clockOutTime: now, 
        status: 'completed' as const 
      } : event
    ));
    setClockedInEmployees(prev => {
      const newSet = new Set(prev);
      newSet.delete(employeeId);
      return newSet;
    });
  }, []);

  // Split shift functionality
  const createSplitShift = useCallback((employeeId: string, periods: Array<{id: string, start: string, end: string, type: 'work' | 'break', duration: number}>) => {
    const splitShiftGroup = `split-${Date.now()}`;
    const employee = employees.find(e => e.id === employeeId);
    const selectedDate = new Date().toISOString().split('T')[0];
    
    const splitShiftEvents: ShiftEvent[] = periods
      .filter(period => period.type === 'work')
      .map((period, index) => ({
        id: `${splitShiftGroup}-${index}`,
        title: `${employee?.name} - Split Shift ${index + 1}`,
        start: `${selectedDate}T${period.start}:00`,
        end: `${selectedDate}T${period.end}:00`,
        employeeId,
        shiftType: 'split',
        status: 'scheduled',
        calendarId: 'work-schedule',
        splitShiftGroup,
      }));
    
    setEvents(prev => [...prev, ...splitShiftEvents]);
    setShowSplitShiftManager(false);
    checkForConflicts();
  }, [employees]);

  // Conflict detection
  const checkForConflicts = useCallback(() => {
    const conflicts: string[] = [];
    const sortedEvents = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    
    for (let i = 0; i < sortedEvents.length - 1; i++) {
      const current = sortedEvents[i];
      const next = sortedEvents[i + 1];
      
      if (current.employeeId === next.employeeId) {
        const currentEnd = new Date(current.end);
        const nextStart = new Date(next.start);
        
        if (currentEnd > nextStart) {
          conflicts.push(current.id, next.id);
        }
      }
    }
    
    setConflictingSlots(conflicts);
  }, [events]);

  // Utility functions
  const hasPermission = (user: Employee, permission: string): boolean => {
    return user.permissions.includes(permission) || user.permissions.includes('admin');
  };

  const getEmployeeName = (employeeId: string): string => {
    return employees.find(emp => emp.id === employeeId)?.name || 'Unknown Employee';
  };

  const openEventModal = (event: ShiftEvent) => {
    // Implementation for opening event modal
    console.log('Opening event modal for:', event);
  };

  const createNewShift = (date: string) => {
    // Implementation for creating new shift
    console.log('Creating new shift for date:', date);
  };

  const loadEventsForRange = (range: { start: string; end: string }) => {
    // Implementation for loading events in date range
    console.log('Loading events for range:', range);
  };

  const hasConflict = (newEvent: CalendarEvent, existingEvents: ShiftEvent[]): boolean => {
    const newStart = new Date(newEvent.start);
    const newEnd = new Date(newEvent.end);
    
    return existingEvents.some(event => {
      if (event.employeeId !== (newEvent as ShiftEvent).employeeId) return false;
      
      const eventStart = new Date(event.start);
      const eventEnd = new Date(event.end);
      
      return (newStart < eventEnd && newEnd > eventStart);
    });
  };

  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 25, 200));
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 25, 50));
  };

  const handleCopyEvent = (eventId: string) => {
    const eventToCopy = events.find(e => e.id === eventId);
    if (eventToCopy) {
      const copiedEvent = {
        ...eventToCopy,
        id: `copy-${Date.now()}`,
        title: `${eventToCopy.title} (Copy)`
      };
      setEvents(prev => [...prev, copiedEvent]);
    }
  };

  const handleImportICal = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const icalData = e.target?.result as string;
        // Basic iCal parsing (in production, use a proper iCal parser)
        console.log('iCal data:', icalData);
        // Parse and add events to calendar
      };
      reader.readAsText(file);
    }
  };

  // Effects
  useEffect(() => {
    checkForConflicts();
  }, [events, checkForConflicts]);

  return (
    <div className="scheduling-system w-full h-full">
      {/* Calendar Header Controls */}
      <div className="calendar-controls mb-4 p-4 bg-card rounded-lg border">
        <div className="flex justify-between items-center">
          <div className="flex gap-2">
            <button
              onClick={() => setSelectedView('day')}
              className={`px-3 py-2 rounded ${selectedView === 'day' ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}
            >
              Day
            </button>
            <button
              onClick={() => setSelectedView('week')}
              className={`px-3 py-2 rounded ${selectedView === 'week' ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}
            >
              Week
            </button>
            <button
              onClick={() => setSelectedView('month-grid')}
              className={`px-3 py-2 rounded ${selectedView === 'month-grid' ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}
            >
              Month
            </button>
            <button
              onClick={() => setSelectedView('month-agenda')}
              className={`px-3 py-2 rounded ${selectedView === 'month-agenda' ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}
            >
              Agenda
            </button>
          </div>
          
          <div className="flex gap-2 items-center">
            <button
              onClick={handleZoomOut}
              disabled={zoomLevel <= 50}
              className="px-2 py-1 bg-secondary text-secondary-foreground rounded hover:bg-secondary/90 disabled:opacity-50"
            >
              -
            </button>
            <span className="text-sm font-medium">{zoomLevel}%</span>
            <button
              onClick={handleZoomIn}
              disabled={zoomLevel >= 200}
              className="px-2 py-1 bg-secondary text-secondary-foreground rounded hover:bg-secondary/90 disabled:opacity-50"
            >
              +
            </button>
            
            {hasPermission(currentUser, 'create_shifts') && (
              <button className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90">
                Create Shift
              </button>
            )}
            <button
              onClick={() => setShowSplitShiftManager(!showSplitShiftManager)}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded hover:bg-secondary/90"
            >
              Split Shifts
            </button>
            <input
              type="file"
              accept=".ics,.ical"
              onChange={handleImportICal}
              className="hidden"
              id="ical-import"
            />
            <label
              htmlFor="ical-import"
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded hover:bg-secondary/90 cursor-pointer"
            >
              Import iCal
            </label>
          </div>
        </div>
        
        {/* Conflict Indicators */}
        {conflictingSlots.length > 0 && (
          <div className="mt-2 p-2 bg-destructive/10 border border-destructive/20 rounded">
            <span className="text-destructive text-sm font-medium">
              ⚠️ {conflictingSlots.length} scheduling conflicts detected
            </span>
          </div>
        )}
      </div>

      {/* Split Shift Manager */}
      {showSplitShiftManager && (
        <div className="mb-6">
          <SplitShiftManager
            employees={employees}
            onCreateSplitShift={createSplitShift}
            existingEvents={events}
          />
        </div>
      )}

      {/* Main Calendar */}
      <div 
        className="calendar-container bg-card rounded-lg border overflow-hidden"
        style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top left' }}
      >
        <ScheduleXCalendar calendarApp={calendar} />
      </div>

      {/* Clock In/Out Panel */}
      <div className="clock-panel mt-4 p-4 bg-card rounded-lg border">
        <h3 className="text-lg font-semibold mb-3">Quick Clock In/Out</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {employees.map(employee => {
            const isClocked = clockedInEmployees.has(employee.id);
            const currentShift = events.find(e => 
              e.employeeId === employee.id && 
              e.status === 'in-progress'
            );
            
            return (
              <div key={employee.id} className="flex items-center justify-between p-3 bg-muted rounded">
                <div>
                  <div className="font-medium">{employee.name}</div>
                  <div className="text-sm text-muted-foreground">{employee.role}</div>
                </div>
                <div className="flex gap-2">
                  {!isClocked ? (
                    <button
                      onClick={() => currentShift && handleClockIn(employee.id, currentShift.id)}
                      disabled={!currentShift}
                      className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-50"
                    >
                      Clock In
                    </button>
                  ) : (
                    <button
                      onClick={() => currentShift && handleClockOut(employee.id, currentShift.id)}
                      className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
                    >
                      Clock Out
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SchedulingSystem;