interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="night-board night-bleed mb-4 first:-mt-3.5 sm:first:-mt-6 lg:first:-mt-8 -mx-3.5 flex flex-col gap-3 px-4 py-5 sm:-mx-6 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-6 lg:-mx-8 lg:px-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold leading-tight text-white sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-white/70">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
