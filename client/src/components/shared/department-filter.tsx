import { Layers } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { CompanyGroup } from '@/types';

interface DepartmentFilterProps {
  departments: CompanyGroup[];
  value: string | null;
  onChange: (deptId: string | null) => void;
  /** If false, renders nothing (admin with no depts, or employee) */
  show?: boolean;
  className?: string;
}

/**
 * DepartmentFilter — a compact select dropdown for filtering by department.
 *
 * Used in the toolbar of Tasks, Attendance and Employees pages.
 * Passes `departmentId` as a query param to the API when a dept is selected.
 */
export function DepartmentFilter({
  departments,
  value,
  onChange,
  show = true,
  className,
}: DepartmentFilterProps) {
  if (!show || departments.length === 0) return null;

  return (
    <Select
      value={value ?? '__all__'}
      onValueChange={(v) => onChange(v === '__all__' ? null : v)}
    >
      <SelectTrigger
        className={[
          'h-8 w-[190px] text-sm gap-1.5 bg-background',
          className ?? '',
        ].join(' ')}
      >
        <Layers className="size-3.5 text-muted-foreground shrink-0" />
        <SelectValue placeholder="All Departments" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">All Departments</SelectItem>
        {departments.map((d) => (
          <SelectItem key={d.id} value={d.id}>
            {d.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
