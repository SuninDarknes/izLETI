import nodemailer, { Transporter } from "nodemailer";
import { Reservation } from "./model/reservations.model";

// Postavke dolaze iz .env. Bez SMTP_HOST se mail ne salje nego ispisuje u konzolu,
// pa aplikacija radi i dok posluzitelj za e-postu nije postavljen.
const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT ?? 587);
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;
const from = process.env.MAIL_FROM;

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
    if (!host) {
        return null;
    }

    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: host,
            port: port,
            secure: port === 465, // na 465 ide TLS odmah, ostali portovi ga podizu kroz STARTTLS
            auth: user ? { user: user, pass: pass } : undefined,
        });
    }

    return transporter;
}

function formatDateTime(date: Date): string {
    return new Intl.DateTimeFormat("hr-HR", { dateStyle: "long", timeStyle: "short" }).format(date);
}

function formatPrice(amount: number): string {
    return amount.toFixed(2).replace(".", ",") + " EUR";
}

function fullName(person: { firstName: string | null, lastName: string | null, username: string }): string {
    let name = [person.firstName, person.lastName].filter(Boolean).join(" ");
    return name || person.username;
}

function totalAmount(reservation: Reservation): number {
    let addons = reservation.chosenAddons.reduce(
        (sum, addon) => sum + Number(addon.price) * addon.quantity, 0);

    return Number(reservation.event.trip.basePrice) * reservation.numPeople + addons;
}

// Podaci o terminu, isti u obje poruke.
function eventLines(reservation: Reservation): string[] {
    return [
        `Izlet: ${reservation.event.trip.name}`,
        `Termin: ${formatDateTime(reservation.event.startDateTime)}`,
        `Broj osoba: ${reservation.numPeople}`,
    ];
}

function confirmationBody(reservation: Reservation): string {
    let lines = [
        `Poštovani ${fullName(reservation.user)},`,
        "",
        "vaša rezervacija je potvrđena.",
        "",
        ...eventLines(reservation),
        `Vodič: ${fullName(reservation.guide)}`,
    ];

    if (reservation.chosenAddons.length > 0) {
        lines.push("", "Dodatne usluge:");
        for (let addon of reservation.chosenAddons) {
            lines.push(`  - ${addon.name} x${addon.quantity}`
                + ` (${formatPrice(Number(addon.price) * addon.quantity)})`);
        }
    }

    lines.push(
        "",
        `Ukupan iznos: ${formatPrice(totalAmount(reservation))}`,
        "",
        "Vidimo se na izletu!",
        "izLETI");

    return lines.join("\n");
}

// Bez iznosa i dodatnih usluga: rezervacija ne vrijedi pa se ništa ne naplaćuje.
function rejectionBody(reservation: Reservation): string {
    let lines = [
        `Poštovani ${fullName(reservation.user)},`,
        "",
        "nažalost, vaša rezervacija nije prihvaćena.",
        "",
        ...eventLines(reservation),
        "",
        "Mjesta nisu rezervirana i ništa se ne naplaćuje.",
        "Možete rezervirati drugi termin ili se obratiti organizatoru.",
        "",
        "izLETI",
    ];

    return lines.join("\n");
}

/**
 * Salje poruku o rezervaciji. Nikad ne baca, jer UC-07 trazi da promjena stanja
 * uspije i kad e-posta ne prode.
 * @param label naziv poruke za zapis u konzoli, zenskog roda
 * @returns true ako je posluzitelj prihvatio poruku. To ne znaci da je i dostavljena.
 */
async function send(reservation: Reservation, subject: string, body: string, label: string): Promise<boolean> {
    let mailer = getTransporter();

    if (!mailer || !from) {
        let missing = !host ? "SMTP_HOST" : "MAIL_FROM";
        console.log(`[mail] ${missing} nije postavljen,`
            + ` ${label.toLowerCase()} za rezervaciju ${reservation.id} nije poslana.`);
        console.log(`[mail] Za: ${reservation.user.email}\n[mail] Predmet: ${subject}\n${body}`);
        return false;
    }

    try {
        await mailer.sendMail({
            from: from,
            to: reservation.user.email,
            subject: subject,
            text: body,
        });

        console.log(`[mail] ${label} za rezervaciju ${reservation.id}`
            + ` predana posluzitelju za ${reservation.user.email}.`);

        return true;
    } catch (error) {
        console.error(`[mail] ${label} za rezervaciju ${reservation.id} nije poslana:`, error);
        return false;
    }
}

/** Potvrda korisniku nakon sto organizator prihvati rezervaciju. */
export async function sendReservationConfirmation(reservation: Reservation): Promise<boolean> {
    return send(
        reservation,
        `Potvrda rezervacije - ${reservation.event.trip.name}`,
        confirmationBody(reservation),
        "Potvrda");
}

/** Obavijest korisniku nakon sto organizator odbije rezervaciju. */
export async function sendReservationRejection(reservation: Reservation): Promise<boolean> {
    return send(
        reservation,
        `Rezervacija nije prihvaćena - ${reservation.event.trip.name}`,
        rejectionBody(reservation),
        "Obavijest o odbijanju");
}
