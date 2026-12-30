// Salje probnu poruku o rezervaciji, bez mijenjanja stanja u bazi.
// npm run mail:test -- [adresa] [idRezervacije] [odbijanje]
// Bez argumenata uzima prvu rezervaciju na cekanju i salje potvrdu na adresu njenog korisnika.
// Rijec "odbijanje" medu argumentima salje poruku o odbijanju umjesto potvrde.

import pool from "./connect";
import { sendReservationConfirmation, sendReservationRejection } from "./mail";
import { Reservation, reservations, ReservationState } from "./model/reservations.model";

async function pickReservation(id?: number): Promise<Reservation> {
    if (id !== undefined) {
        return reservations.getReservation(id);
    }

    let pending = await reservations.getReservationsByState(ReservationState.Pending);
    if (pending.length === 0) {
        throw new Error("Nema rezervacija na cekanju. Zadaj id rezervacije kao argument.");
    }

    return pending[0];
}

async function main() {
    let args = process.argv.slice(2);
    let to = args.find((arg) => arg.includes("@"));
    let idArg = args.find((arg) => /^\d+$/.test(arg));
    let rejected = args.includes("odbijanje");

    let reservation = await pickReservation(idArg ? Number(idArg) : undefined);
    if (to) {
        reservation.user = { ...reservation.user, email: to };
    }

    console.log(`Rezervacija ${reservation.id}, saljem ${rejected ? "odbijanje" : "potvrdu"}`
        + ` na ${reservation.user.email}.`);

    let sent = rejected
        ? await sendReservationRejection(reservation)
        : await sendReservationConfirmation(reservation);
    console.log(sent ? "Predano posluzitelju." : "Nije poslano, poruka je ispisana iznad.");
}

main()
    .catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
