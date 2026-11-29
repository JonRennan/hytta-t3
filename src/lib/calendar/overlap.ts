export interface DateRange {
    /** yyyy-MM-dd */
    fromDate: string;
    /** yyyy-MM-dd */
    toDate: string;
}

/**
 * Whether two bookings share at least one day. Both ends are inclusive, matching
 * the booking_no_overlap constraint in the database.
 *
 * Compares yyyy-MM-dd strings rather than Dates, since parsing a date-only string
 * gives UTC midnight, which is not midnight in the user's time zone.
 */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
    return a.fromDate <= b.toDate && a.toDate >= b.fromDate;
}

export function findOverlappingBookings<T extends DateRange & { id: number }>(
    range: DateRange,
    bookings: T[],
    excludeBookingId?: number,
): T[] {
    return bookings.filter(
        (booking) =>
            booking.id !== excludeBookingId && rangesOverlap(range, booking),
    );
}
