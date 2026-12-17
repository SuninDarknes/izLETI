import pool from '../connect'
import { NotFoundError, RoleError } from '../errors'
import { Trip, trips } from './trips.model'
import { addons, EventAddon, NewAddon, NewEventAddon } from './addons.model'
import { Pool, PoolClient } from 'pg'
import { Role, User, users } from './users.model'

export enum EventState {
    Hidden = "hidden",
    Scheduled = "scheduled",
    Full = "full",
    Cancelled = "cancelled",
    Completed = "completed"
}

export enum EventOrdering {
    byName = "t.name",
    byPrice = "t.basePrice",
    byDate = "MIN(e.startDateTime)"
    // byRating = ""
}

export enum SortDirection {
    Ascending = "ASC",
    Descending = "DESC"
}

export type EventSort = {
    ordering : EventOrdering,
    direction : SortDirection
}

export type NewEvent = {
    startDateTime : Date,
    capacity : number,
    state : EventState
}

export type EditEvent = NewEvent & {
    id : number
};

export type Event = EditEvent & {
    trip : Trip,
    availableAddons : EventAddon[],
    availableGuides : User[]
}

type EventRow = {
    id : number,
    startdatetime : Date,
    capacity : number,
    state : string,
    tripid : number
}

export type EventFilter = {
    nameContains? : string,
    dateFrom? : Date,
    dateTo? : Date,
    priceFrom? : number,
    priceTo? : number,
    //location,
    tagIds? : number[],
    //minFreeSpots,
    states? : EventState[]
    //availableLanguage
}
export type TripEvents = {
    tripId : number,
    eventIds : number[],
    eventDates : Date[]
}
export type TripEventOption = {
    id : number,
    startDateTime : Date,
    capacity : number
}

function rowToEvent(row : EventRow, trip : Trip, availableAddons : EventAddon[], availableGuides : User[]) : Event {
    return {
        id : row.id,
        startDateTime : row.startdatetime,
        capacity : row.capacity,
        state : row.state as EventState,
        trip : trip,
        availableAddons : availableAddons,
        availableGuides : availableGuides
    }
}

class Events {

    // ======================================================================================================================
    // ===================================================EVENTS=============================================================
    // ======================================================================================================================

    async exists(id : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query<{id: number}>(`
            SELECT id
            FROM events
            WHERE id = $1;
        `, [id]);

        return response.rowCount != 0;
    }

    async createEvent(
        event : NewEvent,
        tripId : number,
        availableAddons : NewEventAddon[],
        availableGuideIds : number[],
        newAddon? : { addon : NewAddon, eventAddon : Omit<NewEventAddon, 'addonId'> }
    ) : Promise<number> {
        const [eventId] = await this.createEvents(
            [event],
            tripId,
            availableAddons,
            availableGuideIds,
            newAddon
        );
        return eventId;
    }

    async createEvents(
        eventDates : NewEvent[],
        tripId : number,
        availableAddons : NewEventAddon[],
        availableGuideIds : number[],
        newAddon? : { addon : NewAddon, eventAddon : Omit<NewEventAddon, 'addonId'> }
    ) : Promise<number[]> {
        const dateTimes = eventDates.map(event => event.startDateTime.getTime());
        if (
            eventDates.length === 0 ||
            dateTimes.some(dateTime => !Number.isFinite(dateTime) || dateTime <= Date.now()) ||
            new Set(dateTimes).size !== dateTimes.length
        ) {
            throw new Error("Events must have unique future start times.");
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            if (!(await trips.exists(tripId, client))) {
                throw new NotFoundError("Trip", tripId);
            }
            const newAddonId = newAddon
                ? await addons.createAddon(newAddon.addon, client)
                : undefined;
            const eventIds: number[] = [];

            for (const event of eventDates) {
                const response = await client.query<{id : number}>(`
                    INSERT INTO events (startDateTime, capacity, tripId, stateId)
                    VALUES ($1, $2, $3, (SELECT id FROM eventStates WHERE LOWER(name) = LOWER($4)))
                    RETURNING id;
                `,
                [
                    event.startDateTime,
                    event.capacity,
                    tripId,
                    event.state
                ]);
                const eventId = response.rows[0].id;
                eventIds.push(eventId);

                if (newAddon && newAddonId !== undefined) {
                    await addons.addEventAddon(
                        eventId,
                        { ...newAddon.eventAddon, addonId: newAddonId },
                        client
                    );
                }

                for (const addon of availableAddons) {
                    await addons.addEventAddon(eventId, addon, client);
                }

                for (const guideId of availableGuideIds) {
                    await users.addEventGuide(eventId, guideId, client);
                }
            }

            await client.query('COMMIT');

            return eventIds;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }

    async getEvent(id : number, client : Pool | PoolClient = pool) : Promise<Event> {
        let response = await client.query<EventRow>(`
            SELECT e.id, e.startDateTime, e.capacity, LOWER(s.name) AS state, e.tripId
            FROM events e
            JOIN eventStates s ON s.id = e.stateId
            WHERE e.id = $1
        `,
        [
            id
        ]);

        if (!response.rowCount) {
            throw new NotFoundError("Event", id);
        }

        let [trip, availableAddons, availableGuides] = await Promise.all([
            trips.getTrip(response.rows[0].tripid, client),
            addons.getEventAddons(id, client),
            users.getEventGuides(id, client)
        ]);

        return rowToEvent(response.rows[0], trip, availableAddons, availableGuides);
    }

    async getTripEvents(tripId : number) : Promise<number[]> {
        if (!(await trips.exists(tripId))) {
            throw new NotFoundError("Trip", tripId);
        }

        let response = await pool.query<{id : number}>(`
            SELECT id
            FROM events
            WHERE tripId = $1
            ORDER BY startDateTime;
        `,
        [
            tripId
        ]);

        return response.rows.map(row => row.id);
    }

    async getUpcomingTripEvents(tripId : number) : Promise<TripEventOption[]> {
        if (!(await trips.exists(tripId))) {
            throw new NotFoundError("Trip", tripId);
        }

        let response = await pool.query<TripEventOption>(`
            SELECT
                e.id,
                e.startDateTime AS "startDateTime",
                GREATEST(
                    e.capacity - COALESCE(
                        SUM(r.numPeople) FILTER (
                            WHERE LOWER(rs.name) IN ('pending', 'confirmed')
                        ),
                        0
                    ),
                    0
                )::integer AS capacity
            FROM events e
            JOIN eventStates s ON s.id = e.stateId
            LEFT JOIN reservations r ON r.eventId = e.id
            LEFT JOIN reservationStates rs ON rs.id = r.stateId
            WHERE e.tripId = $1
            AND LOWER(s.name) = LOWER($2)
            AND e.startDateTime >= CURRENT_TIMESTAMP
            GROUP BY e.id
            ORDER BY e.startDateTime, e.id;
        `, [tripId, EventState.Scheduled]);

        return response.rows;
    }

    async getFilteredEvents(
        filter : EventFilter,
        page : number,
        pageSize : number,
        sort : EventSort = {ordering : EventOrdering.byName, direction : SortDirection.Ascending},
    ) : Promise<TripEvents[]> {

            if (page <= 0 || pageSize <= 0 || 1000 < pageSize) {
                throw new Error('Invalid paging parameters');
            }

            if (!Object.values(EventOrdering).includes(sort.ordering) ||
                !Object.values(SortDirection).includes(sort.direction)) {
                throw new Error('Invalid sort parameters');
            }

            let params : any[] = [];
            let paramIndex = 1;
            let conditions : string[] = [];

            conditions.push("t.active = true");

            if (filter.nameContains) {
                params.push("%" + filter.nameContains + "%");
                conditions.push(`t.name ILIKE $${paramIndex++}`);
            }

            if (filter.dateFrom) {
                params.push(filter.dateFrom);
                conditions.push(`e.startDateTime >= $${paramIndex++}`);
            }
            if (filter.dateTo) {
                params.push(filter.dateTo);
                conditions.push(`e.startDateTime <= $${paramIndex++}`);
            }

            if (filter.priceFrom !== undefined) {
                params.push(filter.priceFrom);
                conditions.push(`t.basePrice >= $${paramIndex++}`);
            }
            if (filter.priceTo !== undefined) {
                params.push(filter.priceTo);
                conditions.push(`t.basePrice <= $${paramIndex++}`);
            }

            if (filter.tagIds && filter.tagIds.length > 0) {
                params.push(filter.tagIds);
                conditions.push(`
                    EXISTS (
                        SELECT 1
                        FROM tripTag tt
                        JOIN tripTags tg ON tg.id = tt.tagId
                        WHERE tt.tripId = t.id
                        AND tg.active = true
                        AND tg.id = ANY($${paramIndex++}::integer[])
                    )    
                `);
            }

            if (filter.states && filter.states.length > 0) {
                params.push(filter.states.map(state => (state as string).toLowerCase()));
                conditions.push(`LOWER(s.name) = ANY($${paramIndex++}::varchar[])`)

                conditions.push(`(LOWER(s.name) <> 'scheduled' OR e.startDateTime >= CURRENT_TIMESTAMP)`);
            }

            params.push(pageSize); // LIMIT
            params.push((page - 1) * pageSize); // OFFSET

            let response = await pool.query<TripEvents>(`
                SELECT
                t.id AS "tripId",
                array_agg(e.id ORDER BY e.startDateTime, e.id) AS "eventIds",
                array_agg(e.startDateTime ORDER BY e.startDateTime, e.id) AS "eventDates"
                FROM events e
                JOIN trips t ON t.id = e.tripId
                JOIN eventStates s ON s.id = e.stateId
                WHERE ${conditions.join(' AND ')}
                GROUP BY t.id, t.name, t.basePrice
                ORDER BY ${sort.ordering} ${sort.direction}, t.id ASC
                LIMIT $${paramIndex++}
                OFFSET $${paramIndex++};
            `, params);

            return response.rows;
    }

    async editEvent(event : EditEvent) : Promise<void> {
        let response = await pool.query(`
            UPDATE events
            SET
                startDateTime = $2,
                capacity = $3,
                stateId = (SELECT id FROM eventStates where LOWER(name) = LOWER($4))
            WHERE id = $1;
        `,
        [
            event.id,
            event.startDateTime,
            event.capacity,
            event.state as string
        ]);

        if (!response.rowCount) {
            throw new NotFoundError('Event', event.id);
        }
    }

    async getEventState(eventId : number, client : Pool | PoolClient = pool) : Promise<EventState> {
        let response = await client.query<{state : string}>(
            `SELECT LOWER(s.name) state
            FROM events e
            JOIN eventStates s ON e.stateId = s.id
            WHERE e.id = $1`,
            [eventId]
        );

        if (response.rowCount === 0) {
            throw new NotFoundError("Event", eventId);
        }

        return response.rows[0].state as EventState;
    }

    async setEventState(eventId : number, state : EventState, client : Pool | PoolClient = pool) : Promise<void> {
        let response = await client.query(`
            UPDATE events
            SET
                stateId = (SELECT id FROM eventStates where LOWER(name) = LOWER($2))
            WHERE id = $1;
        `,
        [
            eventId,
            state as string
        ]);

        if (!response.rowCount) {
            throw new NotFoundError('Event', eventId);
        }
    }

    async getRemainingEventCapacity(eventId : number, client : Pool | PoolClient = pool) : Promise<number> {
        let response = await client.query<{reserved : number, capacity : number}>(`
            SELECT 
                COALESCE(
                    SUM(r.numPeople) FILTER (WHERE LOWER(s.name) IN ('pending', 'confirmed')),
                    0
                ) AS reserved,
                e.capacity AS capacity
            FROM events e
            LEFT JOIN reservations r ON r.eventId = e.id
            LEFT JOIN reservationStates s ON s.id = r.stateId
            WHERE e.id = $1
            GROUP BY e.id;
        `, [eventId]);

        if (response.rows.length === 0) {
            throw new NotFoundError("Event", eventId);
        }

        let { capacity, reserved } = response.rows[0];

        return capacity - reserved;
    }
}

export const events = new Events();