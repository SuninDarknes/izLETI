import { Role } from "./model/users.model";

export class NotFoundError extends Error {
    constructor(entity : string, id? : number) {
        super(id === undefined ? `${entity} not found` : `${entity} with id ${id} not found`);
        this.name = 'NotFoundError';
    }
}

export class StateError extends Error {
    constructor(entity : string, requiredState : string, state : string) {
        super(`The ${entity} should have state ${requiredState} but instead has state ${state}`);
        this.name = 'StateError';
    }
}

export class RoleError extends Error {
    constructor(role : Role, id? : number) {
        super(id === undefined ? `User doesnt have required role: ${role}` : `User with id ${id} doesnt have required role: ${role}`)
        this.name = 'RoleError';
    }
}

export class CapacityError extends Error {
    constructor(entity : string, remainingCapacity : number, requestedCapacity : number) {
        super(`The ${entity} has remaining capacity ${remainingCapacity}, yet you requested ${requestedCapacity} spots.`);
        this.name = 'CapacityError';
    }
}

export class AlreadyRatedError extends Error {
    constructor(reservationId : number) {
        super(`Reservation ${reservationId} already has this rating`);
        this.name = 'AlreadyRatedError';
    }
}