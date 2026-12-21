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

export type Reservation = {
    id : number,
    numPeople : number,
    createdAt : Date,
    user : User,
    event : Event,
    guide : User,
    state : ReservationState,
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

const capacityAffectingStates = [ReservationState.Pending, ReservationState.Confirmed];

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
        numPeople : number,
        userId : number,
        eventId : number,
        chosenEventGuideId : number,
        chosenAddons : NewReservationAddon[] = []) : Promise<number> {

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // we reserve the event for updating to avoid race condition
            await client.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId]);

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
            if (remainingCapacity < numPeople){
                throw new CapacityError("Event", remainingCapacity, numPeople);
            }
            else if (remainingCapacity === numPeople && eventState === EventState.Scheduled) {
                await events.setEventState(eventId, EventState.Full, client);
            }

            let response = await client.query<{id : number}>(`
                INSERT INTO reservations (numPeople, createdAt, userId, eventId, stateId, eventGuideId)
                VALUES ($1, CURRENT_TIMESTAMP, $2, $3,
                    (SELECT id FROM reservationStates WHERE LOWER(name) = LOWER($4)),
                    $5)
                RETURNING id`,
                [
                    numPeople,
                    userId,
                    eventId,
                    ReservationState.Pending,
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

        let [user, event, guide, chosenAddons] = [
            await users.getUser(row.userid, client, true),
            await events.getEvent(row.eventid, client),
            await users.getUser(row.guideid, client, true),
            await addons.getReservationAddons(row.id, client)
        ];

        return rowToReservation(row, user, event, guide, chosenAddons);
    }

    async editReservation(
        reservationId : number,
        numPeople : number,
        chosenEventGuideId : number,
        chosenAddons? : NewReservationAddon[]
    ) : Promise<void> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            let currentReservation = await this.getReservation(reservationId, client);
            let eventId = currentReservation.event.id;

            // we reserve the event for updating to avoid race condition
            await client.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId]);

            if (!(await users.eventGuideExists(chosenEventGuideId, eventId, client))) {
                throw new NotFoundError("EventGuide", chosenEventGuideId);
            }

            if (capacityAffectingStates.find((s) => s === currentReservation.state)) {
                let remainingCapacity = (await events.getRemainingEventCapacity(eventId, client)) + currentReservation.numPeople;
                if (remainingCapacity < numPeople){
                    throw new CapacityError("Event", remainingCapacity, numPeople);
                }
                else if (remainingCapacity === numPeople && currentReservation.event.state === EventState.Scheduled) {
                    await events.setEventState(eventId, EventState.Full, client);
                }
                else if (remainingCapacity > numPeople && currentReservation.event.state === EventState.Full) {
                    await events.setEventState(eventId, EventState.Scheduled, client);
                } 
            }

            let response = await client.query(`
                UPDATE reservations
                SET
                    numPeople = $2,
                    eventGuideId = $3
                WHERE id = $1;
            `,
            [
                reservationId,
                numPeople,
                chosenEventGuideId
            ]);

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

    async getUserReservations(userId : number) : Promise<Reservation[]> {
        if (!(await users.exists(userId))) {
            throw new NotFoundError("User", userId);
        }

        let response = await pool.query<{id: number}>(`
            SELECT r.id
            FROM reservations r
            WHERE r.userId = $1
            ORDER BY r.createdAt DESC, r.id DESC;
        `, [userId]);

        let reservations = [];
        for (const row of response.rows) {
            reservations.push(await this.getReservation(row.id));
        }

        return reservations;
    }

    async setReservationState(id : number, state : ReservationState) {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');
            let reservation = await this.getReservation(id, client);

            // we reserve the event for updating to avoid race condition
            await client.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [reservation.event.id]);


            if (!capacityAffectingStates.find((s) => s === reservation.state) && capacityAffectingStates.find((s) => s === state)) {
                let remainingCapacity = await events.getRemainingEventCapacity(reservation.event.id, client);
                if (remainingCapacity < reservation.numPeople){
                    throw new CapacityError("Event", remainingCapacity, reservation.numPeople);
                }
                else if (remainingCapacity === reservation.numPeople && reservation.event.state === EventState.Scheduled) {
                    await events.setEventState(reservation.event.id, EventState.Full, client);
                }
            }
            else if (capacityAffectingStates.find((s) => s === reservation.state) && !capacityAffectingStates.find((s) => s === state)
                && (await events.getEventState(reservation.event.id, client)) === EventState.Full) {
                    await events.setEventState(reservation.event.id, EventState.Scheduled, client);
            }

            let response = await client.query(`
                UPDATE reservations
                SET
                    stateId = (SELECT id FROM reservationStates where LOWER(name) = LOWER($2))
                WHERE id = $1;
            `,
            [
                id,
                state
            ]);

            if (response.rowCount === 0) {
                throw new NotFoundError("ReservationState");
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

    /** Rezervacije u zadanom stanju, kroz sve dogadaje. Najstarije prve. */
    async getReservationsByState(state : ReservationState, client : Pool | PoolClient = pool) : Promise<Reservation[]> {
        let response = await client.query<{id : number}>(`
            SELECT r.id
            FROM reservations r
            JOIN reservationStates s ON s.id = r.stateId
            WHERE LOWER(s.name) = LOWER($1)
            ORDER BY r.createdAt;
        `, [state]);

        let reservations = [];
        for (const row of response.rows) {
            reservations.push(await this.getReservation(row.id, client));
        }
        return reservations;
    }

    async getEventReservations(eventId : number, client : Pool | PoolClient = pool) : Promise<Reservation[]> {
        let response = await client.query<{id : number | null}>(`
            SELECT r.id
            FROM events e
            LEFT JOIN reservations r ON r.eventId = e.id
            WHERE e.id = $1
            ORDER BY r.id;
        `, [eventId]);

        if (response.rows.length === 0) {
            throw new NotFoundError("Event", eventId);
        }

        let ids = response.rows
            .map((row) => row.id)
            .filter((id) : id is number => id !== null);

        let reservations = [];
        for (let id of ids) {
            reservations.push(await this.getReservation(id, client));
        }
        return reservations;
    }
}

export const reservations = new Reservations();