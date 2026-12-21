import pool from '../connect'

const PAID_STATES = ['confirmed', 'completed'];

const OCCUPYING_STATES = ['pending', 'confirmed', 'completed'];

export type DateRange = {
    from? : Date,
    to? : Date
}

export type Grouping = 'day' | 'week' | 'month' | 'year';

export type ReservationCountBucket = {
    periodStart : string,
    reservations : number,
    people : number
}

export type ReservationCount = {
    reservations : number,
    people : number,
    buckets? : ReservationCountBucket[]
}

export type RevenueBucket = {
    periodStart : string,
    base : number,
    addons : number,
    total : number
}

export type Revenue = {
    base : number,
    addons : number,
    total : number,
    buckets? : RevenueBucket[]
}

export type EventOccupancy = {
    eventId : number,
    tripId : number,
    tripName : string,
    startDateTime : Date,
    capacity : number,
    reserved : number,
    occupancyPercent : number
}

export type TopTrip = {
    tripId : number,
    name : string,
    reservations : number,
    people : number,
    revenue : number
}

export type TopActivity = {
    activityId : number,
    name : string,
    categoryName : string,
    reservations : number,
    people : number
}

export type TopCategory = {
    categoryId : number,
    name : string,
    reservations : number,
    people : number
}

export type TopAddon = {
    addonId : number,
    name : string,
    quantity : number,
    revenue : number
}

export type RatedTrip = {
    tripId : number,
    name : string,
    averageRating : number,
    ratingCount : number
}

export type RatedGuide = {
    guideId : number,
    name : string,
    averageRating : number,
    ratingCount : number
}

export type AverageRatings = {
    trip : number | null,
    tripCount : number,
    guide : number | null,
    guideCount : number
}

export type ReservationExportRow = {
    reservationId : number,
    createdAt : Date,
    eventStart : Date,
    tripName : string,
    userEmail : string,
    userName : string,
    guideName : string,
    state : string,
    numPeople : number,
    baseAmount : number,
    addonAmount : number,
    totalAmount : number,
    addons : string
}

export type ExportOptions = {
    dateBasis? : 'event' | 'created',
    states? : string[]
}

export type Statistics = {
    range : DateRange,
    reservationCount : ReservationCount,
    revenue : Revenue,
    occupancy : EventOccupancy[],
    averageOccupancyPercent : number | null,
    topTrips : TopTrip[],
    topActivities : TopActivity[],
    topCategories : TopCategory[],
    topAddons : TopAddon[],
    averageRatings : AverageRatings,
    bestRatedTrips : RatedTrip[],
    worstRatedTrips : RatedTrip[],
    bestRatedGuides : RatedGuide[],
    worstRatedGuides : RatedGuide[]
}

function num(value : unknown) : number {
    return value === null || value === undefined ? 0 : Number(value);
}

/**
 * Gornja granica zadana samom ponoci znaci "zakljucno s tim danom", inace bi
 * cijeli zadnji dan ispao iz rezultata. Obradena su oba nacina na koji ruta
 * moze parsirati datum: new Date("2026-10-10") daje ponoc po UTC-u, a
 * new Date("2026-10-10T00:00:00") lokalnu ponoc.
 */
function endOfDayIfMidnight(date : Date) : Date {
    let copy = new Date(date.getTime());

    if (copy.getHours() === 0 && copy.getMinutes() === 0
        && copy.getSeconds() === 0 && copy.getMilliseconds() === 0) {
        copy.setHours(23, 59, 59, 999);
        return copy;
    }
    if (copy.getUTCHours() === 0 && copy.getUTCMinutes() === 0
        && copy.getUTCSeconds() === 0 && copy.getUTCMilliseconds() === 0) {
        copy.setUTCHours(23, 59, 59, 999);
        return copy;
    }
    return copy;
}

function bounds(range : DateRange) : [Date | null, Date | null] {
    return [range.from ?? null, range.to ? endOfDayIfMidnight(range.to) : null];
}

const GROUPINGS : Grouping[] = ['day', 'week', 'month', 'year'];

function checkGrouping(value : Grouping) : Grouping {
    if (!GROUPINGS.includes(value)) {
        throw new Error(`Nepoznato grupiranje: ${value}. Dopusteno: ${GROUPINGS.join(', ')}`);
    }
    return value;
}

function pad(value : number) : string {
    return String(value).padStart(2, '0');
}

/**
 * Datum u lokalnoj vremenskoj zoni; toISOString() bi pomaknuo dan unazad.
 *
 * getMonth() vraca 0-11 (sijecanj je 0), pa mu treba +1 za ispis.
 * getDate() vraca 1-31 i vec je tocan, zato on nema +1.
 * Ne mijesati s getDay(), koji vraca dan u tjednu (0-6).
 */
function formatDate(date : Date) : string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Datum u lokalnoj vremenskoj zoni; toISOString() bi pomaknuo dan unazad. */
function formatDateTime(date : Date) : string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
         + ` ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function csvCell(value : unknown, delimiter : string) : string {
    let text = value === null || value === undefined ? '' : String(value);
    if (text.includes(delimiter) || text.includes('"') || /[\r\n]/.test(text)) {
        return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
}

/** CSV po RFC 4180, s BOM-om jer Excel bez njega krivo cita dijakritike. */
function toCsv(header : string[], rows : unknown[][], delimiter : string) : string {
    let lines = [header, ...rows].map(row => row.map(cell => csvCell(cell, delimiter)).join(delimiter));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

class Statistic {

    /**
     * Broj rezervacija i zbroj osoba po rezervacijama, po datumu dogadaja.
     * Otkazane i odbijene rezervacije se ne broje.
     */
    async getReservationCount(range : DateRange = {}, groupBy? : Grouping) : Promise<ReservationCount> {
        let [from, to] = bounds(range);

        if (!groupBy) {
            let response = await pool.query<{reservations : string, people : string}>(`
                SELECT
                    COUNT(*) AS reservations,
                    COALESCE(SUM(numPeople), 0) AS people
                FROM ReservationTotals
                WHERE LOWER(reservationState) = ANY($3::varchar[])
                  AND ($1::timestamp IS NULL OR eventStart >= $1)
                  AND ($2::timestamp IS NULL OR eventStart <= $2);
            `, [from, to, OCCUPYING_STATES]);

            return {
                reservations : num(response.rows[0].reservations),
                people : num(response.rows[0].people)
            };
        }

        let response = await pool.query<{periodstart : Date, reservations : string, people : string}>(`
            SELECT
                DATE_TRUNC($4, eventStart) AS periodStart,
                COUNT(*) AS reservations,
                COALESCE(SUM(numPeople), 0) AS people
            FROM ReservationTotals
            WHERE LOWER(reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR eventStart >= $1)
              AND ($2::timestamp IS NULL OR eventStart <= $2)
            GROUP BY 1
            ORDER BY 1;
        `, [from, to, OCCUPYING_STATES, checkGrouping(groupBy)]);

        let buckets = response.rows.map(row => ({
            periodStart : formatDate(row.periodstart),
            reservations : num(row.reservations),
            people : num(row.people)
        }));

        return {
            reservations : buckets.reduce((sum, bucket) => sum + bucket.reservations, 0),
            people : buckets.reduce((sum, bucket) => sum + bucket.people, 0),
            buckets
        };
    }

    /**
     * Ostvareni prihod, po datumu dogadaja, razdvojen na osnovnu cijenu i dodatne usluge.
     */
    async getRevenue(range : DateRange = {}, groupBy? : Grouping) : Promise<Revenue> {
        let [from, to] = bounds(range);

        if (!groupBy) {
            let response = await pool.query<{base : string, addons : string, total : string}>(`
                SELECT
                    COALESCE(SUM(baseAmount), 0) AS base,
                    COALESCE(SUM(addonAmount), 0) AS addons,
                    COALESCE(SUM(totalAmount), 0) AS total
                FROM ReservationTotals
                WHERE LOWER(reservationState) = ANY($3::varchar[])
                  AND ($1::timestamp IS NULL OR eventStart >= $1)
                  AND ($2::timestamp IS NULL OR eventStart <= $2);
            `, [from, to, PAID_STATES]);

            let row = response.rows[0];
            return {
                base : num(row.base),
                addons : num(row.addons),
                total : num(row.total)
            };
        }

        let response = await pool.query<{
            periodstart : Date, base : string, addons : string, total : string
        }>(`
            SELECT
                DATE_TRUNC($4, eventStart) AS periodStart,
                COALESCE(SUM(baseAmount), 0) AS base,
                COALESCE(SUM(addonAmount), 0) AS addons,
                COALESCE(SUM(totalAmount), 0) AS total
            FROM ReservationTotals
            WHERE LOWER(reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR eventStart >= $1)
              AND ($2::timestamp IS NULL OR eventStart <= $2)
            GROUP BY 1
            ORDER BY 1;
        `, [from, to, PAID_STATES, checkGrouping(groupBy)]);

        let buckets = response.rows.map(row => ({
            periodStart : formatDate(row.periodstart),
            base : num(row.base),
            addons : num(row.addons),
            total : num(row.total)
        }));

        return {
            base : buckets.reduce((sum, bucket) => sum + bucket.base, 0),
            addons : buckets.reduce((sum, bucket) => sum + bucket.addons, 0),
            total : buckets.reduce((sum, bucket) => sum + bucket.total, 0),
            buckets
        };
    }

    /**
     * Popunjenost pojedinih dogadaja, po datumu dogadaja.
     * Ukljucuje i dogadaje bez rezervacija. Otkazani i skriveni se izostavljaju.
     */
    async getEventOccupancy(range : DateRange = {}) : Promise<EventOccupancy[]> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            eventid : number, tripid : number, tripname : string,
            startdatetime : Date, capacity : number, reserved : string, percent : string
        }>(`
            SELECT
                e.id AS eventId,
                t.id AS tripId,
                t.name AS tripName,
                e.startDateTime AS startDateTime,
                e.capacity AS capacity,
                COALESCE(SUM(rt.numPeople), 0) AS reserved,
                ROUND(
                    100.0 * COALESCE(SUM(rt.numPeople), 0) / NULLIF(e.capacity, 0),
                    1
                ) AS percent
            FROM events e
            JOIN trips t ON t.id = e.tripId
            JOIN eventStates es ON es.id = e.stateId
            LEFT JOIN ReservationTotals rt
                   ON rt.eventId = e.id
                  AND LOWER(rt.reservationState) = ANY($3::varchar[])
            WHERE LOWER(es.name) NOT IN ('cancelled', 'hidden')
              AND ($1::timestamp IS NULL OR e.startDateTime >= $1)
              AND ($2::timestamp IS NULL OR e.startDateTime <= $2)
            GROUP BY e.id, t.id, t.name, e.startDateTime, e.capacity
            ORDER BY e.startDateTime;
        `, [from, to, OCCUPYING_STATES]);

        return response.rows.map(row => ({
            eventId : row.eventid,
            tripId : row.tripid,
            tripName : row.tripname,
            startDateTime : row.startdatetime,
            capacity : row.capacity,
            reserved : num(row.reserved),
            occupancyPercent : num(row.percent)
        }));
    }

    /**
     * Najtrazeniji izleti, po datumu dogadaja.
     */
    async getTopTrips(range : DateRange = {}, limit : number = 10) : Promise<TopTrip[]> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            tripid : number, name : string, reservations : string, people : string, revenue : string
        }>(`
            SELECT
                t.id AS tripId,
                t.name AS name,
                COUNT(*) AS reservations,
                COALESCE(SUM(rt.numPeople), 0) AS people,
                COALESCE(SUM(rt.totalAmount), 0) AS revenue
            FROM ReservationTotals rt
            JOIN trips t ON t.id = rt.tripId
            WHERE LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            GROUP BY t.id, t.name
            ORDER BY people DESC, t.name
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            tripId : row.tripid,
            name : row.name,
            reservations : num(row.reservations),
            people : num(row.people),
            revenue : num(row.revenue)
        }));
    }

    /**
     * Najtrazenije aktivnosti, po datumu dogadaja.
     * Aktivnost se broji za svaku rezervaciju izleta u kojem se nalazi.
     */
    async getTopActivities(range : DateRange = {}, limit : number = 10) : Promise<TopActivity[]> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            activityid : number, name : string, categoryname : string,
            reservations : string, people : string
        }>(`
            SELECT
                a.id AS activityId,
                a.name AS name,
                c.name AS categoryName,
                COUNT(*) AS reservations,
                COALESCE(SUM(rt.numPeople), 0) AS people
            FROM ReservationTotals rt
            JOIN tripActivity ta ON ta.tripId = rt.tripId
            JOIN activities a ON a.id = ta.activityId
            JOIN activityCategories c ON c.id = a.categoryId
            WHERE a.active = true
              AND LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            GROUP BY a.id, a.name, c.name
            ORDER BY people DESC, a.name
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            activityId : row.activityid,
            name : row.name,
            categoryName : row.categoryname,
            reservations : num(row.reservations),
            people : num(row.people)
        }));
    }

    /**
     * Najtrazenije kategorije aktivnosti, po datumu dogadaja.
     * Unutarnji upit svodi podatke na jedan redak po paru (rezervacija, kategorija)
     * jer izlet moze imati vise aktivnosti iste kategorije.
     */
    async getTopCategories(range : DateRange = {}, limit : number = 10) : Promise<TopCategory[]> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            categoryid : number, name : string, reservations : string, people : string
        }>(`
            SELECT
                x.categoryId AS categoryId,
                x.name AS name,
                COUNT(*) AS reservations,
                COALESCE(SUM(x.numPeople), 0) AS people
            FROM (
                SELECT DISTINCT
                    rt.reservationId,
                    c.id AS categoryId,
                    c.name AS name,
                    rt.numPeople
                FROM ReservationTotals rt
                JOIN tripActivity ta ON ta.tripId = rt.tripId
                JOIN activities a ON a.id = ta.activityId
                JOIN activityCategories c ON c.id = a.categoryId
                WHERE a.active = true
                  AND LOWER(rt.reservationState) = ANY($3::varchar[])
                  AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
                  AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            ) x
            GROUP BY x.categoryId, x.name
            ORDER BY people DESC, x.name
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            categoryId : row.categoryid,
            name : row.name,
            reservations : num(row.reservations),
            people : num(row.people)
        }));
    }

    /**
     * Najtrazenije dodatne usluge, po datumu dogadaja.
     */
    async getTopAddons(range : DateRange = {}, limit : number = 10) : Promise<TopAddon[]> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            addonid : number, name : string, quantity : string, revenue : string
        }>(`
            SELECT
                ad.id AS addonId,
                ad.name AS name,
                COALESCE(SUM(ra.quantity), 0) AS quantity,
                COALESCE(SUM(ea.price * ra.quantity), 0) AS revenue
            FROM reservationAddon ra
            JOIN eventAddons ea ON ea.id = ra.eventAddonId
            JOIN addons ad ON ad.id = ea.addonId
            JOIN ReservationTotals rt ON rt.reservationId = ra.reservationId
            WHERE LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            GROUP BY ad.id, ad.name
            ORDER BY quantity DESC, ad.name
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            addonId : row.addonid,
            name : row.name,
            quantity : num(row.quantity),
            revenue : num(row.revenue)
        }));
    }

    /**
     * Prosjecna ocjena izleta i vodica, po datumu dogadaja.
     * Vraca null kada u razdoblju nema nijedne ocjene.
     */
    async getAverageRatings(range : DateRange = {}) : Promise<AverageRatings> {
        let [from, to] = bounds(range);

        let response = await pool.query<{
            tripavg : string | null, tripcount : string,
            guideavg : string | null, guidecount : string
        }>(`
            SELECT
                ROUND(AVG(tr.rating), 2) AS tripAvg,
                COUNT(tr.id) AS tripCount,
                ROUND(AVG(gr.rating), 2) AS guideAvg,
                COUNT(gr.id) AS guideCount
            FROM ReservationTotals rt
            LEFT JOIN tripRatings tr ON tr.reservationId = rt.reservationId AND tr.active = true
            LEFT JOIN guideRatings gr ON gr.reservationId = rt.reservationId AND gr.active = true
            WHERE LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2);
        `, [from, to, PAID_STATES]);

        let row = response.rows[0];
        return {
            trip : row.tripavg === null ? null : Number(row.tripavg),
            tripCount : num(row.tripcount),
            guide : row.guideavg === null ? null : Number(row.guideavg),
            guideCount : num(row.guidecount)
        };
    }

    /**
     * Rangiranje izleta prema prosjeku aktivnih ocjena, po datumu događaja.
     * Računaju se samo potvrđene i završene rezervacije.
     * Izleti bez ocjena ne pojavljuju se u rang-listama.
     */
    async getRatedTrips(
        range : DateRange = {},
        order : 'best' | 'worst' = 'best',
        limit : number = 5
    ) : Promise<RatedTrip[]> {
        let [from, to] = bounds(range);
        const direction = order === 'worst' ? 'ASC' : 'DESC';

        let response = await pool.query<{
            tripid : number, name : string, averagerating : string, ratingcount : string
        }>(`
            SELECT
                t.id AS tripId,
                t.name AS name,
                ROUND(AVG(tr.rating), 2) AS averageRating,
                COUNT(tr.id) AS ratingCount
            FROM tripRatings tr
            JOIN ReservationTotals rt ON rt.reservationId = tr.reservationId
            JOIN trips t ON t.id = rt.tripId
            WHERE tr.active = true
              AND LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            GROUP BY t.id, t.name
            ORDER BY AVG(tr.rating) ${direction}, COUNT(tr.id) DESC, t.name, t.id
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            tripId : row.tripid,
            name : row.name,
            averageRating : num(row.averagerating),
            ratingCount : num(row.ratingcount)
        }));
    }

    /**
     * Rangiranje vodiča prema prosjeku njihovih aktivnih ocjena.
     * Vodič je povezan s rezervacijom preko EventGuides, ne preko izleta.
     */
    async getRatedGuides(
        range : DateRange = {},
        order : 'best' | 'worst' = 'best',
        limit : number = 5
    ) : Promise<RatedGuide[]> {
        let [from, to] = bounds(range);
        const direction = order === 'worst' ? 'ASC' : 'DESC';

        let response = await pool.query<{
            guideid : number, name : string, averagerating : string, ratingcount : string
        }>(`
            SELECT
                u.id AS guideId,
                COALESCE(NULLIF(TRIM(COALESCE(u.firstname, '') || ' ' || COALESCE(u.lastname, '')), ''), u.username) AS name,
                ROUND(AVG(gr.rating), 2) AS averageRating,
                COUNT(gr.id) AS ratingCount
            FROM guideRatings gr
            JOIN ReservationTotals rt ON rt.reservationId = gr.reservationId
            JOIN reservations r ON r.id = gr.reservationId
            JOIN eventGuides eg ON eg.id = r.eventGuideId
            JOIN users u ON u.id = eg.guideId
            WHERE gr.active = true
              AND LOWER(rt.reservationState) = ANY($3::varchar[])
              AND ($1::timestamp IS NULL OR rt.eventStart >= $1)
              AND ($2::timestamp IS NULL OR rt.eventStart <= $2)
            GROUP BY u.id, u.firstname, u.lastname, u.username
            ORDER BY AVG(gr.rating) ${direction}, COUNT(gr.id) DESC, name, u.id
            LIMIT $4;
        `, [from, to, PAID_STATES, limit]);

        return response.rows.map(row => ({
            guideId : row.guideid,
            name : row.name,
            averageRating : num(row.averagerating),
            ratingCount : num(row.ratingcount)
        }));
    }

    /**
     * Svi statisticki podaci za razdoblje u jednom pozivu, upiti se izvode istovremeno.
     */
    async getStatistics(
        range : DateRange = {},
        limit : number = 10,
        groupBy? : Grouping) : Promise<Statistics> {

        let [
            reservationCount, revenue, occupancy,
            topTrips, topActivities, topCategories, topAddons, averageRatings,
            bestRatedTrips, worstRatedTrips, bestRatedGuides, worstRatedGuides
        ] = await Promise.all([
            this.getReservationCount(range, groupBy),
            this.getRevenue(range, groupBy),
            this.getEventOccupancy(range),
            this.getTopTrips(range, limit),
            this.getTopActivities(range, limit),
            this.getTopCategories(range, limit),
            this.getTopAddons(range, limit),
            this.getAverageRatings(range),
            this.getRatedTrips(range, 'best', limit),
            this.getRatedTrips(range, 'worst', limit),
            this.getRatedGuides(range, 'best', limit),
            this.getRatedGuides(range, 'worst', limit)
        ]);

        let withCapacity = occupancy.filter(event => event.capacity > 0);
        let averageOccupancyPercent = withCapacity.length === 0
            ? null
            : Math.round(
                withCapacity.reduce((sum, event) => sum + event.occupancyPercent, 0)
                / withCapacity.length * 10
              ) / 10;

        return {
            range,
            reservationCount,
            revenue,
            occupancy,
            averageOccupancyPercent,
            topTrips,
            topActivities,
            topCategories,
            topAddons,
            averageRatings,
            bestRatedTrips,
            worstRatedTrips,
            bestRatedGuides,
            worstRatedGuides
        };
    }

    /**
     * Rezervacije za izvoz, jedan redak po rezervaciji.
     * Za razliku od ostalih funkcija ukljucuje sva stanja, pa i otkazana, osim ako
     * se preko options.states ne zada uzi izbor.
     * options.dateBasis bira filtrira li se razdoblje po datumu dogadaja (zadano)
     * ili po datumu nastanka rezervacije.
     */
    async getReservationsForExport(
        range : DateRange = {},
        options : ExportOptions = {}) : Promise<ReservationExportRow[]> {

        let [from, to] = bounds(range);
        let dateColumn = options.dateBasis === 'created' ? 'rt.reservedAt' : 'rt.eventStart';
        let states = options.states?.map(state => state.toLowerCase()) ?? null;

        let response = await pool.query<{
            reservationid : number, createdat : Date, eventstart : Date,
            tripname : string, useremail : string, username : string, guidename : string,
            state : string, numpeople : number,
            baseamount : string, addonamount : string, totalamount : string,
            addons : string | null
        }>(`
            SELECT
                rt.reservationId AS reservationId,
                rt.reservedAt AS createdAt,
                rt.eventStart AS eventStart,
                t.name AS tripName,
                u.email AS userEmail,
                TRIM(COALESCE(u.firstname, '') || ' ' || COALESCE(u.lastname, '')) AS userName,
                TRIM(COALESCE(g.firstname, '') || ' ' || COALESCE(g.lastname, '')) AS guideName,
                rt.reservationState AS state,
                rt.numPeople AS numPeople,
                rt.baseAmount AS baseAmount,
                rt.addonAmount AS addonAmount,
                rt.totalAmount AS totalAmount,
                ax.addons AS addons
            FROM ReservationTotals rt
            JOIN reservations r ON r.id = rt.reservationId
            JOIN users u ON u.id = rt.userId
            JOIN trips t ON t.id = rt.tripId
            JOIN eventGuides eg ON eg.id = r.eventGuideId
            JOIN users g ON g.id = eg.guideId
            LEFT JOIN (
                SELECT ra.reservationId,
                       STRING_AGG(ad.name || ' x' || ra.quantity, '; ' ORDER BY ad.name) AS addons
                FROM reservationAddon ra
                JOIN eventAddons ea ON ea.id = ra.eventAddonId
                JOIN addons ad ON ad.id = ea.addonId
                GROUP BY ra.reservationId
            ) ax ON ax.reservationId = rt.reservationId
            WHERE ($3::varchar[] IS NULL OR LOWER(rt.reservationState) = ANY($3::varchar[]))
              AND ($1::timestamp IS NULL OR ${dateColumn} >= $1)
              AND ($2::timestamp IS NULL OR ${dateColumn} <= $2)
            ORDER BY rt.reservationId;
        `, [from, to, states]);

        return response.rows.map(row => ({
            reservationId : row.reservationid,
            createdAt : row.createdat,
            eventStart : row.eventstart,
            tripName : row.tripname,
            userEmail : row.useremail,
            userName : row.username,
            guideName : row.guidename,
            state : row.state,
            numPeople : row.numpeople,
            baseAmount : num(row.baseamount),
            addonAmount : num(row.addonamount),
            totalAmount : num(row.totalamount),
            addons : row.addons ?? ''
        }));
    }

    /**
     * Isti podaci kao getReservationsForExport, serijalizirani u CSV po RFC 4180.
     * Za Excel s hrvatskim postavkama proslijedi ';' kao razdjelnik.
     */
    async exportReservations(
        range : DateRange = {},
        options : ExportOptions = {},
        delimiter : string = ',') : Promise<string> {

        let rows = await this.getReservationsForExport(range, options);

        return toCsv(
            ['Rezervacija', 'Nastala', 'Termin', 'Izlet', 'Korisnik', 'E-posta',
             'Vodic', 'Stanje', 'Osoba', 'Osnovica', 'Dodatci', 'Ukupno', 'Odabrani dodatci'],
            rows.map(row => [
                row.reservationId,
                formatDateTime(row.createdAt),
                formatDateTime(row.eventStart),
                row.tripName,
                row.userName,
                row.userEmail,
                row.guideName,
                row.state,
                row.numPeople,
                row.baseAmount.toFixed(2),
                row.addonAmount.toFixed(2),
                row.totalAmount.toFixed(2),
                row.addons
            ]),
            delimiter
        );
    }
}

export const statistics = new Statistic();
