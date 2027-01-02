import { Request, Response, Router } from "express";
import { NotFoundError, RoleError, StateError } from "../errors";
import { events, EventState, EventOrdering, SortDirection } from "../model/events.model";
import { requireOrganizer } from "../middleware/authorization";
import { User, users } from "../model/users.model";
import { addons, Addon, NewAddon, NewEventAddon } from "../model/addons.model";
import { trips, TripOption } from "../model/trips.model";
import { activities } from "../model/activities.model";
import { reservations } from "../model/reservations.model";

const router: Router = Router();

type EventFormValues = {
    tripId: string;
    startDateTimes: string[];
    capacity: string;
    guideIds: string[];
    addonIds: string[];
    addonValues: Record<string, { description: string; price: string; capacity: string }>;
    newAddonOpen: string;
    newAddonName: string;
    newAddonDefaultPrice: string;
    newAddonDescription: string;
    newAddonPrice: string;
    newAddonCapacity: string;
};

type EventFormOptions = {
    trips: TripOption[];
    guides: User[];
    addons: Addon[];
};

function formString(value: unknown, fallback = ""): string {
    if (typeof value === "string") {
        return value;
    }
    return typeof value === "number" ? String(value) : fallback;
}

function formStringArray(value: unknown): string[] {
    const values = Array.isArray(value) ? value : [value];
    return values.filter((item): item is string => typeof item === "string");
}

function eventFormValues(body: any, addonOptions: Addon[]): EventFormValues {
    const capacity = formString(body.capacity);
    const addonValues: EventFormValues["addonValues"] = {};

    for (const addon of addonOptions) {
        addonValues[addon.id] = {
            description: formString(body[`addonDescription_${addon.id}`]),
            price: formString(body[`addonPrice_${addon.id}`], String(addon.defaultPrice)),
            capacity: formString(body[`addonCapacity_${addon.id}`], capacity || "1"),
        };
    }

    return {
        tripId: formString(body.tripId),
        startDateTimes: formStringArray(body.startDateTimes ?? body.startDateTime),
        capacity,
        guideIds: formStringArray(body.guideIds),
        addonIds: formStringArray(body.addonIds),
        addonValues,
        newAddonOpen: formString(body.newAddonOpen),
        newAddonName: formString(body.newAddonName),
        newAddonDefaultPrice: formString(body.newAddonDefaultPrice),
        newAddonDescription: formString(body.newAddonDescription),
        newAddonPrice: formString(body.newAddonPrice),
        newAddonCapacity: formString(body.newAddonCapacity),
    };
}

async function getEventFormOptions(): Promise<EventFormOptions> {
    const [tripOptions, guideOptions, addonOptions] = await Promise.all([
        trips.getActiveTripOptions(),
        users.getGuides(),
        addons.getActiveAddons(),
    ]);

    return { trips: tripOptions, guides: guideOptions, addons: addonOptions };
}

function renderEventForm(
    res: Response,
    options: EventFormOptions,
    values: EventFormValues,
    error: string | null,
    status = 200
) {
    return res.status(status).render("event-form", {
        ...options,
        error,
        values,
    });
}

// GET filtri namjerno koriste samo podatke koji postoje u bazi.
// Neispravan unos vraća 400 umjesto neuspješnog SQL upita.
function queryString(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

function parseFilterDate(value: string, lastDay = false): Date | undefined {
    if (!value) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const result = new Date(value + (lastDay ? "T23:59:59.999" : "T00:00:00"));
    const [year, month, day] = value.split("-").map(Number);
    if (Number.isNaN(result.getTime()) || result.getFullYear() !== year ||
        result.getMonth() + 1 !== month || result.getDate() !== day) return undefined;
    return result;
}

function parseOptionalMoney(value: string): number | undefined {
    if (!value) return undefined;
    const result = Number(value);
    return Number.isFinite(result) && result >= 0 ? result : undefined;
}

router.get("/", async (req: Request, res: Response) => {
    const q = req.query;
    const values = {
        q: queryString(q.q),
        location: queryString(q.location),
        meetingPoint: queryString(q.meetingPoint),
        categoryId: queryString(q.categoryId),
        guideId: queryString(q.guideId),
        durationFrom: queryString(q.durationFrom),
        durationTo: queryString(q.durationTo),
        from: queryString(q.from),
        to: queryString(q.to),
        people: queryString(q.people),
        priceFrom: queryString(q.priceFrom),
        priceTo: queryString(q.priceTo),
        tagIds: (Array.isArray(q.tagIds) ? q.tagIds : q.tagIds ? [q.tagIds] : [])
            .filter((value): value is string => typeof value === "string"),
        sort: queryString(q.sort) || "date",
    };

    const [tags, categories, guides, meetingPoints, isOrganizer] = await Promise.all([
        trips.getTags(),
        activities.getCategories(),
        users.getGuides(),
        events.getMeetingPoints(),
        req.session.user?.id
            ? users.isOrganizer(Number(req.session.user.id))
            : Promise.resolve(false),
    ]);

        // ?all=1 prikazuje događaje u svim stanjima (i prošle), ali samo organizatoru
    const showAll = isOrganizer && queryString(q.all) === "1";
    const from = parseFilterDate(values.from);
    const to = parseFilterDate(values.to, true);
    const priceFrom = parseOptionalMoney(values.priceFrom);
    const priceTo = parseOptionalMoney(values.priceTo);
    const people = values.people ? Number(values.people) : undefined;
    const categoryId = values.categoryId ? Number(values.categoryId) : undefined;
    const guideId = values.guideId ? Number(values.guideId) : undefined;
    const durationFrom = values.durationFrom ? Number(values.durationFrom) : undefined;
    const durationTo = values.durationTo ? Number(values.durationTo) : undefined;
    const meetingPointOption = meetingPoints.find(point => point.value === values.meetingPoint);
    const meetingPoint = meetingPointOption
        ? (() => {
            const [latitude, longitude] = meetingPointOption.value.split(',').map(Number);
            return {latitude, longitude};
        })()
        : undefined;
    const ids = [...new Set(values.tagIds.map(Number))];
    const sortOptions: Record<string, { ordering: EventOrdering; direction: SortDirection }> = {
        date: { ordering: EventOrdering.byDate, direction: SortDirection.Ascending },
        priceAsc: { ordering: EventOrdering.byPrice, direction: SortDirection.Ascending },
        priceDesc: { ordering: EventOrdering.byPrice, direction: SortDirection.Descending },
        name: { ordering: EventOrdering.byName, direction: SortDirection.Ascending },
        durationAsc: { ordering: EventOrdering.byDuration, direction: SortDirection.Ascending },
        durationDesc: { ordering: EventOrdering.byDuration, direction: SortDirection.Descending },
    };
    const pageRaw = queryString(q.page);
    const page = pageRaw ? Number(pageRaw) : 1;

    let error: string | null = null;
    if (values.q.length > 150 || values.location.length > 150) {
        error = "Naziv i lokacija smiju imati najviše 150 znakova.";
    } else if ((values.from && !from) || (values.to && !to) || (from && to && from > to)) {
        error = "Provjerite odabrano razdoblje.";
    } else if ((values.priceFrom && priceFrom === undefined) ||
               (values.priceTo && priceTo === undefined) ||
               (priceFrom !== undefined && priceTo !== undefined && priceFrom > priceTo)) {
        error = "Provjerite raspon cijena.";
    } else if (values.people && (!Number.isSafeInteger(people) || (people ?? 0) < 1)) {
        error = "Broj osoba mora biti pozitivan cijeli broj.";
    } else if (values.categoryId && (!Number.isSafeInteger(categoryId) || !categories.some(c => c.id === categoryId))) {
        error = "Odabrana je nepostojeća kategorija.";
    } else if (values.guideId && (!Number.isSafeInteger(guideId) || !guides.some(g => g.id === guideId))) {
        error = "Odabran je nepostojeći vodič.";
    } else if (values.meetingPoint && !meetingPoint) {
        error = "Odabrano je nepostojeće mjesto polaska.";
    } else if ((values.durationFrom && (!Number.isSafeInteger(durationFrom) || (durationFrom ?? 0) < 0)) ||
               (values.durationTo && (!Number.isSafeInteger(durationTo) || (durationTo ?? 0) < 0)) ||
               (durationFrom !== undefined && durationTo !== undefined && durationFrom > durationTo)) {
        error = "Provjerite raspon trajanja u minutama.";
    } else if (ids.some(id => !Number.isSafeInteger(id) || id <= 0 || !tags.some(tag => tag.id === id))) {
        error = "Odabran je nepostojeći tag.";
    } else if (!Object.prototype.hasOwnProperty.call(sortOptions, values.sort) || !Number.isSafeInteger(page) || page <= 0) {
        error = "Provjerite sortiranje i broj stranice.";
    }

    const pageSize = 12;
    let list: (Awaited<ReturnType<typeof events.getEvent>> & { eventDates: Date[]; eventStates: EventState[] })[] = [];
    let hasNext = false;

    if (!error) {
        const matched = await events.getFilteredEvents({
            nameContains: values.q || undefined,
            locationContains: values.location || undefined,
            meetingPoint,
            categoryId,
            guideId,
            durationFrom,
            durationTo,
            minFreeSpots: people,
            dateFrom: from,
            dateTo: to,
            priceFrom,
            priceTo,
            tagIds: ids,
            states: showAll ? undefined : [EventState.Scheduled],
        }, page, pageSize, sortOptions[values.sort], true);
        hasNext = matched.length > pageSize;
        list = await Promise.all(matched.slice(0, pageSize).map(async item => ({
            ...await events.getEvent(item.eventIds[0]),
            eventDates: item.eventDates,
            eventStates: item.eventStates,
        })));
    }

    const urlForPage = (target: number, all = showAll) => {
        const params = new URLSearchParams();
        for (const key of ["q", "location", "meetingPoint", "categoryId", "guideId", "durationFrom", "durationTo", "from", "to", "people", "priceFrom", "priceTo", "sort"] as const) {
            if (values[key]) params.set(key, values[key]);
        }
        ids.forEach(id => params.append("tagIds", String(id)));
        if (all) {
            params.set("all", "1");
        }
        params.set("page", String(target));
        return "/events?" + params.toString();
    };

    res.status(error ? 400 : 200).render("events", {
        events: list,
        filters: values,
        tags,
        categories,
        guides,
        meetingPoints,
        isOrganizer,
        showAll,
        toggleAllUrl: urlForPage(1, !showAll),
        error,
        page,
        hasPrevious: page > 1,
        hasNext,
        previousUrl: urlForPage(page - 1),
        nextUrl: urlForPage(page + 1),
    });
});

router.get("/add", requireOrganizer, async (req: Request, res: Response) => {
    const options = await getEventFormOptions();
    const values = eventFormValues({}, options.addons);
    renderEventForm(res, options, values, null);
});

router.post("/add", requireOrganizer, async (req: Request, res: Response) => {
    const options = await getEventFormOptions();
    const values = eventFormValues(req.body, options.addons);
    const tripId = Number(values.tripId);
    const startDateTimes = values.startDateTimes.map(startDateTime => new Date(startDateTime));
    const now = new Date();
    const capacity = Number(values.capacity);
    const guideIds = values.guideIds.map(Number);
    const addonIds = values.addonIds.map(Number);
    const newAddonName = values.newAddonName.trim();
    const newAddonDefaultPrice = values.newAddonDefaultPrice === ""
        ? NaN
        : Number(values.newAddonDefaultPrice);
    const hasNewAddon = values.newAddonOpen === "1" ||
        newAddonName !== "" ||
        values.newAddonDefaultPrice !== "";

    if (
        !options.trips.some(trip => trip.id === tripId) ||
        startDateTimes.length === 0 ||
        new Set(startDateTimes.map(startDateTime => startDateTime.getTime())).size !== startDateTimes.length ||
        startDateTimes.some(startDateTime =>
            !Number.isFinite(startDateTime.getTime()) || startDateTime <= now
        ) ||
        !Number.isSafeInteger(capacity) || capacity <= 0
    ) {
        renderEventForm(
            res,
            options,
            values,
            "Odaberite izlet, dodajte barem jedan jedinstven budući termin te unesite pozitivan kapacitet.",
            400
        );
        return;
    }

    if (
        guideIds.length === 0 ||
        new Set(guideIds).size !== guideIds.length ||
        guideIds.some(id => !Number.isSafeInteger(id) || !options.guides.some(guide => guide.id === id))
    ) {
        renderEventForm(res, options, values, "Odaberite barem jednog valjanog vodiča.", 400);
        return;
    }

    if (
        new Set(addonIds).size !== addonIds.length ||
        addonIds.some(id => !Number.isSafeInteger(id) || !options.addons.some(addon => addon.id === id))
    ) {
        renderEventForm(res, options, values, "Odabrani dodaci nisu valjani.", 400);
        return;
    }

    let newAddon: { addon: NewAddon; eventAddon: Omit<NewEventAddon, "addonId"> } | undefined;
    if (hasNewAddon) {
        const price = values.newAddonPrice === ""
            ? newAddonDefaultPrice
            : Number(values.newAddonPrice);
        const addonCapacity = values.newAddonCapacity === ""
            ? capacity
            : Number(values.newAddonCapacity);
        const description = values.newAddonDescription.trim();

        if (
            newAddonName.length === 0 || newAddonName.length > 100 ||
            !Number.isFinite(newAddonDefaultPrice) || newAddonDefaultPrice < 0 ||
            !Number.isFinite(price) || price < 0 ||
            !Number.isSafeInteger(addonCapacity) || addonCapacity <= 0 ||
            description.length > 1000
        ) {
            renderEventForm(
                res,
                options,
                { ...values, newAddonOpen: "1" },
                "Provjerite naziv, cijenu, kapacitet i opis novog dodatka.",
                400
            );
            return;
        }

        newAddon = {
            addon: { name: newAddonName, defaultPrice: newAddonDefaultPrice },
            eventAddon: { description, price, capacity: addonCapacity },
        };
    }

    const selectedAddons: NewEventAddon[] = [];
    for (const addonId of addonIds) {
        const addonValues = values.addonValues[addonId];
        const price = addonValues ? Number(addonValues.price) : NaN;
        const addonCapacity = addonValues ? Number(addonValues.capacity) : NaN;
        const description = addonValues?.description.trim() ?? "";

        if (
            !Number.isFinite(price) || price < 0 ||
            !Number.isSafeInteger(addonCapacity) || addonCapacity <= 0 ||
            description.length > 1000
        ) {
            renderEventForm(
                res,
                options,
                values,
                "Provjerite cijenu, kapacitet i opis odabranih dodataka.",
                400
            );
            return;
        }

        selectedAddons.push({ addonId, description, price, capacity: addonCapacity });
    }

    try {
        await events.createEvents(
            startDateTimes.map(startDateTime => ({
                startDateTime,
                capacity,
                state: EventState.Scheduled,
            })),
            tripId,
            selectedAddons,
            guideIds,
            newAddon
        );
        res.redirect("/events");
    } catch (error) {
        if (error instanceof NotFoundError || error instanceof RoleError) {
            renderEventForm(
                res,
                options,
                values,
                "Provjerite izlet, vodiče i odabrane dodatke.",
                400
            );
            return;
        }

        console.error("Could not create event:", error);
        renderEventForm(
            res,
            options,
            values,
            "Događaj nije kreiran. Pokušajte ponovno.",
            500
        );
    }
});

router.get("/:id", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        //res.render("event", { event: await events.getEvent(id) });
        res.render("event", { event: await 1 });

    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }
        throw error;
    }
});

router.get("/:id/reserve", (req: Request, res: Response) => {
    return res.sendStatus(200);
});

// Organizator: otkazivanje termina i oznacavanje odrzanim.
// Oboje mijenja i rezervacije termina, pa ide kroz model u jednoj transakciji.
async function handleEventState(req: Request, res: Response, action: "cancel" | "complete") {
    const id = Number(req.params.id);
    const returnTo = typeof req.body.returnTo === "string" ? req.body.returnTo : "/events";
    const separator = returnTo.includes("?") ? "&" : "?";
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        let notice: string;
        if (action === "cancel") {
            const cancelled = await events.cancelEvent(id);
            notice = `Termin je otkazan. Otkazanih rezervacija: ${cancelled}.`;
        } else {
            const { completed, rejected } = await events.completeEvent(id);
            notice = `Termin je označen održanim. Završenih rezervacija: ${completed}, odbijenih: ${rejected}.`;
        }

        res.redirect(`${returnTo}${separator}notice=${encodeURIComponent(notice)}`);
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }

        if (error instanceof StateError) {
            res.redirect(`${returnTo}${separator}notice=${encodeURIComponent("Termin je već otkazan ili završen.")}`);
            return;
        }

        console.error("Could not change event state:", error);
        res.redirect(`${returnTo}${separator}notice=${encodeURIComponent("Stanje termina nije promijenjeno.")}`);
    }
}

router.post("/:id/cancel", requireOrganizer, async (req: Request, res: Response) => {
    await handleEventState(req, res, "cancel");
});

router.post("/:id/complete", requireOrganizer, async (req: Request, res: Response) => {
    await handleEventState(req, res, "complete");
});

// Organizator: rezervacije jednog dogadaja
router.get("/:id/reservations", requireOrganizer, async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        const event = await events.getEvent(id);
        const eventReservations = await reservations.getEventReservations(id);
        res.render("organizer-reservations", {
            heading: `Rezervacije – ${event.trip.name}`,
            subheading: new Date(event.startDateTime).toLocaleString("hr-HR"),
            event,
            reservations: eventReservations,
            returnTo: `/events/${id}/reservations`,
            notice: typeof req.query.notice === "string" ? req.query.notice : null,
            error: null,
        });
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }

        console.error("Could not load event reservations:", error);
        res.status(500).render("organizer-reservations", {
            heading: "Rezervacije događaja",
            subheading: "",
            event: null,
            reservations: [],
            returnTo: `/events/${id}/reservations`,
            notice: null,
            error: "Rezervacije se trenutno ne mogu učitati. Pokušajte ponovno.",
        });
    }
});

router.get("/:id/edit", (req: Request, res: Response) => {
    return res.sendStatus(200);
});

export default router;