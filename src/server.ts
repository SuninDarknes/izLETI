import express, {Request, Response} from "express";
import path from "node:path";
import session from "express-session";
import { checkDb } from "./connect.js";
import { users } from "./model/users.model";
import authRouter from "./routes/auth.routes";
import homeRouter from "./routes/home.routes";
import activitiesRouter from "./routes/activities.routes.js";
import eventsRouter from "./routes/events.routes";
import reservationsRouter from "./routes/reservations.routes";
import tripsRouter from "./routes/trips.routes";
import dashboardRouter from "./routes/dashboard.routes"
import adminRouter from "./routes/admin.routes"
import locationRouter from "./routes/location.routes"
import { requireAdmin, requireLogin, requireOrganizer, requireOwner } from "./middleware/authorization.js";
import { GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_MAP_ID } from "./google-auth.config";

const app = express();
app.set("trust proxy", 1);
const sessionSecret = process.env.SESSION_SECRET ?? "local-development-session-secret";

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be configured in production.");
}

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
        },
    }),
);

// middleware koji doda user za sve view-ove da se ne mora slati za svaki posebno
app.use((req: Request, res: Response, next) => {
    res.locals.user = req.session.user;
    res.locals.googleMapsApiKey = GOOGLE_MAPS_API_KEY;
    res.locals.googleMapsMapId = GOOGLE_MAPS_MAP_ID;
    next();
});

app.use("/auth", authRouter);
app.get("/health", async (req: Request, res: Response) => {
    const ok = await checkDb();
    res.status(ok ? 200 : 503).json({ status: ok ? "ok" : "error" });
});

app.use(async (req: Request, res: Response, next) => {
    const userId = req.session.user?.id;
    res.locals.isAdmin = false;
    res.locals.isOwner = false;
    res.locals.isOrganizer = false;

    if (!userId) {
        next();
        return;
    }

    try {
        const [isAdmin, isOwner, isOrganizer] = await Promise.all([
            users.isAdmin(Number(userId)),
            users.isOwner(Number(userId)),
            users.isOrganizer(Number(userId))
        ]);
        res.locals.isAdmin = isAdmin;
        res.locals.isOwner = isOwner;
        res.locals.isOrganizer = isOrganizer
        next();
    } catch (error) {
        console.error("Could not verify admin access for page navigation:", error);
        res.status(503).send("Unable to verify permissions right now. Please try again.");
    }
});

app.use("/", homeRouter);
app.use("/events", eventsRouter);
app.use("/reservations", requireLogin, reservationsRouter);
app.use("/activities", requireOrganizer, activitiesRouter);
app.use("/trips", tripsRouter);
app.use("/dashboard", requireOwner, dashboardRouter)
app.use("/admin", requireAdmin, adminRouter)
app.use("/location", requireLogin, locationRouter)

const PORT = Number(process.env.PORT ?? 8080);
app.listen(PORT, () => {
    console.log(`Listening on port ${PORT}!`);
});
