import { Request, Response, Router } from "express";
import { GOOGLE_CLIENT_ID } from "../google-auth.config";
import { requireAdmin, requireLogin, requireOwner } from "../middleware/authorization";
import { Role, User, users } from "../model/users.model";
import { DateRange, Grouping, statistics } from "../model/statistics.model";

const router: Router = Router();

const roleOptions = [
    { value: Role.User, label: "Korisnik", description: "Pregledava i rezervira izlete." },
    { value: Role.Organizer, label: "Organizator", description: "Upravlja aktivnostima, izletima i događajima." },
    { value: Role.Guide, label: "Vodič", description: "Vodi dodijeljene izlete." },
    { value: Role.Owner, label: "Vlasnik", description: "Pregledava statistiku i poslovne rezultate." },
    { value: Role.Admin, label: "Administrator", description: "Upravlja korisnicima i njihovim ulogama." },
];

function parseRoleNames(value: unknown): string[] | null {
    if (typeof value === "string") {
        return [value];
    }
    if (Array.isArray(value) && value.every(role => typeof role === "string")) {
        return value.filter((role): role is string => typeof role === "string");
    }
    return value === undefined ? [] : null;
}

router.get("/", (req: Request, res: Response) => {
    res.render("home");
});

router.use(requireLogin);

router.get("/admin", requireAdmin, async (req: Request, res: Response) => {
    const email = typeof req.query.email === "string" ? req.query.email.trim() : "";
    let targetUser: User | undefined;
    let targetRoles: string[] = [];
    let error: string | null = null;

    if (email) {
        try {
            targetUser = await users.findActiveUserByEmail(email);
            if (targetUser) {
                targetRoles = await users.getUserRoleNames(targetUser.id);
            } else {
                error = "Korisnik nije pronađen ili je deaktiviran.";
            }
        } catch (lookupError) {
            console.error("Could not look up a user for role management:", lookupError);
            res.status(500).send("Could not look up the user.");
            return;
        }
    }

    res.render("admin", {
        email,
        targetUser,
        targetRoles,
        roleOptions,
        error,
        success: req.query.updated === "1" && targetUser !== undefined,
    });
});

router.post("/admin/roles", requireAdmin, async (req: Request, res: Response) => {
    const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
    const submittedRoles = parseRoleNames(req.body.roles);
    const selectedRoles = roleOptions
        .filter(option => submittedRoles?.includes(option.value))
        .map(option => option.value);
    const hasUnknownRole = submittedRoles?.some(
        role => !roleOptions.some(option => option.value === role),
    ) ?? false;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).render("admin", {
            email,
            targetUser: undefined,
            targetRoles: selectedRoles,
            roleOptions,
            error: "Unesite ispravnu e-mail adresu.",
            success: false,
        });
        return;
    }

    let targetUser: User | undefined;
    let currentRoles: string[];
    try {
        targetUser = await users.findActiveUserByEmail(email);
        if (!targetUser) {
            res.status(404).render("admin", {
                email,
                targetUser: undefined,
                targetRoles: selectedRoles,
                roleOptions,
                error: "Korisnik nije pronađen ili je deaktiviran.",
                success: false,
            });
            return;
        }
        currentRoles = await users.getUserRoleNames(targetUser.id);
    } catch (lookupError) {
        console.error("Could not look up a user for role assignment:", lookupError);
        res.status(500).send("Could not look up the user.");
        return;
    }

    const error = submittedRoles === null
        ? "Odabrane uloge nisu valjane."
        : hasUnknownRole
            ? "Odabrana je nevažeća uloga."
            : selectedRoles.length === 0
                ? "Odaberite barem jednu ulogu."
                : Number(req.session.user?.id) === targetUser.id &&
                    !selectedRoles.includes(Role.Admin)
                    ? "Ne možete ukloniti vlastitu administratorsku ulogu."
                    : null;

    if (error) {
        res.status(400).render("admin", {
            email,
            targetUser,
            targetRoles: submittedRoles === null ? currentRoles : selectedRoles,
            roleOptions,
            error,
            success: false,
        });
        return;
    }

    try {
        for (const role of selectedRoles) {
            if (!currentRoles.includes(role)) {
                await users.addRole(targetUser.id, role);
            }
        }
        for (const role of roleOptions) {
            if (currentRoles.includes(role.value) && !selectedRoles.includes(role.value)) {
                await users.removeRole(targetUser.id, role.value);
            }
        }
        res.redirect(`/admin?email=${encodeURIComponent(targetUser.email)}&updated=1`);
    } catch (updateError) {
        console.error("Could not update user roles:", updateError);
        res.status(500).send("Could not update user roles.");
    }
});

function dashboardFilters(query: Request["query"]): {
    from: string; to: string; groupBy: Grouping; range: DateRange; error: string | null;
} {
    const from = typeof query.from === "string" ? query.from : "";
    const to = typeof query.to === "string" ? query.to : "";
    const groupBy = typeof query.groupBy === "string" ? query.groupBy : "month";

    const parseDate = (value: string): Date | null => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
        const date = new Date(`${value}T00:00:00`);
        if (Number.isNaN(date.getTime())) return null;
        const parts = value.split("-").map(Number);
        return date.getFullYear() === parts[0]
            && date.getMonth() + 1 === parts[1]
            && date.getDate() === parts[2] ? date : null;
    };

    const fromDate = from ? parseDate(from) : undefined;
    const toDate = to ? parseDate(to) : undefined;
    const validGroups: Grouping[] = ["day", "week", "month", "year"];

    let error: string | null = null;
    if ((from && !fromDate) || (to && !toDate)) {
        error = "Unesite ispravne datume.";
    } else if (fromDate && toDate && fromDate > toDate) {
        error = "Početni datum ne smije biti nakon završnog.";
    } else if (!validGroups.includes(groupBy as Grouping)) {
        error = "Odaberite ispravno grupiranje.";
    }

    return {
        from, to,
        groupBy: validGroups.includes(groupBy as Grouping) ? groupBy as Grouping : "month",
        range: { from: fromDate ?? undefined, to: toDate ?? undefined },
        error,
    };
}

router.get("/dashboard", requireOwner, async (req: Request, res: Response) => {
    const filters = dashboardFilters(req.query);
    if (filters.error) {
        res.status(400).render("dashboard", { ...filters, data: null, error: filters.error });
        return;
    }

    try {
        const data = await statistics.getStatistics(filters.range, 5, filters.groupBy);
        res.render("dashboard", { ...filters, data, error: null });
    } catch (error) {
        console.error("Could not load owner statistics:", error);
        res.status(503).render("dashboard", {
            ...filters, data: null,
            error: "Statistiku trenutačno nije moguće učitati. Pokušajte ponovno kasnije.",
        });
    }
});

router.get("/dashboard/export", requireOwner, async (req: Request, res: Response) => {
    const filters = dashboardFilters(req.query);
    if (filters.error) {
        res.status(400).send(filters.error);
        return;
    }

    try {
        const csv = await statistics.exportReservations(filters.range, { dateBasis: "event" }, ";");
        res.setHeader("Content-Disposition", 'attachment; filename="izLETI-rezervacije.csv"');
        res.type("text/csv; charset=utf-8").send(csv);
    } catch (error) {
        console.error("Could not export owner statistics:", error);
        res.status(503).send("Izvoz rezervacija trenutačno nije dostupan.");
    }
});


export default router;