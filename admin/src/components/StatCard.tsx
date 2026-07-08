import { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  /** Tailwind background class for the icon chip, e.g. "bg-blue-500". */
  color?: string;
  hint?: string;
}

export default function StatCard({ label, value, icon, color = "bg-primary-500", hint }: StatCardProps) {
  return (
    <div className="card flex items-center gap-4">
      {icon && (
        <div className={`w-14 h-14 rounded-xl ${color} flex items-center justify-center text-2xl text-white shrink-0`}>
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900 truncate">{value}</p>
        {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
      </div>
    </div>
  );
}
