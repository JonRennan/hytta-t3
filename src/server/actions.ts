"use server";

import {auth, currentUser} from "@clerk/nextjs/server";
import {eq, sql} from "drizzle-orm";
import {AUTHENTICATION_ERROR, INVALID_INPUT, NOT_FOUND, OVERLAP_ERROR, PERMISSION_ERROR, SUCCESS,} from "~/errors";
import {hasCabinAccess} from "~/lib/calendar/utils";
import {bookingInputSchema, idSchema, isOverlapViolation, todayInNorway,} from "~/server/booking-input";
import {db} from "~/server/db";
import {bookings} from "~/server/db/schema";
import {getBookingById, getCabinById, getPublicOrPrivateCabins, hasOverlappingBooking,} from "~/server/queries";
import {type Cabin, CABIN_READ_ACCESS, CABIN_WRITE_ACCESS} from "~/types";

async function insertBooking(values: typeof bookings.$inferInsert) {
    if (await hasOverlappingBooking(values.cabinId, values)) return OVERLAP_ERROR;

    try {
        await db.insert(bookings).values(values);
    } catch (error) {
        // Someone else booked between the check above and the insert
        if (isOverlapViolation(error)) return OVERLAP_ERROR;
        throw error;
    }
    return SUCCESS;
}

export async function createBooking(
    cabinId: number,
    bookingType: "Private" | "Public" | "AirBnB",
    fromDate: string,
    toDate: string,
    description?: string,
) {
    const input = bookingInputSchema.safeParse({
        bookingType,
        fromDate,
        toDate,
        description,
    });
    if (!input.success || !idSchema.safeParse(cabinId).success) {
        return INVALID_INPUT;
    }
    if (input.data.fromDate < todayInNorway()) return INVALID_INPUT;

    const cabin = await getCabinById(cabinId);

    if (!cabin) {
        return NOT_FOUND;
    }

    const user = await currentUser();
    if (!user) {
        if (cabin.isPubliclyWriteable) {
            return insertBooking({
                ...input.data,
                cabinId: cabinId,
                userId: "Anonymous",
                userName: "Anonym",
            });
        } else return AUTHENTICATION_ERROR;
    }

    if (
        !hasCabinAccess(CABIN_WRITE_ACCESS, user, cabinId) &&
        !cabin.isPubliclyWriteable
    ) {
        return PERMISSION_ERROR;
    }

    return insertBooking({
        ...input.data,
        cabinId: cabinId,
        userId: user.id,
        userName: user.fullName,
    });
}

export async function editBooking(
    bookingType: "Private" | "Public" | "AirBnB",
    fromDate: string,
    toDate: string,
    bookingId?: number,
    description?: string,
) {
    const {userId} = await auth();
    if (!userId) return AUTHENTICATION_ERROR;

    if (!bookingId) return NOT_FOUND;
    const input = bookingInputSchema.safeParse({
        bookingType,
        fromDate,
        toDate,
        description,
    });
    if (!input.success || !idSchema.safeParse(bookingId).success) {
        return INVALID_INPUT;
    }

    const booking = await getBookingById(bookingId);
    if (!booking) return NOT_FOUND;
    if (booking.userId !== userId) return PERMISSION_ERROR;

    // A booking that has already started may keep its start date
    if (
        input.data.fromDate !== booking.fromDate &&
        input.data.fromDate < todayInNorway()
    ) {
        return INVALID_INPUT;
    }

    if (
        await hasOverlappingBooking(booking.cabinId, input.data, bookingId)
    ) {
        return OVERLAP_ERROR;
    }

    try {
        await db
            .update(bookings)
            .set({...input.data, updatedAt: sql`NOW()`})
            .where(eq(bookings.id, bookingId));
    } catch (error) {
        // Someone else booked between the check above and the update
        if (isOverlapViolation(error)) return OVERLAP_ERROR;
        throw error;
    }
    return SUCCESS;
}

export async function deleteBooking(bookingId: number) {
    const {userId} = await auth();
    if (!userId) return AUTHENTICATION_ERROR;

    if (!idSchema.safeParse(bookingId).success) return INVALID_INPUT;
    const booking = await getBookingById(bookingId);
    if (!booking) return NOT_FOUND;
    if (booking.userId !== userId) return PERMISSION_ERROR;

    await db.delete(bookings).where(eq(bookings.id, bookingId));
    return SUCCESS;
}

export async function getMyCabins(): Promise<Cabin[]> {
    const user = await currentUser();
    const publicCabins = await getPublicOrPrivateCabins(true);
    if (!user) return publicCabins;

    const privateCabins = await getPublicOrPrivateCabins(false);

    const returnCabins = privateCabins.filter((cabin) =>
        hasCabinAccess(CABIN_READ_ACCESS, user, cabin.id),
    );

    return returnCabins.concat(publicCabins);
}
