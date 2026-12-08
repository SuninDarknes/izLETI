import { Request, Response, Router } from "express";
import { NotFoundError } from "../errors";
import { addons } from "../model/addons.model";
import { events } from "../model/events.model";
import { trips } from "../model/trips.model";

const router: Router = Router();

router.get("/", (req: Request, res: Response) => {
    res.redirect("/events");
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


router.get("/:id/edit", (req: Request, res: Response) => {
    // res.render("");
    return res.sendStatus(200);
});


router.get("/add", (req: Request, res: Response) => {
    // res.render("");
    return res.sendStatus(200);
});


export default router;