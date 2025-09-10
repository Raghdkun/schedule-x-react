import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Plus, Trash2, Clock, Users } from 'lucide-react'
import { Employee, ShiftEvent } from './SchedulingSystem'

interface SplitShiftPeriod {
  id: string
  start: string
  end: string
  type: 'work' | 'break'
  duration: number // in minutes
}

interface SplitShiftManagerProps {
  employees: Employee[]
  onCreateSplitShift: (employeeId: string, periods: SplitShiftPeriod[]) => void
  existingEvents: ShiftEvent[]
}

export const SplitShiftManager: React.FC<SplitShiftManagerProps> = ({
  employees,
  onCreateSplitShift,
  existingEvents
}) => {
  const [selectedEmployee, setSelectedEmployee] = useState<string>('')
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [shiftPeriods, setShiftPeriods] = useState<SplitShiftPeriod[]>([
    {
      id: '1',
      start: '09:00',
      end: '12:00',
      type: 'work',
      duration: 180
    },
    {
      id: '2',
      start: '12:00',
      end: '13:00',
      type: 'break',
      duration: 60
    },
    {
      id: '3',
      start: '13:00',
      end: '17:00',
      type: 'work',
      duration: 240
    }
  ])
  const [conflicts, setConflicts] = useState<string[]>([])

  const addPeriod = () => {
    const lastPeriod = shiftPeriods[shiftPeriods.length - 1]
    const newStartTime = lastPeriod ? lastPeriod.end : '09:00'
    const newEndTime = addMinutesToTime(newStartTime, 60)

    const newPeriod: SplitShiftPeriod = {
      id: Date.now().toString(),
      start: newStartTime,
      end: newEndTime,
      type: 'work',
      duration: 60
    }

    setShiftPeriods([...shiftPeriods, newPeriod])
  }

  const removePeriod = (id: string) => {
    setShiftPeriods(shiftPeriods.filter(period => period.id !== id))
  }

  const updatePeriod = (id: string, field: keyof SplitShiftPeriod, value: any) => {
    setShiftPeriods(periods => periods.map(period => {
      if (period.id === id) {
        const updated = { ...period, [field]: value }
        
        // Calculate duration when start or end time changes
        if (field === 'start' || field === 'end') {
          updated.duration = calculateDuration(updated.start, updated.end)
        }
        
        return updated
      }
      return period
    }))
  }

  const calculateDuration = (start: string, end: string): number => {
    const startTime = new Date(`2000-01-01T${start}:00`)
    const endTime = new Date(`2000-01-01T${end}:00`)
    return Math.max(0, (endTime.getTime() - startTime.getTime()) / (1000 * 60))
  }

  const addMinutesToTime = (time: string, minutes: number): string => {
    const [hours, mins] = time.split(':').map(Number)
    const totalMinutes = hours * 60 + mins + minutes
    const newHours = Math.floor(totalMinutes / 60) % 24
    const newMins = totalMinutes % 60
    return `${newHours.toString().padStart(2, '0')}:${newMins.toString().padStart(2, '0')}`
  }

  const checkConflicts = () => {
    if (!selectedEmployee || !selectedDate) return

    const conflictingPeriods: string[] = []
    const employeeEvents = existingEvents.filter(event => 
      event.employeeId === selectedEmployee &&
      event.start.startsWith(selectedDate)
    )

    shiftPeriods.forEach(period => {
      const periodStart = new Date(`${selectedDate}T${period.start}:00`)
      const periodEnd = new Date(`${selectedDate}T${period.end}:00`)

      const hasConflict = employeeEvents.some(event => {
        const eventStart = new Date(event.start)
        const eventEnd = new Date(event.end)
        return periodStart < eventEnd && periodEnd > eventStart
      })

      if (hasConflict) {
        conflictingPeriods.push(period.id)
      }
    })

    setConflicts(conflictingPeriods)
  }

  const handleCreateSplitShift = () => {
    if (!selectedEmployee || !selectedDate || shiftPeriods.length === 0) return

    checkConflicts()
    
    if (conflicts.length > 0) {
      alert('There are conflicts with existing shifts. Please resolve them before creating the split shift.')
      return
    }

    onCreateSplitShift(selectedEmployee, shiftPeriods)
    
    // Reset form
    setSelectedEmployee('')
    setShiftPeriods([
      {
        id: '1',
        start: '09:00',
        end: '12:00',
        type: 'work',
        duration: 180
      }
    ])
  }

  const getTotalWorkHours = () => {
    return shiftPeriods
      .filter(period => period.type === 'work')
      .reduce((total, period) => total + period.duration, 0) / 60
  }

  const getTotalBreakTime = () => {
    return shiftPeriods
      .filter(period => period.type === 'break')
      .reduce((total, period) => total + period.duration, 0)
  }

  React.useEffect(() => {
    if (selectedEmployee && selectedDate) {
      checkConflicts()
    }
  }, [selectedEmployee, selectedDate, shiftPeriods])

  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Split Shift Manager
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Employee and Date Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="employee">Employee</Label>
            <select
              id="employee"
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="w-full p-2 border border-input rounded-md bg-background"
            >
              <option value="">Select an employee</option>
              {employees.map(employee => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} - {employee.role}
                </option>
              ))}
            </select>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>

        {/* Shift Summary */}
        <div className="flex flex-wrap gap-4 p-4 bg-muted rounded-lg">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            <span className="text-sm font-medium">Total Work: {getTotalWorkHours().toFixed(1)}h</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              Break Time: {getTotalBreakTime()}min
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              Periods: {shiftPeriods.length}
            </Badge>
          </div>
        </div>

        {/* Shift Periods */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Shift Periods</h3>
            <Button onClick={addPeriod} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Period
            </Button>
          </div>

          <div className="space-y-3">
            {shiftPeriods.map((period, index) => (
              <div
                key={period.id}
                className={`p-4 border rounded-lg ${
                  conflicts.includes(period.id) ? 'border-destructive bg-destructive/5' : 'border-border'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant={period.type === 'work' ? 'default' : 'secondary'}>
                      {period.type === 'work' ? 'Work' : 'Break'} Period {index + 1}
                    </Badge>
                    {conflicts.includes(period.id) && (
                      <Badge variant="destructive">Conflict</Badge>
                    )}
                  </div>
                  
                  {shiftPeriods.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removePeriod(period.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <select
                      value={period.type}
                      onChange={(e) => updatePeriod(period.id, 'type', e.target.value as 'work' | 'break')}
                      className="w-full p-2 border border-input rounded-md bg-background"
                    >
                      <option value="work">Work</option>
                      <option value="break">Break</option>
                    </select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Start Time</Label>
                    <Input
                      type="time"
                      value={period.start}
                      onChange={(e) => updatePeriod(period.id, 'start', e.target.value)}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label>End Time</Label>
                    <Input
                      type="time"
                      value={period.end}
                      onChange={(e) => updatePeriod(period.id, 'end', e.target.value)}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Duration</Label>
                    <div className="p-2 bg-muted rounded-md text-sm">
                      {period.duration} min ({(period.duration / 60).toFixed(1)}h)
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setSelectedEmployee('')
              setShiftPeriods([{
                id: '1',
                start: '09:00',
                end: '12:00',
                type: 'work',
                duration: 180
              }])
            }}
          >
            Reset
          </Button>
          <Button
            onClick={handleCreateSplitShift}
            disabled={!selectedEmployee || !selectedDate || conflicts.length > 0}
            className="flex items-center gap-2"
          >
            <Users className="h-4 w-4" />
            Create Split Shift
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export default SplitShiftManager