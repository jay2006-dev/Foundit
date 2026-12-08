import { Lock, MapPin } from "lucide-react";

/**
 * Displays a single lost/found item summary card in grid or list layout.
 */
export default function DiscoverItemCard({ item, viewMode, onSelect }) {
  const isList = viewMode === "list";

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      aria-label={`View details for ${item.title}`}
      className={`w-full cursor-pointer rounded-xl border border-[#E5E7EB] bg-white p-4 text-left shadow-2xs transition hover:border-[#635BFF]/50 focus:outline-none focus:ring-2 focus:ring-[#635BFF]/40 ${
        isList ? "flex items-center gap-4" : "flex flex-col justify-between"
      }`}
    >
      <div className={isList ? "flex flex-1 items-center gap-4" : "w-full"}>
        {item.image_path ? (
          <img
            src={item.image_path}
            alt={item.title}
            className={
              isList
                ? "h-20 w-20 shrink-0 rounded-lg border border-[#E5E7EB] object-cover"
                : "h-44 w-full rounded-lg border border-[#E5E7EB] object-cover"
            }
          />
        ) : (
          <div
            className={`flex items-center justify-center rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8FAFC] text-xs text-[#64748B] ${
              isList ? "h-20 w-20 shrink-0" : "h-44 w-full"
            }`}
          >
            No Photo
          </div>
        )}

        <div className={isList ? "min-w-0 flex-1" : "mt-3"}>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                item.report_type === "lost"
                  ? "bg-[#DC2626]/10 text-[#DC2626]"
                  : "bg-[#16A34A]/10 text-[#16A34A]"
              }`}
            >
              {item.report_type}
            </span>
            <span className="text-[11px] font-medium uppercase text-[#64748B]">{item.status}</span>
          </div>

          <h3 className="mt-2 truncate text-sm font-semibold text-[#111827]">{item.title}</h3>
          <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{item.description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5">
              <MapPin className="h-3 w-3" aria-hidden="true" /> {item.location}
            </span>
            {item.category && (
              <span className="rounded border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5">
                {item.category}
              </span>
            )}
            {item.has_hidden_attribute && (
              <span className="inline-flex items-center gap-1 rounded bg-[#F59E0B]/10 px-2 py-0.5 text-[#F59E0B]">
                <Lock className="h-3 w-3" aria-hidden="true" /> Vaulted
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
