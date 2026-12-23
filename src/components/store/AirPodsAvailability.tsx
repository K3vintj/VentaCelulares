import type { AirPodsAvailability as AirPodsAvailabilityState } from "@/utils/airpods-availability"

export function AirPodsAvailability({
  availability,
}: {
  availability: AirPodsAvailabilityState
}) {
  return (
    <p
      className={`airpods-availability is-${availability.level}`}
      aria-label={
        availability.level === "sold-out"
          ? "AirPods agotados"
          : availability.label
      }
    >
      <span className="airpods-availability-dot" aria-hidden="true" />
      {availability.label}
    </p>
  )
}
