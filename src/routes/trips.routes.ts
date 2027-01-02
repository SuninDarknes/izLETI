import { Request, Response, Router } from "express";
import { CapacityError, NotFoundError, StateError } from "../errors";
import { addons, NewReservationAddon } from "../model/addons.model";
import { events } from "../model/events.model";
import { trips, NewTrip, TripActivityInput } from "../model/trips.model";
import { activities } from "../model/activities.model";
import { requireOrganizer } from "../middleware/authorization";
import { parseActivity } from "./activities.routes";
import { reservations } from "../model/reservations.model";

const router: Router = Router();

// ===================== DODAVANJE IZLETA =====================

/** Jedan korak izleta kako ga šalje forma (sve su vrijednosti stringovi). */
type StepValues = Record<string, string> & { type: string };

type TripFormValues = Record<string, any> & {
    steps: StepValues[];
    tagIds: string[];
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

/**
 * Forma šalje steps[0][type]=existing&steps[0][activityId]=5&steps[1][type]=new&steps[1][name]=...
 * Express to parsira u polje, a kod puno elemenata u objekt {"0": ..., "1": ...}, pa podržavamo oboje.
 */
function readSteps(raw: unknown): StepValues[] {
    if (Array.isArray(raw)) {
        return raw.filter(s => s && typeof s === "object");
    }
    if (raw && typeof raw === "object") {
        return Object.keys(raw)
            .sort((a, b) => Number(a) - Number(b))
            .map(k => (raw as any)[k])
            .filter(s => s && typeof s === "object");
    }
    return [];
}

function readFormValues(body: any): TripFormValues {
    const tagIds = Array.isArray(body.tagIds) ? body.tagIds : body.tagIds ? [body.tagIds] : [];
    return { ...body, steps: readSteps(body.steps), tagIds: tagIds.map(String) };
}

function parseTrip(b: any): NewTrip | string {
    const trip = {
        name: str(b.name),
        description: str(b.description),
        durationMinutes: str(b.durationMinutes) === "" ? null : num(b.durationMinutes),
        meetingPointLatitude: num(b.meetingPointLatitude),
        meetingPointLongitude: num(b.meetingPointLongitude),
        maxParticipants: num(b.maxParticipants),
        basePrice: num(b.basePrice),
    };

    if (!trip.name || trip.name.length > 150) return "Naziv izleta je obavezan (najviše 150 znakova).";
    if (!trip.description || trip.description.length > 1000) return "Opis izleta je obavezan (najviše 1000 znakova).";
    if (trip.durationMinutes !== null && !(Number.isInteger(trip.durationMinutes) && trip.durationMinutes > 0))
        return "Trajanje izleta mora biti pozitivan cijeli broj minuta.";
    if (!(trip.meetingPointLatitude >= -90 && trip.meetingPointLatitude <= 90))
        return "Geografska širina mjesta okupljanja mora biti između -90 i 90.";
    if (!(trip.meetingPointLongitude >= -180 && trip.meetingPointLongitude <= 180))
        return "Geografska dužina mjesta okupljanja mora biti između -180 i 180.";
    if (!(Number.isInteger(trip.maxParticipants) && trip.maxParticipants > 0))
        return "Maksimalan broj sudionika mora biti pozitivan cijeli broj.";
    if (!(trip.basePrice >= 0)) return "Cijena mora biti broj veći ili jednak 0.";

    return trip;
}

function parseSteps(steps: StepValues[]): TripActivityInput[] | string {
    if (steps.length === 0) return "Izlet mora imati barem jednu aktivnost.";

    const result: TripActivityInput[] = [];
    const seen = new Set<number>();

    for (const [i, step] of steps.entries()) {
        const label = `Aktivnost ${i + 1}`;

        if (step.type === "existing") {
            const id = num(step.activityId);
            if (!Number.isSafeInteger(id) || id <= 0) return `${label}: odaberite postojeću aktivnost.`;
            if (seen.has(id)) return `${label}: ista aktivnost ne može biti dvaput u izletu.`;
            seen.add(id);
            result.push({ activityId: id });
        } else if (step.type === "new") {
            const activity = parseActivity(step);
            if (!activity) return `${label}: provjerite polja nove aktivnosti (naziv, kategorija, koordinate).`;
            result.push({ newActivity: activity });
        } else {
            return `${label}: neispravan tip.`;
        }
    }

    return result;
}

async function renderTripForm(res: Response, values: TripFormValues | null, error: string | null, status = 200) {
    const [activityOptions, categories, tags] = await Promise.all([
        activities.filterActivities(1, 1000),
        activities.getCategories(),
        trips.getTags(),
    ]);

    res.status(status).render("trip-form", {
        values: values ?? { steps: [], tagIds: [] },
        activityOptions,
        categories,
        tags,
        error,
    });
}

router.get("/add", requireOrganizer, async (req: Request, res: Response) => {
    await renderTripForm(res, null, null);
});

router.post("/add", requireOrganizer, async (req: Request, res: Response) => {
    const values = readFormValues(req.body);
    const trip = parseTrip(req.body);
    const steps = parseSteps(values.steps);
    const tagIds = values.tagIds.map(Number).filter(id => Number.isSafeInteger(id) && id > 0);

    if (typeof trip === "string" || typeof steps === "string") {
        await renderTripForm(res, values, typeof trip === "string" ? trip : steps as string, 400);
        return;
    }

    try {
        const id = await trips.createTrip(trip, steps, tagIds);
        res.redirect(`/trips/${id}`);
    } catch (error) {
        const message = error instanceof NotFoundError
            ? "Neka od odabranih aktivnosti više ne postoji. Osvježite popis i pokušajte ponovno."
            : "Izlet nije spremljen. Provjerite unesene podatke.";
        if (!(error instanceof NotFoundError)) console.error("Could not create trip:", error);
        await renderTripForm(res, values, message, 400);
    }
});

// nova oznaka iz forme za izlet (poziva je public/js/quick-add.js)
router.post("/tags", requireOrganizer, async (req: Request, res: Response) => {
    const name = str(req.body?.name);
    if (!name || name.length > 50) {
        res.status(400).json({ error: "Naziv oznake mora imati od 1 do 50 znakova." });
        return;
    }

    try {
        // ako oznaka već postoji, vrati postojeću umjesto duplikata
        const existing = (await trips.getTags())
            .find(tag => tag.name.toLowerCase() === name.toLowerCase());
        if (existing) {
            res.json({ id: existing.id, name: existing.name });
            return;
        }

        const id = await trips.createTag({ name });
        res.status(201).json({ id, name });
    } catch (error) {
        console.error("Could not create tag:", error);
        res.status(500).json({ error: "Oznaka nije spremljena. Pokušajte ponovno." });
    }
});

// ===================== POPIS IZLETA =====================

router.get("/", async (req: Request, res: Response) => {
    const q = str(req.query.q);
    const tagIdValue = num(req.query.tagId);
    const tagId = Number.isSafeInteger(tagIdValue) && tagIdValue > 0 ? tagIdValue : undefined;
    const maxPriceValue = num(req.query.maxPrice);
    const maxPrice = Number.isFinite(maxPriceValue) && maxPriceValue >= 0 ? maxPriceValue : undefined;

    try {
        const [tripList, tags] = await Promise.all([
            trips.filterTrips(1, 100, q || undefined, tagId, maxPrice),
            trips.getTags(),
        ]);

        res.render("trips", {
            trips: tripList,
            tags,
            query: {
                q,
                tagId: tagId ?? null,
                maxPrice: maxPrice ?? "",
            },
        });
    } catch (error) {
        console.error("Could not load trips:", error);
        res.status(500).send("Could not load trips.");
    }
});

router.get("/:id/events/:eventId/addons", async (req: Request, res: Response) => {
    const tripId = Number(req.params.id);
    const eventId = Number(req.params.eventId);
    if (
        !Number.isSafeInteger(tripId) || tripId <= 0 ||
        !Number.isSafeInteger(eventId) || eventId <= 0
    ) {
        res.sendStatus(400);
        return;
    }

    try {
        const eventOptions = await events.getUpcomingTripEvents(tripId, res.locals.isOrganizer === true);
        if (!eventOptions.some(option => option.id === eventId)) {
            res.sendStatus(404);
            return;
        }

        const eventAddons = await addons.getEventAddons(eventId);
        res.render("partials/trip-event-addons", { addons: eventAddons });
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }

        console.error("Could not load add-ons for trip event:", error);
        res.sendStatus(500);
    }
});

router.post("/:id/reserve", async (req: Request, res: Response) => {
    const tripId = Number(req.params.id);
    if (!Number.isSafeInteger(tripId) || tripId <= 0) {
        res.sendStatus(400);
        return;
    }

    if (!req.session.user?.id) {
        res.redirect(`/auth/login?returnTo=${encodeURIComponent(`/trips/${tripId}`)}`);
        return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const eventId = typeof body.eventId === "string" ? Number(body.eventId) : NaN;
    const numPeople = typeof body.numPeople === "string" ? Number(body.numPeople) : NaN;
    const eventGuideId = typeof body.eventGuideId === "string" ? Number(body.eventGuideId) : NaN;
    const rawAddonQuantities = body.addonQuantities;

    if (
        !Number.isSafeInteger(eventId) || eventId <= 0 ||
        !Number.isSafeInteger(numPeople) || numPeople <= 0 ||
        !Number.isSafeInteger(eventGuideId) || eventGuideId <= 0 ||
        (rawAddonQuantities !== undefined &&
            (!rawAddonQuantities || typeof rawAddonQuantities !== "object" || Array.isArray(rawAddonQuantities)))
    ) {
        res.redirect(`/trips/${tripId}?reservation=invalid`);
        return;
    }

    const chosenAddons: NewReservationAddon[] = [];
    for (const [rawId, rawQuantity] of Object.entries(rawAddonQuantities ?? {})) {
        const eventAddonId = rawId.startsWith("id_") ? Number(rawId.slice(3)) : NaN;
        const quantity = typeof rawQuantity === "string" ? Number(rawQuantity) : NaN;
        if (
            !Number.isSafeInteger(eventAddonId) || eventAddonId <= 0 ||
            !Number.isSafeInteger(quantity) || quantity < 0
        ) {
            res.redirect(`/trips/${tripId}?reservation=invalid`);
            return;
        }
        if (quantity > 0) {
            chosenAddons.push({ eventAddonId, quantity });
        }
    }

    try {
        const eventOption = (await events.getUpcomingTripEvents(tripId))
            .find(option => option.id === eventId);
        if (
            !eventOption ||
            eventOption.capacity < numPeople ||
            !eventOption.guides.some(guide => guide.eventGuideId === eventGuideId)
        ) {
            res.redirect(`/trips/${tripId}?reservation=unavailable`);
            return;
        }

        const reservationId = await reservations.createReservation(
            numPeople,
            Number(req.session.user.id),
            eventId,
            eventGuideId,
            chosenAddons
        );
        res.redirect(`/trips/${tripId}?reservation=created&id=${reservationId}`);
    } catch (error) {
        if (error instanceof NotFoundError || error instanceof CapacityError || error instanceof StateError) {
            res.redirect(`/trips/${tripId}?reservation=unavailable`);
            return;
        }

        console.error("Could not create reservation:", error);
        res.redirect(`/trips/${tripId}?reservation=failed`);
    }
});

router.get("/:id", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

        // ?all=1 prikazuje sve termine, ali samo organizatoru.
    const showAll = res.locals.isOrganizer === true && req.query.all === "1";

    try {
        const [trip, eventOptions] = await Promise.all([
            trips.getTrip(id),
            events.getUpcomingTripEvents(id, showAll),
        ]);
        const reservationStatus = typeof req.query.reservation === "string"
            ? req.query.reservation
            : undefined;
        const reservationId = typeof req.query.id === "string" ? req.query.id : undefined;
                res.render("trip", { trip, eventOptions, reservationStatus, reservationId, showAll });
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }

        console.error("Could not load trip:", error);
        res.sendStatus(500);
    }
});


router.get("/:id/edit", requireOrganizer, (req: Request, res: Response) => {
    // res.render("");
    return res.sendStatus(200);
});

export default router;