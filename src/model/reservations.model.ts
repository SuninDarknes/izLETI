import { Pool, PoolClient } from 'pg';
import pool from '../connect'
import { CapacityError, NotFoundError, StateError } from '../errors'
import { events, Event, EventState } from './events.model';
import { User, users } from './users.model';
import { addons, NewReservationAddon, ReservationAddon } from './addons.model';

export enum ReservationState {
    Pending = "pending", // waiting for organizer approval
    Confirmed = "confirmed",
    Rejected = "rejected", // when a reservation is considered invalid
    Cancelled = "cancelled", // when an event is cancelled, or the user cancels the reservation
    Completed = "completed" // when the event is completed, user can rate the trip and guide
}

export type NewReservation = {
    numPeople : number,
    state : ReservationState
}

export type Reservation = NewReservation & {
    id : number,
    createdAt : Date,
    user : User,
    event : Event,
    guide : User,
    chosenAddons : ReservationAddon[]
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

function rowToReservation(row : ReservationRow, user : User, event : Event, guide : User, chosenAddons : ReservationAddon[]) : Reservation {
    return {
        id : row.id,
        numPeople : row.numpeople,
        createdAt : row.createdat,
        user : user,
        event : event,
        state : row.state as ReservationState,
        guide : guide,
        chosenAddons : chosenAddons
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
        reservation : NewReservation,
        userId : number,
        eventId : number,
        chosenEventGuideId : number,
        chosenAddons : NewReservationAddon[] = []) : Promise<number> {

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            if (!(await users.exists(userId, client))) {
                throw new NotFoundError("User", userId);
            }
            let eventState = await events.getEventState(eventId, client);
            if (eventState !== EventState.Scheduled) {
                throw new StateError("Event", EventState.Scheduled, eventState);
            }
            if (!(await users.eventGuideExists(chosenEventGuideId, eventId, client))) {
                throw new NotFoundError("EventGuide", chosenEventGuideId);
            }

            let remainingCapacity = await events.getRemainingEventCapacity(eventId, client);
            if (remainingCapacity < reservation.numPeople){
                throw new CapacityError("Event", remainingCapacity, reservation.numPeople);
            }
            else if (remainingCapacity === reservation.numPeople) {
                events.setEventState(eventId, EventState.Full);
            }

            let response = await client.query<{id : number}>(`
                INSERT INTO reservations (numPeople, createdAt, userId, eventId, stateId, eventGuideId)
                VALUES ($1, CURRENT_TIMESTAMP, $2, $3,
                    (SELECT id FROM reservationStates WHERE LOWER(name) = LOWER($4)),
                    $5)
                RETURNING id`,
                [
                    reservation.numPeople,
                    userId,
                    eventId,
                    reservation.state,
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

    async getReservation(id : number, client : Pool | PoolClient = pool) {
        let response = await client.query<ReservationRow>(`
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

        let [user, event, guide, chosenAddons] = await Promise.all([
            users.getUser(row.userid),
            events.getEvent(row.eventid),
            users.getUser(row.guideid),
            addons.getReservationAddons(row.id)
        ]);

        return rowToReservation(row, user, event, guide, chosenAddons);
    }

    async editReservation(
        reservationId : number,
        numPeople : number,
        chosenEventGuideId : number,
        state : ReservationState,
        chosenAddons? : NewReservationAddon[]
    ) : Promise<void> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            let eventId = (await this.getReservation(reservationId, client)).event.id;

            if (!(await users.eventGuideExists(chosenEventGuideId, eventId, client))) {
                throw new NotFoundError("EventGuide", chosenEventGuideId);
            }

            let response = await client.query(`
                UPDATE reservations
                SET
                    numPeople = $2,
                    eventGuideId = $3,
                    stateId = (SELECT id FROM reservationStates where LOWER(name) = LOWER($4))
                WHERE id = $1;
            `,
            [
                reservationId,
                numPeople,
                chosenEventGuideId,
                state
            ]);

            if (response.rowCount === 0) {
                throw new NotFoundError("ReservationState");
            }

            if (chosenAddons !== undefined) {
                await addons.deleteReservationAddons(reservationId, client);
                
                for (const addon of chosenAddons) {
                    await addons.addReservationAddon(reservationId, addon, client);
                }
            }

            await client.query('COMMIT');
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

export const reservations = new Reservations();