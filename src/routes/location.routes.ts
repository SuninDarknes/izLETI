import { Request, Response, Router } from "express";

const router: Router = Router();

// Probna stranica za digitalni vodič: prikaz trenutne lokacije korisnika.
router.get("/", (req: Request, res: Response) => {
    res.render("user-location");
});

export default router;
