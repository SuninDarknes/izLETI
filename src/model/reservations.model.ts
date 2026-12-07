import { Pool, PoolClient } from 'pg';
import pool from '../connect'
import { NotFoundError } from '../errors'
import { events, Event, EventState } from './events.model';
import { User, users } from './users.model';
import { addons, NewReservationAddon } from './addons.model';

export enum ReservationState {
    Pending = "pending", // waiting for organizer approval
    Confirmed = "confirmed",
    Rejected = "rejected", // when a reservation is considered invalid
    Cancelled = "cancelled", // when an event is cancelled, or the user cancels the reservation
    Completed = "completed" // when the event is completed, user can rate the trip and guide
}

export type Reservation = {
    id : number,
    numPeople : number,
    createdAt : Date,
    user : User,
    event : Event,
    state : ReservationState,
    guide : User
}

type ReservationRow = {
    id : number,
    numpeople : number,
    createdat : Date,
    userid : number,
    eventid : number,
    state : string,
    guideid : number
}

function rowToReservation(row : ReservationRow, user : User, event : Event, guide : User) : Reservation {
    return {
        id : row.id,
        numPeople : row.numpeople,
        createdAt : row.createdat,
        user : user,
        event : event,
        state : row.state as ReservationState,
        guide : guide
    };
}

class Reservations {

    async exists(id : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query(`
            SELECT id
            FROM reservations
            WHERE id = $1
        `,
        [id]);

        return response.rowCount != 0;
    }

    async createReservation(
        numPeople : number,
        userId : number,
        eventId : number,
        chosenEventGuideId : number,
        state : ReservationState = ReservationState.Pending,
        chosenAddons : NewReservationAddon[] = []) : Promise<number> {

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            if (!(await users.exists(userId, client))) {
                throw new NotFoundError("User", userId);
            }
            if (!(await events.exists(eventId, client))) {
                throw new NotFoundError("Event", eventId);
            }
            if (!(await users.eventGuideExists(chosenEventGuideId, eventId, client))) {
                throw new NotFoundError("EventGuide", chosenEventGuideId);
            }

            let response = await client.query<{id : number}>(`
                INSERT INTO reservations (numPeople, createdAt, userId, eventId, stateId, eventGuideId)
                VALUES ($1, CURRENT_TIMESTAMP, $2, $3,
                    (SELECT id FROM reservationStates WHERE LOWER(name) = LOWER($4)),
                    $6)
                RETURNING id`,
                [
                    numPeople,
                    userId,
                    eventId,
                    state,
                    chosenEventGuideId
                ]);
            
            let reservationId = response.rows[0].id;

            for (const addon of chosenAddons) {
                await addons.addReservationAddon(reservationId, addon, client);
            }

            await client.query('COMMIT');

            return reservationId;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }

    async getReservation(id : number) {
        let response = await pool.query<ReservationRow>(`
            SELECT r.id, r.numPeople, r.createdAt, r.userId, r.eventId, LOWER(s.name) AS state, eg.guideId AS guideId
            FROM reservations r
            JOIN reservationStates s ON s.id = r.stateId
            JOIN eventGuides eg ON eg.id = r.eventGuideId AND eg.eventId = r.eventId
            WHERE r.id = $1;
        `, [id]);

        if (!response.rowCount) {
            throw new NotFoundError("Reservation", id);
        }

        let row = response.rows[0];

        let [user, event, guide] = await Promise.all([
            users.getUser(row.userid),
            events.getEvent(row.eventid),
            users.getUser(row.guideid)
        ]);

        return rowToReservation(row, user, event, guide);
    }
}

export const reservations = new Reservations();