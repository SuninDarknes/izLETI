import pool from '../connect'
import { CapacityError, NotFoundError, RoleError, StateError } from '../errors'
import { Trip, trips } from './trips.model'
import { addons, EventAddon, NewAddon, NewEventAddon } from './addons.model'
import { Pool, PoolClient } from 'pg'
import { User, users } from './users.model'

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
    byDate = "MIN(e.startDateTime)",
    byDuration = "t.durationMinutes"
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
    locationContains? : string,
    minFreeSpots? : number,
    categoryId? : number,
    guideId? : number,
    durationFrom? : number,
    durationTo? : number,
    meetingPoint? : { latitude: number, longitude: number },
    dateFrom? : Date,
    dateTo? : Date,
    priceFrom? : number,
    priceTo? : number,
    tagIds? : number[],
    states? : EventState[]
    //availableLanguage
}
export type MeetingPointOption = {
    value: string,
    label: string
}

export type TripEvents = {
    tripId : number,
    eventIds : number[],
    eventDates : Date[]
}
export type TripEventOption = {
    id : number,
    startDateTime : Date,
    capacity : number,
    guides : {
        eventGuideId : number,
        name : string,
        averageRating : number | null,
        ratingCount : number,
        languages : string[]
    }[]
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

    /**
     * Checks whether an event with the id exists.
    */
    async exists(id : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query<{id: number}>(`
            SELECT id
            FROM events
            WHERE id = $1;
        `, [id]);

        return response.rowCount != 0;
    }

    /**
     * Creates multiple events for a trip, including their available addons and guides.
     * All events are created atomically.
     * @returns Ids of the created events, in the same order as the input.
     * @throws {NotFoundError} If the trip, addon, or guide is not found.
     * @throws {RoleError} If a guide does not have the guide role.
     * @throws {Error} If an event start date and time are in the past.
    */
    async createEvents(
        eventDates : NewEvent[],
        tripId : number,
        availableAddons : NewEventAddon[],
        availableGuideIds : number[],
        newAddon? : { addon : NewAddon, eventAddon : Omit<NewEventAddon, "addonId"> }
    ) : Promise<number[]> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            if (!(await trips.exists(tripId, client))) {
                throw new NotFoundError("Trip", tripId);
            }

            if (eventDates.length === 0) {
                throw new Error("At least one event is required.");
            }
            for (const event of eventDates) {
                if (!Number.isFinite(event.startDateTime.getTime()) || event.startDateTime <= new Date()) {
                    throw new Error("Event start date and time must be in the future.");
                }
                if (!Number.isSafeInteger(event.capacity) || event.capacity <= 0) {
                    throw new Error("Event capacity must be a positive integer.");
                }
                if (!Object.values(EventState).includes(event.state)) {
                    throw new Error(`Unknown event state: ${event.state}`);
                }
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

    /**
     * Creates a single event for a trip, including its available addons and guides.
     * @returns Id of the created event.
     */
    async createEvent(
        event : NewEvent,
        tripId : number,
        availableAddons : NewEventAddon[],
        availableGuideIds : number[]
    ) : Promise<number> {
        const [eventId] = await this.createEvents(
            [event],
            tripId,
            availableAddons,
            availableGuideIds
        );
        return eventId;
    }

    /**
     * Gets an event by id, including its trip, available addons and guides.
     * @throws {NotFoundError} If the event is not found.
    */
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

        let [trip, availableAddons, availableGuides] = [
            await trips.getTrip(response.rows[0].tripid, client, true),
            await addons.getEventAddons(id, client),
            await users.getEventGuides(id, client)
        ];

        return rowToEvent(response.rows[0], trip, availableAddons, availableGuides);
    }

    /**
     * Gets the ids of all events for a trip, ordered by start date and time.
     * @throws {NotFoundError} If the trip is not found.
    */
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

    /**
     * Gets future scheduled events for a trip with their remaining capacity.
     * @throws {NotFoundError} If the trip is not found.
    */
    async getUpcomingTripEvents(tripId : number) : Promise<TripEventOption[]> {
        if (!(await trips.exists(tripId))) {
            throw new NotFoundError("Trip", tripId);
        }

        const response = await pool.query<TripEventOption>(`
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
                )::integer AS capacity,
                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'eventGuideId', eg.id,
                                'name', COALESCE(
                                    NULLIF(TRIM(COALESCE(g.firstName, '') || ' ' || COALESCE(g.lastName, '')), ''),
                                    g.username
                                ),
                                'averageRating', (
                                    SELECT ROUND(AVG(gr.rating), 1)::float
                                    FROM guideRatings gr
                                    JOIN reservations ratedReservation ON ratedReservation.id = gr.reservationId
                                    JOIN eventGuides ratedGuide ON ratedGuide.id = ratedReservation.eventGuideId
                                    WHERE ratedGuide.guideId = g.id
                                    AND gr.active = true
                                ),
                                'ratingCount', (
                                    SELECT COUNT(*)::integer
                                    FROM guideRatings gr
                                    JOIN reservations ratedReservation ON ratedReservation.id = gr.reservationId
                                    JOIN eventGuides ratedGuide ON ratedGuide.id = ratedReservation.eventGuideId
                                    WHERE ratedGuide.guideId = g.id
                                    AND gr.active = true
                                ),
                                'languages', COALESCE(
                                    (
                                        SELECT json_agg(l.name ORDER BY l.name)
                                        FROM guideLanguage gl
                                        JOIN languages l ON l.id = gl.languageId
                                        WHERE gl.userId = g.id
                                        AND l.active = true
                                    ),
                                    '[]'::json
                                )
                            )
                            ORDER BY g.firstName NULLS LAST, g.lastName NULLS LAST, g.username
                        )
                        FROM eventGuides eg
                        JOIN users g ON g.id = eg.guideId
                        WHERE eg.eventId = e.id
                        AND g.active = true
                    ),
                    '[]'::json
                ) AS guides
            FROM events e
            JOIN eventStates es ON es.id = e.stateId
            LEFT JOIN reservations r ON r.eventId = e.id
            LEFT JOIN reservationStates rs ON rs.id = r.stateId
            WHERE e.tripId = $1
            AND LOWER(es.name) = LOWER($2)
            AND e.startDateTime >= CURRENT_TIMESTAMP
            GROUP BY e.id
            ORDER BY e.startDateTime, e.id;
        `, [tripId, EventState.Scheduled]);

        return response.rows;
    }

    /** Returns departure points of active trips with upcoming scheduled events. */
    async getMeetingPoints() : Promise<MeetingPointOption[]> {
        const response = await pool.query<{
            latitude: string,
            longitude: string,
            exampleTrip: string
        }>(`
            SELECT DISTINCT ON (t.meetingPointLatitude, t.meetingPointLongitude)
                t.meetingPointLatitude::text AS latitude,
                t.meetingPointLongitude::text AS longitude,
                t.name AS "exampleTrip"
            FROM trips t
            JOIN events e ON e.tripId = t.id
            JOIN eventStates s ON s.id = e.stateId
            WHERE t.active = true
              AND e.startDateTime >= CURRENT_TIMESTAMP
              AND LOWER(s.name) = 'scheduled'
            ORDER BY t.meetingPointLatitude, t.meetingPointLongitude, t.name;
        `);

        return response.rows.map(row => ({
            value: `${row.latitude},${row.longitude}`,
            label: `${row.exampleTrip} (${row.latitude}, ${row.longitude})`
        }));
    }

    /**
     * Gets events matching the provided filters, grouped by trip and paginated.
     * @throws {Error} If the paging or sorting parameters are invalid.
    */
    async getFilteredEvents(
        filter : EventFilter,
        page : number,
        pageSize : number,
        sort : EventSort = {ordering : EventOrdering.byName, direction : SortDirection.Ascending},
        fetchExtra : boolean = false,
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

            if (filter.locationContains) {
                params.push('%' + filter.locationContains + '%');
                conditions.push(`EXISTS (
                    SELECT 1 FROM tripActivity ta
                    JOIN activities a ON a.id = ta.activityId
                    WHERE ta.tripId = t.id
                      AND a.active = true
                      AND a.locationName ILIKE $${paramIndex++}
                )`);
            }

            if (filter.minFreeSpots !== undefined) {
                params.push(filter.minFreeSpots);
                conditions.push(`e.capacity - COALESCE((
                    SELECT SUM(r.numPeople)
                    FROM reservations r
                    JOIN reservationStates rs ON rs.id = r.stateId
                    WHERE r.eventId = e.id
                      AND LOWER(rs.name) IN ('pending', 'confirmed')
                ), 0) >= $${paramIndex++}`);
            }

            if (filter.categoryId !== undefined) {
                params.push(filter.categoryId);
                conditions.push(`EXISTS (
                    SELECT 1 FROM tripActivity ta
                    JOIN activities a ON a.id = ta.activityId
                    JOIN activityCategories c ON c.id = a.categoryId
                    WHERE ta.tripId = t.id
                      AND a.active = true
                      AND c.active = true
                      AND c.id = $${paramIndex++}
                )`);
            }

            if (filter.guideId !== undefined) {
                params.push(filter.guideId);
                conditions.push(`EXISTS (
                    SELECT 1 FROM eventGuides eg
                    JOIN users g ON g.id = eg.guideId
                    WHERE eg.eventId = e.id
                      AND eg.guideId = $${paramIndex++}
                      AND g.active = true
                )`);
            }

            if (filter.meetingPoint) {
                params.push(filter.meetingPoint.latitude, filter.meetingPoint.longitude);
                conditions.push(`t.meetingPointLatitude = $${paramIndex++}::numeric`);
                conditions.push(`t.meetingPointLongitude = $${paramIndex++}::numeric`);
            }

            if (filter.durationFrom !== undefined) {
                params.push(filter.durationFrom);
                conditions.push(`t.durationMinutes >= $${paramIndex++}`);
            }
            if (filter.durationTo !== undefined) {
                params.push(filter.durationTo);
                conditions.push(`t.durationMinutes <= $${paramIndex++}`);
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

            params.push(pageSize + (fetchExtra ? 1 : 0)); // LIMIT (+1 radi sljedeće stranice)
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
                GROUP BY t.id, t.name, t.basePrice, t.durationMinutes
                ORDER BY ${sort.ordering} ${sort.direction} NULLS LAST, t.id ASC
                LIMIT $${paramIndex++}
                OFFSET $${paramIndex++};
            `, params);

            return response.rows;
    }

    /**
     * Updates an existing event that is not yet completed or cancelled.
     * Hidden stays hidden. For scheduled or full, the actual state is derived from the remaining capacity.
     * Use completeEvent or cancelEvent to complete or cancel an event.
     * @throws {NotFoundError} If the event is not found.
     * @throws {StateError} If the event is already completed or cancelled, or the new state is not allowed.
     * @throws {CapacityError} If the new capacity is lower than the number of reserved places.
    */
    async editEvent(event : EditEvent) : Promise<void> {
        const editableStates = [EventState.Hidden, EventState.Scheduled, EventState.Full];
        if (!editableStates.includes(event.state)) {
            throw new StateError('Event', 'hidden, scheduled ili full', event.state);
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // locks the event, so no reservation can be made or changed while we check the capacity
            await this.lockOpenEvent(event.id, client);

            await client.query(`
                UPDATE events
                SET
                    startDateTime = $2,
                    capacity = $3
                WHERE id = $1;
            `,
            [
                event.id,
                event.startDateTime,
                event.capacity
            ]);

            // new capacity minus pending and confirmed people; if negative, the rollback undoes the update
            const remainingCapacity = await this.getRemainingEventCapacity(event.id, client);
            if (remainingCapacity < 0) {
                throw new CapacityError("Event", event.capacity, event.capacity - remainingCapacity);
            }

            let newState = EventState.Hidden;
            if (event.state !== EventState.Hidden) {
                newState = remainingCapacity === 0 ? EventState.Full : EventState.Scheduled;
            }
            await this.setEventState(event.id, newState, client);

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

    /**
     * Gets the current state of an event.
     * @throws {NotFoundError} If the event is not found.
    */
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

    /**
     * Updates the state of an event.
     * @throws {NotFoundError} If the event is not found.
    */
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

    /** Zakljucava dogadaj i vraca njegovo stanje. Baca ako je vec zavrsen ili otkazan. */
    private async lockOpenEvent(eventId : number, client : PoolClient) : Promise<EventState> {
        let locked = await client.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId]);
        if (!locked.rowCount) {
            throw new NotFoundError('Event', eventId);
        }

        let state = await this.getEventState(eventId, client);
        if (state === EventState.Cancelled || state === EventState.Completed) {
            throw new StateError('Event', 'hidden, scheduled ili full', state);
        }

        return state;
    }

    /**
    * Otkazuje dogadaj i sve njegove rezervacije koje jos drze mjesta.
    * @returns Broj otkazanih rezervacija.
    * @throws {NotFoundError} Ako dogadaj ne postoji.
    * @throws {StateError} Ako je dogadaj vec otkazan ili zavrsen.
    */
    async cancelEvent(eventId : number) : Promise<number> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await this.lockOpenEvent(eventId, client);

            let response = await client.query(`
                UPDATE reservations
                SET stateId = (SELECT id FROM reservationStates WHERE LOWER(name) = 'cancelled')
                WHERE eventId = $1
                AND stateId IN (SELECT id FROM reservationStates WHERE LOWER(name) IN ('pending', 'confirmed'));
            `, [eventId]);

            await this.setEventState(eventId, EventState.Cancelled, client);
            await client.query('COMMIT');

            return response.rowCount ?? 0;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }

    /**
    * Oznacava dogadaj odrzanim. Potvrdene rezervacije postaju zavrsene, a one koje
    * su ostale nepotvrdene odbijaju se jer se vise ne mogu potvrditi.
    * @returns Broj zavrsenih i broj odbijenih rezervacija.
    * @throws {NotFoundError} Ako dogadaj ne postoji.
    * @throws {StateError} Ako je dogadaj vec otkazan ili zavrsen.
    */
    async completeEvent(eventId : number) : Promise<{completed : number, rejected : number}> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await this.lockOpenEvent(eventId, client);

            // checks that the event is in the past
            const started = await client.query(
                'SELECT 1 FROM events WHERE id = $1 AND startDateTime <= CURRENT_TIMESTAMP',
                [eventId]);
            if (!started.rowCount) throw new Error('Event has not started yet');

            let completed = await client.query(`
                UPDATE reservations
                SET stateId = (SELECT id FROM reservationStates WHERE LOWER(name) = 'completed')
                WHERE eventId = $1
                AND stateId = (SELECT id FROM reservationStates WHERE LOWER(name) = 'confirmed');
            `, [eventId]);

            let rejected = await client.query(`
                UPDATE reservations
                SET stateId = (SELECT id FROM reservationStates WHERE LOWER(name) = 'rejected')
                WHERE eventId = $1
                AND stateId = (SELECT id FROM reservationStates WHERE LOWER(name) = 'pending');
            `, [eventId]);

            await this.setEventState(eventId, EventState.Completed, client);
            await client.query('COMMIT');

            return { completed : completed.rowCount ?? 0, rejected : rejected.rowCount ?? 0 };
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }

    /**
     * Gets the remaining capacity of an event, counting pending and confirmed reservations.
     * @throws {NotFoundError} If the event is not found.
    */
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