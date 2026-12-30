import pool from '../connect'
import { NotFoundError, StateError, AlreadyRatedError } from '../errors'
import { reservations, ReservationState } from './reservations.model'
import { trips, Trip } from './trips.model'
import { users, User } from './users.model'

export type NewRating = {
    reservationId : number,
    rating : number,
    comment : string | null
}

type BaseRating = NewRating & {
    id : number,
    createdAt : Date
}

export type GuideRating = BaseRating & {
    guide : User
}

export type TripRating = BaseRating & {
    trip : Trip
}

export type Rating = GuideRating | TripRating

export type RatingSummary = {
    average : number | null,    // null when there are no ratings
    count : number
}

type RatingRow = {
    id : number,
    rating : number,
    comment : string | null,
    createdat : Date,
    reservationid : number,
    active : boolean
}

type RatingSummaryRow = {
    average : string | null,
    count : string
}

enum RatingTable {
    Guide = 'guideRatings',
    Trip = 'tripRatings'
}


function rowToBaseRating(row : RatingRow) : BaseRating {
    return {
        id : row.id,
        rating : row.rating,
        comment : row.comment,
        createdAt : row.createdat,
        reservationId : row.reservationid
    };
}

function rowToSummary(row : RatingSummaryRow) : RatingSummary {
    return {
        average : row.average === null ? null : +row.average,
        count : +row.count
    };
}


class Ratings {

    // ======================================================================================================================
    // =================================================GUIDE RATINGS========================================================
    // ======================================================================================================================

    /**
    * Rates the guide assigned to the reservation.
    * @param userId - id of the logged in user
    * @returns Id of the created rating.
    * @throws {NotFoundError} If the user has no reservation with the specified id.
    * @throws {StateError} If the reservation is not completed.
    * @throws {AlreadyRatedError} If the guide is already rated for this reservation.
    */
    async createGuideRating(userId : number, rating : NewRating) : Promise<number> {
        return this.createRating(RatingTable.Guide, userId, rating);
    }

    /**
    * Returns all ratings of a guide, newest first
    * @throws {NotFoundError} If the user does not exist.
    */
    async getGuideRatings(guideId : number) : Promise<GuideRating[]> {
        // every rating in the list is for the same guide, so we fetch it only once
        let guide = await users.getUser(guideId, pool, true);

        let response = await pool.query<RatingRow>(`
            SELECT gr.*
            FROM guideRatings gr
            JOIN reservations r ON r.id = gr.reservationId
            JOIN eventGuides eg ON eg.id = r.eventGuideId
            WHERE eg.guideId = $1
            AND gr.active = true
            ORDER BY gr.createdAt DESC, gr.id DESC;
        `,
        [guideId]);

        return response.rows.map((row) : GuideRating => ({
            ...rowToBaseRating(row),
            guide : guide
        }));
    }

    /**
    * Returns the average rating and number of ratings of a guide
    */
    async getGuideAverageRating(guideId : number) : Promise<RatingSummary> {
        let response = await pool.query<RatingSummaryRow>(`
            SELECT AVG(gr.rating) average, COUNT(*) count
            FROM guideRatings gr
            JOIN reservations r ON r.id = gr.reservationId
            JOIN eventGuides eg ON eg.id = r.eventGuideId
            WHERE eg.guideId = $1
            AND gr.active = true;
        `,
        [guideId]);

        return rowToSummary(response.rows[0]);
    }

    // ======================================================================================================================
    // ==================================================TRIP RATINGS========================================================
    // ======================================================================================================================

    /**
    * Rates the trip of the reservation.
    * @param userId - id of the logged in user
    * @returns Id of the created rating.
    * @throws {NotFoundError} If the user has no reservation with the specified id.
    * @throws {StateError} If the reservation is not completed.
    * @throws {AlreadyRatedError} If the trip is already rated for this reservation.
    */
    async createTripRating(userId : number, rating : NewRating) : Promise<number> {
        return this.createRating(RatingTable.Trip, userId, rating);
    }

    /**
    * Returns all ratings of a trip (across all of its events), newest first
    * @throws {NotFoundError} If no active trip with the specified id exists.
    */
    async getTripRatings(tripId : number) : Promise<TripRating[]> {
        let trip = await trips.getTrip(tripId);

        let response = await pool.query<RatingRow>(`
            SELECT tr.*
            FROM tripRatings tr
            JOIN reservations r ON r.id = tr.reservationId
            JOIN events e ON e.id = r.eventId
            WHERE e.tripId = $1
            AND tr.active = true
            ORDER BY tr.createdAt DESC, tr.id DESC;
        `,
        [tripId]);

        return response.rows.map((row) : TripRating => ({
            ...rowToBaseRating(row),
            trip : trip
        }));
    }

    /**
    * Returns the average rating and number of ratings of a trip
    */
    async getTripAverageRating(tripId : number) : Promise<RatingSummary> {
        let response = await pool.query<RatingSummaryRow>(`
            SELECT AVG(tr.rating) average, COUNT(*) count
            FROM tripRatings tr
            JOIN reservations r ON r.id = tr.reservationId
            JOIN events e ON e.id = r.eventId
            WHERE e.tripId = $1
            AND tr.active = true;
        `,
        [tripId]);

        return rowToSummary(response.rows[0]);
    }

    async getReservationRatingStatus(reservationId : number) : Promise<{trip : boolean, guide : boolean}> {
        const response = await pool.query<{trip : boolean, guide : boolean}>(`
            SELECT
                EXISTS (SELECT 1 FROM tripRatings WHERE reservationId = $1 AND active = true) AS trip,
                EXISTS (SELECT 1 FROM guideRatings WHERE reservationId = $1 AND active = true) AS guide;
        `, [reservationId]);

        return response.rows[0];
    }

    // ======================================================================================================================
    // =====================================================SHARED===========================================================
    // ======================================================================================================================

    private async createRating(table : RatingTable, userId : number, rating : NewRating) : Promise<number> {
        if (!Number.isInteger(rating.rating) || rating.rating < 1 || rating.rating > 5) {
            throw new Error('Rating must be an integer between 1 and 5');
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // lock the reservation so its state cannot change between the check and the insert
            await client.query('SELECT id FROM reservations WHERE id = $1 FOR UPDATE', [rating.reservationId]);

            let reservation = await reservations.getReservation(rating.reservationId, client);

            // someone else's reservation is reported as missing, so its existence is not revealed
            if (reservation.user.id !== userId) {
                throw new NotFoundError('Reservation', rating.reservationId);
            }
            if (reservation.state !== ReservationState.Completed) {
                throw new StateError('Reservation', ReservationState.Completed, reservation.state);
            }

            let response = await client.query<{id : number}>(`
                INSERT INTO ${table} (rating, comment, createdAt, reservationId, active)
                VALUES ($1, $2, CURRENT_TIMESTAMP, $3, true)
                ON CONFLICT (reservationId) WHERE active DO NOTHING
                RETURNING id;
            `,
            [rating.rating, rating.comment, rating.reservationId]);

            if (!response.rows[0]) {
                throw new AlreadyRatedError(rating.reservationId);
            }

            await client.query('COMMIT');

            return response.rows[0].id;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
}

export const ratings = new Ratings();