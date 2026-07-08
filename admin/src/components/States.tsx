interface LoadingProps {
  label?: string;
}

export function Loading({ label = "Loading..." }: LoadingProps) {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="flex items-center gap-3 text-gray-500">
        <span className="w-5 h-5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
        {label}
      </div>
    </div>
  );
}

interface EmptyProps {
  message?: string;
  icon?: string;
}

export function Empty({ message = "Nothing to show yet", icon = "📭" }: EmptyProps) {
  return (
    <div className="text-center py-12 text-gray-500">
      <div className="text-4xl mb-2">{icon}</div>
      <p className="text-sm">{message}</p>
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
        {subtitle && <p className="text-gray-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

interface FilterTabsProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

/** Pill-style filter tabs reused by listing pages. */
export function FilterTabs({ options, value, onChange }: FilterTabsProps) {
  return (
    <div className="flex gap-2 flex-wrap">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            value === o.value ? "bg-primary-500 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
