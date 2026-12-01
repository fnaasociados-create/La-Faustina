export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-carbon/10 pb-4">
      <div>
        <h1 className="font-display font-semibold text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-carbon-500">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
