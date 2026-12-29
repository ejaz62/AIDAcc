import { MapPin, MonitorPlay } from "lucide-react";
import { CLASS_SCHEDULE } from "@/content/class-schedule";
import { cn } from "@/lib/cn";

const FORMATS = [
  { key: "online", icon: MonitorPlay },
  { key: "lahore", icon: MapPin },
] as const;

/** The approved class days and times, with online and Lahore classes always shown separately. */
export function ClassSchedule({ onlineOnly = false, compact = false, className }: { onlineOnly?: boolean; compact?: boolean; className?: string }) {
  return (
    <div className={cn("grid gap-4", !compact && !onlineOnly && "md:grid-cols-2", className)}>
      {FORMATS.filter((f) => !onlineOnly || f.key === "online").map(({ key, icon: Icon }) => (
        <section key={key} className={cn("rounded-(--radius-card) border border-border bg-surface", compact ? "p-4" : "p-6")}>
          <h3 className="flex items-center gap-2 font-bold text-ink-950">
            <Icon className="size-5 shrink-0 text-brand-600" aria-hidden /> {CLASS_SCHEDULE[key].title}
          </h3>
          <dl className={cn("mt-3 text-sm", compact ? "space-y-2" : "space-y-3")}>
            {CLASS_SCHEDULE[key].rows.map(([label, value]) => (
              <div key={label}>
                <dt className="font-semibold text-ink-800">{label}</dt>
                <dd className="text-ink-600">{value}.</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
