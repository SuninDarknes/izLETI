import { Request, Response, Router } from "express";
import { NotFoundError } from "../errors";
import { addons } from "../model/addons.model";
import { events } from "../model/events.model";
import { trips, NewTrip, TripActivityInput } from "../model/trips.model";
import { activities } from "../model/activities.model";
import { requireOrganizer } from "../middleware/authorization";
import { parseActivity } from "./activities.routes";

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

router.get("/", (req: Request, res: Response) => {
    res.render("trips");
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
        const eventOptions = await events.getUpcomingTripEvents(tripId);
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

router.get("/:id", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        const [trip, eventOptions] = await Promise.all([
            trips.getTrip(id),
            events.getUpcomingTripEvents(id),
        ]);
        res.render("trip", { trip, eventOptions });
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