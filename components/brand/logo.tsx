import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export function LeadPulseLogo({
  className,
  showTagline = false,
}: {
  className?: string;
  showTagline?: boolean;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#14B8A6] to-[#22D3EE] text-white shadow-sm">
        <Zap className="h-5 w-5 fill-current" />
      </div>
      <div className="flex flex-col">
        <span className="text-lg font-bold tracking-tight text-[#101828] leading-none">
          LeadPulse <span className="text-[#14B8A6]">AI</span>
        </span>
        {showTagline && (
          <span className="text-[11px] font-medium text-[#667085] mt-0.5">
            AI Sales Receptionist
          </span>
        )}
      </div>
    </div>
  );
}
