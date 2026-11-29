const monthShort = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  timeZone: "UTC",
});

/**
 * DESIGN.md › Baris tagihan: the due day over its month ("10" / "Nov") in a
 * 48px block. Used by the bill rows, the pay dialog and the dashboard card.
 */
export function DateBlock({ date }: { date: string }) {
  return (
    <time
      dateTime={date}
      className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-surface-muted"
    >
      <span className="text-lg leading-6 font-semibold">
        {date.slice(8, 10)}
      </span>
      <span className="text-xs leading-4 text-fg-muted">
        {monthShort.format(new Date(`${date}T00:00:00Z`))}
      </span>
    </time>
  );
}
