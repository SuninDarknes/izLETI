import { Request, Response, Router } from "express";
import { reservations, ReservationState } from "../model/reservations.model";
import { requireOrganizer } from "../middleware/authorization";
import { NotFoundError, StateError } from "../errors";
import { sendReservationConfirmation, sendReservationRejection } from "../mail";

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

        // Korisnik dobiva mail i kod potvrde i kod odbijanja. Neuspjelo slanje ne rusi
        // obradu, nego se samo javi organizatoru (UC-07, tok 4a).
        let sendMail = state === ReservationState.Confirmed
            ? sendReservationConfirmation
            : sendReservationRejection;

        let message = await sendMail(reservation) ? notice : `${notice} E-pošta nije poslana.`;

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

router.get("/:id", (req: Request, res: Response) => {
    // res.render("");
    return res.sendStatus(200);
});


export default router;