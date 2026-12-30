import { Request, Response, Router } from "express";
import { reservations, ReservationState } from "../model/reservations.model";
import { requireOrganizer } from "../middleware/authorization";
import { AlreadyRatedError, NotFoundError, StateError } from "../errors";
import { sendReservationConfirmation } from "../mail";
import { ratings } from "../model/ratings.model";

const router: Router = Router();

router.get("/", async (req: Request, res: Response) => {
    const userId = Number(req.session.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
        res.redirect(`/auth/login?returnTo=${encodeURIComponent("/reservations")}`);
        return;
    }

    try {
        const userReservations = await reservations.getUserReservations(userId);
        res.render("reservations", { reservations: userReservations, error: null });
    } catch (error) {
        console.error("Could not load user reservations:", error);
        res.status(500).render("reservations", {
            reservations: [],
            error: "Rezervacije se trenutno ne mogu učitati. Pokušajte ponovno.",
        });
    }
});


// Organizator: sve rezervacije koje cekaju obradu, kroz sve dogadaje
router.get("/pending", requireOrganizer, async (req: Request, res: Response) => {
    try {
        const pending = await reservations.getReservationsByState(ReservationState.Pending);
        res.render("organizer-reservations", {
            heading: "Rezervacije na čekanju",
            subheading: `${pending.length} rezervacija čeka obradu.`,
            event: null,
            reservations: pending,
            returnTo: "/reservations/pending",
            notice: typeof req.query.notice === "string" ? req.query.notice : null,
            error: null,
        });
    } catch (error) {
        console.error("Could not load pending reservations:", error);
        res.status(500).render("organizer-reservations", {
            heading: "Rezervacije na čekanju",
            subheading: "",
            event: null,
            reservations: [],
            returnTo: "/reservations/pending",
            notice: null,
            error: "Rezervacije se trenutno ne mogu učitati. Pokušajte ponovno.",
        });
    }
});

// Organizator: potvrda i odbijanje. Dopusteno samo iz stanja Pending.
async function handleDecision(req: Request, res: Response, state: ReservationState, notice: string) {
    const id = Number(req.params.id);
    const returnTo = typeof req.body.returnTo === "string" ? req.body.returnTo : "/reservations/pending";
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        const reservation = await reservations.getReservation(id);
        if (reservation.state !== ReservationState.Pending) {
            throw new StateError("Reservation", ReservationState.Pending, reservation.state);
        }

        await reservations.setReservationState(id, state);

        // Potvrda ide mailom, odbijanje ne. Neuspjelo slanje ne rusi obradu,
        // nego se samo javi organizatoru (UC-07, tok 4a).
        let message = notice;
        if (state === ReservationState.Confirmed && !(await sendReservationConfirmation(reservation))) {
            message = `${notice} E-pošta nije poslana.`;
        }

        res.redirect(`${returnTo}?notice=${encodeURIComponent(message)}`);
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }

        console.error("Could not update reservation state:", error);
        res.redirect(`${returnTo}?notice=${encodeURIComponent("Rezervacija nije promijenjena.")}`);
    }
}

router.post("/:id/confirm", requireOrganizer, async (req: Request, res: Response) => {
    await handleDecision(req, res, ReservationState.Confirmed, "Rezervacija je potvrđena.");
});

router.post("/:id/reject", requireOrganizer, async (req: Request, res: Response) => {
    await handleDecision(req, res, ReservationState.Rejected, "Rezervacija je odbijena, mjesta su oslobođena.");
});

router.get("/:id", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const userId = Number(req.session.user?.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        const reservation = await reservations.getReservation(id);
        if (reservation.user.id !== userId) {
            res.sendStatus(404);
            return;
        }

        const ratingStatus = await ratings.getReservationRatingStatus(id);
        res.render("reservation-detail", {
            reservation,
            ratingStatus,
            notice: typeof req.query.notice === "string" ? req.query.notice : null,
            error: typeof req.query.error === "string" ? req.query.error : null,
        });
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }
        console.error("Could not load reservation details:", error);
        res.status(500).send("Rezervacija se trenutno ne može učitati.");
    }
});

router.post("/:id/cancel", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const userId = Number(req.session.user?.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        res.sendStatus(400);
        return;
    }

    try {
        await reservations.cancelReservation(id, userId);
        res.redirect(`/reservations/${id}?notice=${encodeURIComponent("Rezervacija je otkazana.")}`);
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }
        if (error instanceof StateError) {
            res.redirect(`/reservations/${id}?error=${encodeURIComponent("Ovu rezervaciju više nije moguće otkazati.")}`);
            return;
        }
        console.error("Could not cancel reservation:", error);
        res.redirect(`/reservations/${id}?error=${encodeURIComponent("Rezervacija nije otkazana. Pokušajte ponovno.")}`);
    }
});

async function handleRating(req: Request, res: Response, kind: "trip" | "guide") {
    const id = Number(req.params.id);
    const userId = Number(req.session.user?.id);
    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === "string" ? req.body.comment.trim() : "";
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 1000) {
        if (!Number.isSafeInteger(id) || id <= 0) {
            res.sendStatus(400);
            return;
        }
        res.redirect(`/reservations/${id}?error=${encodeURIComponent("Unesite ocjenu od 1 do 5 i komentar do 1000 znakova.")}`);
        return;
    }

    try {
        const newRating = { reservationId: id, rating, comment: comment || null };
        if (kind === "trip") {
            await ratings.createTripRating(userId, newRating);
        } else {
            await ratings.createGuideRating(userId, newRating);
        }
        const subject = kind === "trip" ? "izlet" : "vodič";
        res.redirect(`/reservations/${id}?notice=${encodeURIComponent(`Hvala na ocjeni za ${subject}.`)}`);
    } catch (error) {
        if (error instanceof NotFoundError) {
            res.sendStatus(404);
            return;
        }
        if (error instanceof StateError) {
            res.redirect(`/reservations/${id}?error=${encodeURIComponent("Ocjenjivanje je dostupno nakon završetka izleta.")}`);
            return;
        }
        if (error instanceof AlreadyRatedError) {
            res.redirect(`/reservations/${id}?error=${encodeURIComponent("Već ste poslali ocjenu.")}`);
            return;
        }
        console.error(`Could not save ${kind} rating:`, error);
        res.redirect(`/reservations/${id}?error=${encodeURIComponent("Ocjena nije spremljena. Pokušajte ponovno.")}`);
    }
}

router.post("/:id/rating/trip", async (req: Request, res: Response) => {
    await handleRating(req, res, "trip");
});

router.post("/:id/rating/guide", async (req: Request, res: Response) => {
    await handleRating(req, res, "guide");
});


export default router;