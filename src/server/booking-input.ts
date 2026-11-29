import "server-only";
import {z} from "zod";
import {bookingTypeEnum} from "~/types";

export const idSchema = z.number().int().positive();

export const bookingInputSchema = z
    .object({
        bookingType: z.enum(bookingTypeEnum.enumValues),
        fromDate: z.string().date(),
        toDate: z.string().date(),
        description: z.string().max(256).optional(),
    })
    .refine((data) => data.fromDate <= data.toDate, {path: ["toDate"]});

/** Today as yyyy-MM-dd where the cabins are, as the server may run in UTC. */
export function todayInNorway(): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Europe/Oslo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());
    const get = (type: "year" | "month" | "day") =>
        parts.find((part) => part.type === type)!.value;

    return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Whether the database rejected a write because of the booking_no_overlap
 * constraint. Newer Drizzle versions wrap the database error in `cause`.
 */
export function isOverlapViolation(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    if ("code" in error && error.code === "23P01") return true;
    return "cause" in error && isOverlapViolation(error.cause);
}
