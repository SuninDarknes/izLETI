import { Role } from "./model/users.model";

export class NotFoundError extends Error {
    constructor(entity : string, id? : number) {
        super(id === undefined ? `${entity} not found` : `${entity} with id ${id} not found`);
        this.name = 'NotFoundError';
    }
}

export class RoleError extends Error {
    constructor(role : Role, id? : number) {
        super(id === undefined ? `User doesnt have required role: ${role}` : `User with id ${id} doesnt have required role: ${role}`)
        this.name = 'RoleError'
    }
}