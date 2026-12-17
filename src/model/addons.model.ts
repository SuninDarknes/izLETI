import { Pool, PoolClient } from 'pg'
import pool from '../connect'
import { CapacityError, NotFoundError } from '../errors'
import { events } from './events.model'
import { Reservation, reservations } from './reservations.model'

export type NewAddon = {
    name : string,
    defaultPrice : number
}

export type Addon = NewAddon & {
    id : number
}

export type EditAddon = Addon;

type AddonRow = {
    id : number,
    name : string,
    defaultprice : string,
    active : boolean
}

export type NewEventAddon = {
    addonId : number,
    description : string,
    price : number,
    capacity : number
}

export type EventAddon = NewEventAddon & {
    id : number,
    name : string,
    remainingCapacity : number
}

type EventAddonRow = {
    id : number,
    addonid : number,
    name : string,
    description : string,
    price : string,
    capacity : number,
    remainingCapacity : number
}

export type NewReservationAddon = {
    eventAddonId : number
    quantity : number,
}

export type ReservationAddon = NewReservationAddon & {
    id : number,
    reservationId : number,
    name : string,
    price : number
}

type ReservationAddonRow = {
    id : number,
    quantity : number,
    eventaddonid : number,
    reservationid : number,
    name : string,
    price : string
}

function rowToAddon(row : AddonRow) : Addon {
    return {
        id : row.id,
        name : row.name,
        defaultPrice : +row.defaultprice,
    }
}

function rowToEventAddon(row : EventAddonRow) : EventAddon {
    return {
        id : row.id,
        addonId : row.addonid,
        name : row.name,
        description : row.description,
        price : +row.price,
        capacity : row.capacity,
        remainingCapacity : row.remainingCapacity
    }
}

function rowToReservationAddon(row : ReservationAddonRow) : ReservationAddon {
    return {
        id : row.id,
        quantity : row.quantity,
        eventAddonId : row.eventaddonid,
        reservationId : row.reservationid,
        name : row.name,
        price : +row.price
    };
}


class Addons {

    // ======================================================================================================================
    // ====================================================ADDONS============================================================
    // ======================================================================================================================


    /**
     * Checks whether an addon with the id exists.
     */
    async exists(id : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query(`
            SELECT id
            FROM addons
            WHERE id = $1
        `,
        [id]);

        return response.rowCount != 0;
    }

    /**
    * Creates a new addon in the database.
    * @returns Id of the created addon.
    */
    async createAddon(addon : NewAddon, client : Pool | PoolClient = pool) : Promise<number> {
        let response =  await client.query<{id : number}>(`
            INSERT INTO addons (name, defaultPrice, active)
            VALUES ($1, $2, true)
            RETURNING id;
        `, 
        [
            addon.name,
            addon.defaultPrice
        ]
        );

        return response.rows[0].id;
    }

    /**
    * Gets an addon from the database by id.
    * @throws {NotFoundError} If the addon is not found or is inactive.
    */
    async getAddon(id : number) : Promise<Addon> {
        let response = await pool.query<AddonRow>(`
            SELECT a.*
            FROM addons a
            WHERE a.id = $1
            AND a.active = true;
        `,
        [id]);

        if (!response.rowCount) {
            throw new NotFoundError('Addon', id);
        }

        return rowToAddon(response.rows[0]);
    }

    async getActiveAddons() : Promise<Addon[]> {
        let response = await pool.query<AddonRow>(`
            SELECT *
            FROM addons
            WHERE active = true
            ORDER BY name, id;
        `);

        return response.rows.map(rowToAddon);
    }

    /**
    * Updates an existing addon by id.
    * @throws {NotFoundError} If no active addon with the specified id exists.
    */
    async editAddon(addon : EditAddon) : Promise<void> {
        let response = await pool.query(`
            UPDATE addons
            SET
                name = $2,
                defaultPrice = $3
            WHERE id = $1
            AND active = true;
        `,
        [
            addon.id,
            addon.name,
            addon.defaultPrice
        ]
        );

        if (!response.rowCount) {
            throw new NotFoundError('Addon', addon.id);
        }
    }

    /**
     * 'Deletes' an existing addon by setting its active column to false.
     * @throws {NotFoundError} If no addon with the specified id exists.
     */
    async deleteAddon(id : number) : Promise<void> {
        let response = await pool.query(`
            UPDATE addons
            SET active = false
            WHERE id = $1
        `,
        [id]);

        if (!response.rowCount) { 
            throw new NotFoundError('Addon', id);
        }
    }

    // ======================================================================================================================
    // ================================================EVENT ADDONS==========================================================
    // ======================================================================================================================

    /**
    * Checks whether an event addon with the id exists for the given event.
    */
    async eventAddonExists(eventAddonId : number, eventId : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query<{id: number}>(`
            SELECT id
            FROM eventAddons
            WHERE id = $1
            AND eventId = $2;
        `, [eventAddonId, eventId]);

        return response.rowCount != 0;
    }

    /**
    * Adds an addon to an event, making it available for reservations.
    * @throws {NotFoundError} If the event or the addon is not found.
    */
    async addEventAddon(eventId : number, addon : NewEventAddon, client : Pool | PoolClient = pool) : Promise<void>{
        if (!(await events.exists(eventId, client))) {
            throw new NotFoundError("Event", eventId);
        }
        if (!(await this.exists(addon.addonId, client))) {
            throw new NotFoundError("Addon", addon.addonId);
        }

        await client.query(`
            INSERT INTO eventAddons (description, price, capacity, eventId, addonId, active)
            VALUES ($1, $2, $3, $4, $5, true)
        `,
        [
            addon.description,
            addon.price,
            addon.capacity,
            eventId,
            addon.addonId
        ]);
    }

    /**
    * Gets all active addons available for a specific event, sorted alphabetically by addon name.
    * @returns Array of active event addons, or an empty array if the event has no active addons.
    * @throws {NotFoundError} If the event is not found.
    */
    async getEventAddons(eventId : number, client : Pool | PoolClient = pool) : Promise<EventAddon[]> {
        if (!(await events.exists(eventId, client))) {
            throw new NotFoundError("Event", eventId);
        }

        let response = await client.query<EventAddonRow>(`
            SELECT
                ea.id,
                ea.addonId,
                a.name,
                ea.description,
                ea.price,
                ea.capacity,
                GREATEST(
                    ea.capacity - COALESCE(
                        SUM(ra.quantity) FILTER (
                            WHERE LOWER(s.name) IN ('pending', 'confirmed')
                        ),
                        0
                    ),
                    0
                )::integer AS "remainingCapacity"
            FROM eventAddons ea
            JOIN addons a ON ea.addonId = a.id
            LEFT JOIN reservationAddon ra ON ra.eventAddonId = ea.id
            LEFT JOIN reservations r ON r.id = ra.reservationId
            LEFT JOIN reservationStates s ON s.id = r.stateId
            WHERE ea.eventId = $1
            AND ea.active = true
            AND a.active = true
            GROUP BY ea.id, a.id
            ORDER BY a.name;
        `, [eventId]);

        return response.rows.map(rowToEventAddon);
    }

    // ======================================================================================================================
    // =============================================RESERVATION ADDONS=======================================================
    // ======================================================================================================================

    /**
    * Checks whether a reservation addon with the id exists for the given reservation.
    */
    async reservationAddonExists(reservationAddonId : number, reservationId : number, client : Pool | PoolClient = pool) : Promise<boolean> {
        let response = await client.query<{id: number}>(`
            SELECT id
            FROM reservationAddon
            WHERE id = $1
            AND reservationId = $2;
        `, [reservationAddonId, reservationId]);

        return response.rowCount != 0;
    }

    /**
    * Adds an event addon to a reservation.
    * @throws {NotFoundError} If the reservation is not found, or the event addon is inactive or doesn't belong to the reservation's event.
    */
    async addReservationAddon(reservationId : number, addon : NewReservationAddon, client : Pool | PoolClient = pool) : Promise<void>{
        if (!Number.isSafeInteger(addon.quantity) || addon.quantity <= 0) {
            throw new RangeError("Event addon quantity must be a positive integer.");
        }
        if (!(await reservations.exists(reservationId, client))) {
            throw new NotFoundError("Reservation", reservationId);
        }

        let eventAddonResponse = await client.query<{numpeople : number}>(`
            SELECT r.numPeople
            FROM reservations r
            JOIN eventAddons ea ON ea.eventId = r.eventId
            JOIN addons a ON a.id = ea.addonId
            WHERE r.id = $1
            AND ea.id = $2
            AND ea.active = true
            AND a.active = true
            FOR UPDATE OF ea;
        `, [reservationId, addon.eventAddonId]);

        if (eventAddonResponse.rows.length === 0) {
            throw new NotFoundError("EventAddon", addon.eventAddonId);
        }

        let existingQuantityResponse = await client.query<{quantity : number}>(`
            SELECT COALESCE(SUM(quantity), 0) AS quantity
            FROM reservationAddon
            WHERE reservationId = $1
            AND eventAddonId = $2;
        `, [reservationId, addon.eventAddonId]);
        const existingQuantity = Number(existingQuantityResponse.rows[0].quantity);
        const remainingPerPerson = eventAddonResponse.rows[0].numpeople - existingQuantity;
        if (addon.quantity > remainingPerPerson) {
            throw new CapacityError("Event addon per-person limit", remainingPerPerson, addon.quantity);
        }

        const remainingCapacity = await this.getRemainingAddonCapacity(addon.eventAddonId, client);
        if (remainingCapacity < addon.quantity) {
            throw new CapacityError("EventAddon", remainingCapacity, addon.quantity);
        }

        await client.query(`
            INSERT INTO reservationAddon (quantity, reservationId, eventAddonId)
            VALUES ($1, $2, $3);
        `,
        [
            addon.quantity,
            reservationId,
            addon.eventAddonId
        ]);
    }

    /**
    * Gets all addons chosen in a reservation, sorted alphabetically by addon name.
    * @returns Array of reservation addons, or an empty array if none were chosen.
    * @throws {NotFoundError} If the reservation is not found.
    */
    async getReservationAddons(reservationId : number, client : Pool | PoolClient = pool) : Promise<ReservationAddon[]> {
        if (!(await reservations.exists(reservationId, client))) {
            throw new NotFoundError("Reservation", reservationId);
        }

        let response = await client.query<ReservationAddonRow>(`
            SELECT
                ra.id,
                ra.quantity,
                ea.id AS eventAddonId,
                ra.reservationId,
                a.name,
                ea.price
            FROM reservationAddon ra
            JOIN eventAddons ea ON ra.eventAddonId = ea.id
            JOIN addons a ON ea.addonId = a.id
            WHERE ra.reservationId = $1
            ORDER BY a.name, ea.id;
        `, [reservationId]);

        return response.rows.map(rowToReservationAddon);
    }

    /**
    * Removes all addons from a reservation.
    * @throws {NotFoundError} If the reservation is not found.
    */
    async deleteReservationAddons(reservationId : number, client : Pool | PoolClient = pool) : Promise<void> {
        if (!(await reservations.exists(reservationId, client))) {
            throw new NotFoundError("Reservation", reservationId);
        }

        await client.query(`
           DELETE FROM reservationAddon ra
           WHERE ra.reservationId = $1
        `, [reservationId]);
    }

    /**
    * Gets how many units of an event addon are still available, counting only pending and confirmed reservations.
    * @throws {NotFoundError} If the event addon is not found.
    */
    async getRemainingAddonCapacity(eventAddonId : number, client : Pool | PoolClient = pool) : Promise<number> {
        let response = await client.query<{reserved : number, capacity : number}>(`
            SELECT 
                COALESCE(
                    SUM(ra.quantity) FILTER (WHERE LOWER(s.name) IN ('pending', 'confirmed')),
                    0
                ) AS reserved,
                ea.capacity AS capacity
            FROM eventAddons ea
            LEFT JOIN reservationAddon ra ON ra.eventAddonId = ea.id
            LEFT JOIN reservations r ON r.id = ra.reservationId
            LEFT JOIN reservationStates s ON s.id = r.stateId
            WHERE ea.id = $1
            GROUP BY ea.id;
        `, [eventAddonId]);

        if (response.rows.length === 0) {
            throw new NotFoundError("EventAddon", eventAddonId);
        }

        let { capacity, reserved } = response.rows[0];

        return capacity - reserved;
    }
}

export const addons = new Addons();