import type { ReturnStatus } from "../../shared/order-rules";
import { cx } from "./ui";

const RETURN_TONES: Record<ReturnStatus, string> = {
  Requested: "bg-[#f5eddd] text-[#7a5a20] border-[#e2d2b2]",
  Approved: "bg-[#e6f1ef] text-[#2c625a] border-[#c3ded9]",
  Declined: "bg-[#f8ecea] text-[#7c3a34] border-[#e0c4bf]",
  Received: "bg-[#e9f2e6] text-[#3a6335] border-[#c9dcc3]",
};

export function ReturnStatusBadge({
  status,
  showReturnPrefix = false,
}: {
  status: ReturnStatus;
  showReturnPrefix?: boolean;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        RETURN_TONES[status],
      )}
    >
      {showReturnPrefix ? `Return: ${status}` : status}
    </span>
  );
}
