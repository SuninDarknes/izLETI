import { Request, Response, Router } from "express";
import { reservations } from "../model/reservations.model";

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


router.get("/:id", (req: Request, res: Response) => {
    // res.render("");
    return res.sendStatus(200);
});


export default router;