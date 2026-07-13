import { Badge, Card } from "@content-growth/ui";

export function ModulePage({
  title,
  description,
  children,
  status = "商用模块"
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  status?: string;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge tone="info">{status}</Badge>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function MetricGrid({
  items
}: {
  items: Array<{ label: string; value: string; note: string }>;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label}>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</div>
          <div className="mt-2 text-2xl font-bold">{item.value}</div>
          <div className="mt-1 text-sm text-slate-500">{item.note}</div>
        </Card>
      ))}
    </div>
  );
}
